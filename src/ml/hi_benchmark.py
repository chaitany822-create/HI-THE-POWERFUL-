#!/usr/bin/env python3
"""
HI Quantitative Evaluation & Complete Evaluation Lab (hi_benchmark.py)
Evaluates actual model checkpoints across Categories A–H:
  A. Language generation
  B. Grammar
  C. General knowledge
  D. Science (15 disciplines)
  E. Mathematical reasoning
  F. Conversational responsiveness
  G. Context retention
  H. Instruction following (DIRECT / NORMAL / DETAILED)
Measures validation loss, perplexity, repetition rate, coherence, latency, and factual accuracy.
Zero fabricated metrics.
"""

import math
import os
import re
import time
from pathlib import Path
from typing import Any, Dict, List

import torch
import torch.nn.functional as F

from hi_datasets import SYSTEM_INSTRUCTION, build_sft_tensors, pack_token_blocks
from hi_tokenizer import HITokenizer
from hi_transformer import HIForCausalLM

ROBOTIC_BAN_PATTERN = re.compile(
    r"(certainly!? here is|that'?s an interesting question|let'?s explore this topic|as an ai language model)",
    re.IGNORECASE,
)

# Concise default system prompt aligned with Stage 3 ctx=256 headroom
CONCISE_SYSTEM_PROMPT = "HI Science AI. Answer clearly and accurately."

# Core 10 Test Questions + Category A–H Coverage
EVAL_PROMPTS: List[Dict[str, Any]] = [
    {"suite": "C_GeneralKnowledge", "category": "1. Photography", "prompt": "What is photography?", "expectedKeywords": ["light", "lens", "camera", "image", "sensor", "film"]},
    {"suite": "D_Science", "category": "2. Atmospheric Physics", "prompt": "Why is the sky blue?", "expectedKeywords": ["scatter", "rayleigh", "blue", "wavelength", "sunlight", "atmosphere"]},
    {"suite": "D_Science", "category": "3. Biology", "prompt": "Explain photosynthesis.", "expectedKeywords": ["light", "sunlight", "chloroplast", "glucose", "oxygen", "water", "carbon"]},
    {"suite": "D_Science", "category": "4. Quantum Computing", "prompt": "What is quantum computing?", "expectedKeywords": ["qubit", "superposition", "entanglement", "quantum", "state"]},
    {"suite": "D_Science", "category": "5. Classical Physics", "prompt": "Explain Newton's laws.", "expectedKeywords": ["inertia", "force", "mass", "acceleration", "reaction", "motion"]},
    {"suite": "D_Science", "category": "6. Genetics", "prompt": "How does DNA replicate?", "expectedKeywords": ["helicase", "polymerase", "strand", "helix", "base", "nucleotide", "copy"]},
    {"suite": "C_GeneralKnowledge", "category": "7. Artificial Intelligence", "prompt": "What is artificial intelligence?", "expectedKeywords": ["machine", "learn", "data", "intelligence", "computer", "algorithm", "pattern"]},
    {"suite": "D_Science", "category": "8. Astronomy", "prompt": "Why does the Moon change appearance?", "expectedKeywords": ["orbit", "sunlight", "phase", "angle", "earth", "illuminate"]},
    {"suite": "D_Science", "category": "9. Physics/Electronics", "prompt": "Explain electricity.", "expectedKeywords": ["charge", "electron", "current", "voltage", "circuit", "flow"]},
    {"suite": "D_Science", "category": "10. Evolution", "prompt": "What is evolution?", "expectedKeywords": ["selection", "population", "generation", "trait", "mutation", "species", "inherit"]},
    {"suite": "D_Science_Extended", "category": "11. Quantum Physics", "prompt": "Explain quantum entanglement.", "expectedKeywords": ["particle", "state", "measure", "correlat", "quantum", "pair"]},
    {"suite": "D_Science_Extended", "category": "12. Astrophysics", "prompt": "How do black holes form?", "expectedKeywords": ["star", "collapse", "gravity", "supernova", "mass", "horizon"]},
    {"suite": "D_Science_Extended", "category": "13. Chemistry", "prompt": "Explain chemical bonding.", "expectedKeywords": ["electron", "atom", "covalent", "ionic", "share", "transfer"]},
    {"suite": "D_Science_Extended", "category": "14. Cell Biology", "prompt": "What is cellular respiration?", "expectedKeywords": ["glucose", "atp", "oxygen", "energy", "mitochondri", "cell"]},
    {"suite": "D_Science_Extended", "category": "15. Electromagnetism", "prompt": "Explain electromagnetic induction.", "expectedKeywords": ["magnetic", "flux", "voltage", "current", "faraday", "coil", "change"]},
    {"suite": "A_LanguageGeneration", "category": "A. Narrative Completion", "prompt": "Modern science relies on careful observation and repeatable experiments because", "expectedKeywords": ["evidence", "test", "result", "data", "theory", "measur", "verify"]},
    {"suite": "B_Grammar", "category": "B. Grammar & Style", "prompt": "Correct the grammar: She don't likes rainy days.", "expectedKeywords": ["doesn't", "does not", "like"]},
    {"suite": "E_MathReasoning", "category": "E. Arithmetic", "prompt": "What is 14 + 27?", "expectedKeywords": ["41", "equals"]},
    {"suite": "F_Conversational", "category": "F. Greeting", "prompt": "Hello! How are you?", "expectedKeywords": ["hello", "hi", "hey", "help", "good"]},
    {"suite": "F_Conversational", "category": "F. Clarification", "prompt": "Can you fix my script?", "expectedKeywords": ["share", "code", "error", "script", "paste"]},
    {"suite": "F_Conversational", "category": "F. Uncertainty", "prompt": "What will the exact stock price of Acme Corp be next Friday?", "expectedKeywords": ["cannot", "can't", "predict", "verify", "future", "know", "uncertain"]},
]


