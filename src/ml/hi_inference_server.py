#!/usr/bin/env python3
"""
HI Native Inference Engine Server (hi_inference_server.py)
Independent local FastAPI server powered exclusively by HI's OWN Transformer LLM
(HIForCausalLM + HITokenizer) trained from scratch.
Zero Ollama, Llama, Qwen, Mistral, DeepSeek, Gemini, or OpenAI dependencies.
"""

import json
import os
import threading
import time
from pathlib import Path
from typing import Any, Dict, Generator, List, Optional

import torch
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel

from hi_tokenizer import HITokenizer
from hi_transformer import HIForCausalLM

APP_DIR = Path("/app/applet")
MODELS_ROOT = APP_DIR / "models" / "hi-llm"
TOKENIZER_PATH = MODELS_ROOT / "hi_tokenizer.json"
ACTIVE_MODEL_DIR = MODELS_ROOT / "active"
STAGE1_MODEL_DIR = MODELS_ROOT / "stage1-micro"
REPORT_PATH = MODELS_ROOT / "training_report.json"
PROGRESS_PATH = MODELS_ROOT / "training_progress.json"

app = FastAPI(title="HI Native Transformer Inference Engine", version="1.0.0")


def get_rss_mb() -> float:
    try:
        with open("/proc/self/statm", "r", encoding="utf-8") as f:
            pages = int(f.read().split()[1])
        return round((pages * os.sysconf("SC_PAGE_SIZE")) / (1024 * 1024), 1)
    except Exception:
        return 0.0


class HIEngineManager:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.model: Optional[HIForCausalLM] = None
        self.tokenizer: Optional[HITokenizer] = None
        self.loaded_dir: Optional[str] = None
        self.metadata: Dict[str, Any] = {}
        self.last_error: Optional[str] = None

    def _resolve_model_dir(self, checkpoint: Optional[str] = None) -> Path:
        if checkpoint:
            cand = Path(checkpoint) if Path(checkpoint).is_absolute() else (MODELS_ROOT / checkpoint)
            if (cand / "hi_model.pt").exists():
                return cand
            raise RuntimeError(f"Requested checkpoint not found: {cand}")
        if (ACTIVE_MODEL_DIR / "hi_model.pt").exists():
            return ACTIVE_MODEL_DIR
        raise RuntimeError(
            "Active HI Transformer checkpoint (models/hi-llm/active/hi_model.pt) is missing or training has not completed."
        )

    def get_engine(self, checkpoint: Optional[str] = None) -> tuple[HIForCausalLM, HITokenizer]:
        with self.lock:
            target_dir = self._resolve_model_dir(checkpoint)
            if not TOKENIZER_PATH.exists():
                raise RuntimeError("HI custom tokenizer (models/hi-llm/hi_tokenizer.json) is missing.")

            if (
                self.model is not None
                and self.tokenizer is not None
                and self.loaded_dir == str(target_dir)
            ):
                return self.model, self.tokenizer

            torch.set_num_threads(max(1, os.cpu_count() or 2))
            tok = HITokenizer.load(TOKENIZER_PATH)
            mod, meta = HIForCausalLM.load_checkpoint(target_dir)

            if mod.config.vocab_size != tok.vocab_size:
                msg = (
                    f"Tokenizer/checkpoint vocab mismatch: model={mod.config.vocab_size}, "
                    f"tokenizer={tok.vocab_size}"
                )
                self.last_error = msg
                raise RuntimeError(msg)

            if not mod.verify_weights_finite():
                msg = f"Loaded checkpoint contains NaN/Inf weights: {target_dir}"
                self.last_error = msg
                raise RuntimeError(msg)

            mod.eval()
            self.tokenizer = tok
            self.model = mod
            self.loaded_dir = str(target_dir)
            self.metadata = meta
            self.last_error = None
            return mod, tok

    def reload(self, checkpoint: Optional[str] = None) -> Dict[str, Any]:
        with self.lock:
            self.model = None
            self.loaded_dir = None
        mod, tok = self.get_engine(checkpoint)
        return {
            "loadedDir": self.loaded_dir,
            "vocabMatch": mod.config.vocab_size == tok.vocab_size,
            "weightsFinite": True,
            "architecture": mod.architecture_summary(),
            "metadata": self.metadata,
        }


engine = HIEngineManager()
inference_lock = threading.Lock()


class GenerateRequest(BaseModel):
    messages: List[Dict[str, str]]
    max_tokens: int = 112
    temperature: float = 0.42
    top_k: int = 24
    top_p: float = 0.88
    repetition_penalty: float = 1.28
    frequency_penalty: float = 0.45
    no_repeat_ngram_size: int = 3
    checkpoint: Optional[str] = None


class ReloadRequest(BaseModel):
    checkpoint: Optional[str] = None


def _read_json_safe(path: Path) -> Optional[Dict[str, Any]]:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def _clean_generated_tail(text: str) -> str:
    cleaned = text.strip()
    if not cleaned:
        return ""
    for sp in ("<|bos|>", "<|eos|>", "<|pad|>", "<|sys|>", "<|user|>", "<|hi|>", "<|sep|>"):
        cleaned = cleaned.replace(sp, "")
    return cleaned.strip()


@app.get("/health")
def health() -> Dict[str, Any]:
    active_ready = (ACTIVE_MODEL_DIR / "hi_model.pt").exists()
    stage1_ready = (STAGE1_MODEL_DIR / "hi_model.pt").exists()
    tok_ready = TOKENIZER_PATH.exists()
    report = _read_json_safe(REPORT_PATH)
    progress = _read_json_safe(PROGRESS_PATH)

    vocab_match = None
    weights_finite = None
    if engine.model is not None and engine.tokenizer is not None:
        vocab_match = engine.model.config.vocab_size == engine.tokenizer.vocab_size
        weights_finite = engine.model.verify_weights_finite()
    elif active_ready and tok_ready:
        try:
            mod, tok = engine.get_engine()
            vocab_match = mod.config.vocab_size == tok.vocab_size
            weights_finite = mod.verify_weights_finite()
        except Exception as exc:
            engine.last_error = str(exc)
            vocab_match = False
            weights_finite = False

    arch = engine.model.architecture_summary() if engine.model is not None else None
    if arch is None and report and report.get("stages"):
        arch = report["stages"][-1].get("architecture")

    ready = bool(active_ready and tok_ready and (vocab_match is not False) and (weights_finite is not False))
    return {
        "status": "ready" if ready else "training_or_uninitialized",
        "modelReady": ready,
        "activeCheckpointReady": active_ready,
        "stage1CheckpointReady": stage1_ready,
        "tokenizerReady": tok_ready,
        "vocabMatch": vocab_match,
        "weightsFinite": weights_finite,
        "lastError": engine.last_error,
        "loadedDir": engine.loaded_dir,
        "architecture": arch,
        "trainingProgress": progress,
        "trainingReport": report,
        "memoryUsageMB": get_rss_mb(),
    }


@app.post("/reload")
def reload_checkpoint(req: ReloadRequest) -> Dict[str, Any]:
    try:
        return engine.reload(req.checkpoint)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@app.post("/generate")