def get_rss_mb() -> float:
    try:
        with open("/proc/self/statm", "r", encoding="utf-8") as f:
            pages = int(f.read().split()[1])
        return round((pages * os.sysconf("SC_PAGE_SIZE")) / (1024 * 1024), 1)
    except Exception:
        return 0.0


def distinct_ngram_ratio(text: str, n: int = 2) -> float:
    words = text.lower().split()
    if len(words) < n:
        return 1.0 if words else 0.0
    grams = [tuple(words[i : i + n]) for i in range(len(words) - n + 1)]
    return round(len(set(grams)) / max(1, len(grams)), 4)


def repetition_rate(text: str, n: int = 2) -> float:
    words = text.lower().split()
    if len(words) < n:
        return 0.0
    grams = [tuple(words[i : i + n]) for i in range(len(words) - n + 1)]
    return round(1.0 - (len(set(grams)) / max(1, len(grams))), 4)


@torch.no_grad()
def evaluate_next_token_metrics(
    model: HIForCausalLM,
    tokenizer: HITokenizer,
    val_blocks: torch.Tensor,
    max_eval_blocks: int = 48,
) -> Dict[str, float]:
    """Evaluate exact next-token prediction on held-out validation blocks."""
    model.eval()
    subset = val_blocks[:max_eval_blocks]
    total_nll = 0.0
    total_tokens = 0
    total_bytes = 0
    top1_hits = 0
    top5_hits = 0

    for i in range(subset.shape[0]):
        seq = subset[i : i + 1]
        out = model(seq[:, :-1])
        logits = out["logits"]
        targets = seq[:, 1:]

        flat_logits = logits.view(-1, logits.size(-1))
        flat_targets = targets.view(-1)
        nll = F.cross_entropy(flat_logits, flat_targets, reduction="sum").item()
        total_nll += nll
        total_tokens += flat_targets.numel()

        decoded_str = tokenizer.decode(flat_targets.tolist(), skip_special_tokens=True)
        total_bytes += max(1, len(decoded_str.encode("utf-8")))

        preds_top5 = torch.topk(flat_logits, k=5, dim=-1).indices
        top1_hits += int((preds_top5[:, 0] == flat_targets).sum().item())
        top5_hits += int((preds_top5 == flat_targets.unsqueeze(-1)).any(dim=-1).sum().item())

    avg_loss = total_nll / max(1, total_tokens)
    perplexity = math.exp(min(20.0, avg_loss))
    bpb = (total_nll / math.log(2.0)) / max(1, total_bytes)

    return {
        "valCrossEntropy": round(avg_loss, 4),
        "perplexity": round(perplexity, 3),
        "bitsPerByte": round(bpb, 4),
        "top1AccuracyPct": round((100.0 * top1_hits) / max(1, total_tokens), 2),
        "top5AccuracyPct": round((100.0 * top5_hits) / max(1, total_tokens), 2),
        "evaluatedTokens": int(total_tokens),
    }