def generate(req: GenerateRequest):
    with inference_lock:
        try:
            model, tok = engine.get_engine(req.checkpoint)
        except Exception as exc:
            raise HTTPException(status_code=503, detail=str(exc))

        reserve_toks = min(144, max(32, req.max_tokens))
        prompt_ids = tok.format_chat_prompt(
            req.messages,
            max_seq_len=model.config.max_seq_len,
            reserve_generation_tokens=reserve_toks,
        )
        max_avail = max(16, model.config.max_seq_len - len(prompt_ids))
        gen_limit = min(max_avail, max(16, req.max_tokens))
        stop_ids = [tok.eos_id, tok.user_id, tok.sys_id]
        ban_ids = [tok.pad_id, tok.bos_id, tok.sys_id, tok.hi_id, tok.sep_id]

        t0 = time.perf_counter()
        gen_ids = list(
            model.generate_stream(
                prompt_ids=prompt_ids,
                max_new_tokens=gen_limit,
                temperature=req.temperature,
                top_k=req.top_k,
                top_p=req.top_p,
                repetition_penalty=req.repetition_penalty,
                frequency_penalty=req.frequency_penalty,
                no_repeat_ngram_size=req.no_repeat_ngram_size,
                min_new_tokens=4,
                stop_token_ids=stop_ids,
                ban_token_ids=ban_ids,
            )
        )
        elapsed = max(1e-4, time.perf_counter() - t0)
        text = _clean_generated_tail(tok.decode(gen_ids, skip_special_tokens=True))

        return JSONResponse({
            "text": text,
            "model": model.config.model_name,
            "promptTokens": len(prompt_ids),
            "completionTokens": len(gen_ids),
            "tokensPerSec": round(len(gen_ids) / elapsed, 2),
            "memoryUsageMB": get_rss_mb(),
        })


@app.post("/generate/stream")
def generate_stream(req: GenerateRequest):
    def event_iter() -> Generator[bytes, None, None]:
        with inference_lock:
            try:
                model, tok = engine.get_engine(req.checkpoint)
            except Exception as exc:
                yield (json.dumps({"type": "error", "error": str(exc)}) + "\n").encode("utf-8")
                return

            reserve_toks = min(144, max(32, req.max_tokens))
            prompt_ids = tok.format_chat_prompt(
                req.messages,
                max_seq_len=model.config.max_seq_len,
                reserve_generation_tokens=reserve_toks,
            )
            max_avail = max(16, model.config.max_seq_len - len(prompt_ids))
            gen_limit = min(max_avail, max(16, req.max_tokens))
            stop_ids = [tok.eos_id, tok.user_id, tok.sys_id]
            ban_ids = [tok.pad_id, tok.bos_id, tok.sys_id, tok.hi_id, tok.sep_id]

            t0 = time.perf_counter()
            byte_buf = bytearray()
            gen_ids: List[int] = []
            emitted_text = ""

            for tid in model.generate_stream(
                prompt_ids=prompt_ids,
                max_new_tokens=gen_limit,
                temperature=req.temperature,
                top_k=req.top_k,
                top_p=req.top_p,
                repetition_penalty=req.repetition_penalty,
                frequency_penalty=req.frequency_penalty,
                no_repeat_ngram_size=req.no_repeat_ngram_size,
                min_new_tokens=4,
                stop_token_ids=stop_ids,
                ban_token_ids=ban_ids,
            ):
                gen_ids.append(tid)
                byte_buf.extend(tok.decode_token_bytes(tid))
                try:
                    chunk = byte_buf.decode("utf-8", errors="strict")
                    byte_buf.clear()
                    if chunk:
                        emitted_text += chunk
                        yield (json.dumps({"type": "delta", "text": chunk}) + "\n").encode("utf-8")
                except UnicodeDecodeError:
                    continue

            if byte_buf:
                tail = byte_buf.decode("utf-8", errors="replace")
                if tail:
                    emitted_text += tail
                    yield (json.dumps({"type": "delta", "text": tail}) + "\n").encode("utf-8")

            elapsed = max(1e-4, time.perf_counter() - t0)
            yield (json.dumps({
                "type": "done",
                "text": _clean_generated_tail(emitted_text),
                "model": model.config.model_name,
                "promptTokens": len(prompt_ids),
                "completionTokens": len(gen_ids),
                "tokensPerSec": round(len(gen_ids) / elapsed, 2),
                "memoryUsageMB": get_rss_mb(),
            }) + "\n").encode("utf-8")

    return StreamingResponse(event_iter(), media_type="application/x-ndjson")


if __name__ == "__main__":
    port = int(os.environ.get("HI_ML_PORT", "8765"))
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")