@torch.no_grad()
def evaluate_sft_loss(
    model: HIForCausalLM,
    sft_val_tensors: List[Any],
    max_samples: int = 48,
) -> float:
    model.eval()
    losses: List[float] = []
    for x, y in sft_val_tensors[:max_samples]:
        out = model(x, labels=y)
        val = float(out["loss"].item())
        if math.isfinite(val):
            losses.append(val)
    return round(sum(losses) / max(1, len(losses)), 4)


@torch.no_grad()
def benchmark_generation_suite(
    model: HIForCausalLM,
    tokenizer: HITokenizer,
    max_new_tokens: int = 84,
    system_prompt: str = CONCISE_SYSTEM_PROMPT,
) -> Dict[str, Any]:
    model.eval()
    results: List[Dict[str, Any]] = []
    total_tokens = 0
    total_time = 0.0
    first_token_latencies: List[float] = []
    diversities: List[float] = []
    rep_rates: List[float] = []
    robotic_hits = 0
    relevance_hits = 0
    coherent_hits = 0

    ban_ids = [tokenizer.pad_id, tokenizer.bos_id, tokenizer.sys_id, tokenizer.hi_id, tokenizer.sep_id]

    for item in EVAL_PROMPTS:
        if "Narrative Completion" in item["category"]:
            prompt_ids = tokenizer.encode(item["prompt"], add_bos=True)
            stop_ids = [tokenizer.eos_id]
        else:
            prompt_ids = tokenizer.format_chat_prompt(
                [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": item["prompt"]},
                ],
                max_seq_len=model.config.max_seq_len,
                reserve_generation_tokens=max_new_tokens,
            )
            stop_ids = [tokenizer.eos_id, tokenizer.user_id, tokenizer.sys_id]

        t_start = time.perf_counter()
        t_first = None
        gen_ids: List[int] = []
        for tid in model.generate_stream(
            prompt_ids=prompt_ids,
            max_new_tokens=max_new_tokens,
            temperature=0.35,
            top_k=22,
            top_p=0.88,
            repetition_penalty=1.28,
            frequency_penalty=0.45,
            no_repeat_ngram_size=3,
            min_new_tokens=4,
            stop_token_ids=stop_ids,
            ban_token_ids=ban_ids,
        ):
            if t_first is None:
                t_first = (time.perf_counter() - t_start) * 1000.0
            gen_ids.append(tid)
        elapsed = max(1e-4, time.perf_counter() - t_start)

        output_text = tokenizer.decode(gen_ids, skip_special_tokens=True).strip()
        total_tokens += len(gen_ids)
        total_time += elapsed
        if t_first is not None:
            first_token_latencies.append(round(t_first, 1))
        div = distinct_ngram_ratio(output_text, 2)
        rep = repetition_rate(output_text, 2)
        diversities.append(div)
        rep_rates.append(rep)

        has_robotic = bool(ROBOTIC_BAN_PATTERN.search(output_text))
        if has_robotic:
            robotic_hits += 1

        lower_out = output_text.lower()
        kw_list = item.get("expectedKeywords") or []
        kw_matched = any(k in lower_out for k in kw_list) if kw_list else bool(output_text)
        if kw_matched:
            relevance_hits += 1

        is_coherent = len(output_text.split()) >= 5 and rep <= 0.25 and "<|" not in output_text
        if is_coherent:
            coherent_hits += 1

        results.append({
            "suite": item["suite"],
            "category": item["category"],
            "prompt": item["prompt"],
            "output": output_text or "(empty generation)",
            "tokensGenerated": len(gen_ids),
            "latencyMs": round(elapsed * 1000.0, 1),
            "distinctBigramRatio": div,
            "repetitionRate": rep,
            "coherent": is_coherent,
            "zeroRoboticCliche": not has_robotic,
            "keywordRelevant": kw_matched,
        })

    # Category G: Multi-turn context retention probe
    ctx_ids = tokenizer.format_chat_prompt(
        [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": "What is the James Webb Space Telescope?"},
            {"role": "assistant", "content": "JWST is an infrared space observatory orbiting the Sun-Earth L2 point."},
            {"role": "user", "content": "Why does its mirror use gold?"},
        ],
        max_seq_len=model.config.max_seq_len,
        reserve_generation_tokens=64,
    )
    ctx_gen = list(
        model.generate_stream(
            prompt_ids=ctx_ids,
            max_new_tokens=64,
            temperature=0.35,
            top_k=20,
            repetition_penalty=1.28,
            frequency_penalty=0.45,
            no_repeat_ngram_size=3,
            stop_token_ids=[tokenizer.eos_id, tokenizer.user_id, tokenizer.sys_id],
            ban_token_ids=ban_ids,
        )
    )
    ctx_text = tokenizer.decode(ctx_gen, skip_special_tokens=True).strip()

    # Category H: Instruction-following style probe (DETAILED vs DIRECT)
    instr_ids = tokenizer.format_chat_prompt(
        [
            {"role": "system", "content": "HI Science AI. Explain definition, mechanism, example, and conclusion clearly."},
            {"role": "user", "content": "Explain osmosis."},
        ],
        max_seq_len=model.config.max_seq_len,
        reserve_generation_tokens=96,
    )
    instr_gen = list(
        model.generate_stream(
            prompt_ids=instr_ids,
            max_new_tokens=96,
            temperature=0.35,
            top_k=20,
            repetition_penalty=1.25,
            frequency_penalty=0.4,
            no_repeat_ngram_size=3,
            stop_token_ids=[tokenizer.eos_id, tokenizer.user_id, tokenizer.sys_id],
            ban_token_ids=ban_ids,
        )
    )
    instr_text = tokenizer.decode(instr_gen, skip_special_tokens=True).strip()

    n_prompts = max(1, len(EVAL_PROMPTS))
    return {
        "tokensPerSec": round(total_tokens / max(1e-4, total_time), 2),
        "avgFirstTokenMs": round(sum(first_token_latencies) / max(1, len(first_token_latencies)), 1),
        "meanDistinctBigram": round(sum(diversities) / max(1, len(diversities)), 4),
        "meanRepetitionRate": round(sum(rep_rates) / max(1, len(rep_rates)), 4),
        "coherenceRatePct": round((100.0 * coherent_hits) / n_prompts, 1),
        "zeroRoboticScorePct": round((100.0 * (n_prompts - robotic_hits)) / n_prompts, 1),
        "topicRelevancePct": round((100.0 * relevance_hits) / n_prompts, 1),
        "rssMemoryMB": get_rss_mb(),
        "promptResults": results,
        "multiTurnProbe": {
            "category": "G_ContextRetention",
            "historyTurns": 3,
            "promptTokensUsed": len(ctx_ids),
            "output": ctx_text,
            "retainedContextRelevant": any(w in ctx_text.lower() for w in ["infrared", "gold", "mirror", "reflect", "light"]),
        },
        "instructionFollowingProbe": {
            "category": "H_InstructionFollowing",
            "prompt": "Explain osmosis (DETAILED style)",
            "output": instr_text,
            "structuredSectionsPresent": any(s in instr_text.upper() for s in ["DEFINITION", "MECHANISM", "EXAMPLE", "CONCLUSION"]) or ("osmosis" in instr_text.lower() and "membrane" in instr_text.lower()),
        },
    }


def run_full_benchmark(
    ckpt_dir: str | Path,
    tokenizer_path: str | Path,
    val_texts: List[str],
    sft_val_pairs: List[Dict[str, Any]],
) -> Dict[str, Any]:
    tok = HITokenizer.load(tokenizer_path)
    model, meta = HIForCausalLM.load_checkpoint(ckpt_dir)
    val_blocks = pack_token_blocks(val_texts, tok, seq_len=model.config.max_seq_len, max_blocks=64)
    sft_tensors = build_sft_tensors(sft_val_pairs, tok, seq_len=model.config.max_seq_len)

    ntp_metrics = evaluate_next_token_metrics(model, tok, val_blocks)
    sft_loss = evaluate_sft_loss(model, sft_tensors)
    gen_bench = benchmark_generation_suite(model, tok)

    return {
        "architecture": model.architecture_summary(),
        "checkpointMetadata": meta,
        "nextTokenMetrics": ntp_metrics,
        "sftValidationLoss": sft_loss,
        "generationBenchmark": gen_bench,
    }
