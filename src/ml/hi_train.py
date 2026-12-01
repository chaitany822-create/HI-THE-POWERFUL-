#!/usr/bin/env python3
"""
HI Original From-Scratch Pretraining & Progressive 50-Minute Optimization Pipeline (hi_train.py)
Trains HI's OWN custom BPE tokenizer + Transformer LLM from random initialization:
  - Baseline Evaluation (Untrained Weights Audit)
  - Stage 1: HI-Micro-1.5M experimental baseline
  - Stage 2: HI-Core-6M progressive scale-up (Pretraining + Rehearsal-Mixed Humanoid/Knowledge SFT)

Hardware-safe for 2 CPU / 4 GiB RAM containers: uses 1 compute thread + os.nice(10)
so Node/Vite dev server and browser remain smooth during extended training.
"""

import argparse
import gc
import json
import math
import os
import random
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import torch

from hi_benchmark import benchmark_generation_suite, evaluate_next_token_metrics, evaluate_sft_loss, get_rss_mb
from hi_datasets import build_sft_tensors, collect_corpora, pack_token_blocks
from hi_tokenizer import HITokenizer
from hi_transformer import HIConfig, HIForCausalLM


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    tmp.replace(path)


def build_optimizer(model: HIForCausalLM, lr: float, weight_decay: float = 0.08) -> torch.optim.AdamW:
    decay_params = []
    no_decay_params = []
    seen = set()
    for name, p in model.named_parameters():
        if not p.requires_grad or id(p) in seen:
            continue
        seen.add(id(p))
        if p.dim() >= 2 and "token_embedding" not in name:
            decay_params.append(p)
        else:
            no_decay_params.append(p)
    groups = [
        {"params": decay_params, "weight_decay": weight_decay},
        {"params": no_decay_params, "weight_decay": 0.0},
    ]
    return torch.optim.AdamW(groups, lr=lr, betas=(0.9, 0.95), eps=1e-8)


def cosine_lr(step: int, total_steps: int, max_lr: float, min_lr: float, warmup_steps: int) -> float:
    if step < warmup_steps:
        return max_lr * ((step + 1) / max(1, warmup_steps))
    if step >= total_steps:
        return min_lr
    progress = (step - warmup_steps) / max(1, total_steps - warmup_steps)
    coeff = 0.5 * (1.0 + math.cos(math.pi * progress))
    return min_lr + coeff * (max_lr - min_lr)


def train_stage(
    stage_name: str,
    cfg: HIConfig,
    tokenizer: HITokenizer,
    train_blocks: torch.Tensor,
    val_blocks: torch.Tensor,
    sft_train_tensors: List[Any],
    sft_val_tensors: List[Any],
    stage_dir: Path,
    ckpt_root: Path,
    progress_path: Path,
    pretrain_steps: int,
    sft_steps: int,
    batch_size: int,
    grad_accum: int,
    max_lr: float,
    max_wall_minutes: float = 0.0,
    resume_from: Optional[Path] = None,
) -> Dict[str, Any]:
    stage_dir.mkdir(parents=True, exist_ok=True)
    t_start = time.monotonic()

    if resume_from and (resume_from / "hi_model.pt").exists():
        model, _ = HIForCausalLM.load_checkpoint(resume_from)
        print(f"[HI-Train] Resumed {stage_name} from {resume_from}", flush=True)
    else:
        model = HIForCausalLM(cfg)

    arch = model.architecture_summary()
    print(f"\n=== [{stage_name}] {arch['modelName']} | params={arch['totalParameters']:,} | ctx={cfg.max_seq_len} ===", flush=True)

    # 1. Initial Untrained/Starting Evaluation
    baseline_ntp = evaluate_next_token_metrics(model, tokenizer, val_blocks, max_eval_blocks=40)
    baseline_sft = evaluate_sft_loss(model, sft_val_tensors, max_samples=36)
    print(
        f"[{stage_name}] Baseline -> val_loss={baseline_ntp['valCrossEntropy']}, "
        f"ppl={baseline_ntp['perplexity']}, sft_loss={baseline_sft}, top1={baseline_ntp['top1AccuracyPct']}%",
        flush=True,
    )

    optimizer = build_optimizer(model, lr=max_lr, weight_decay=0.08)
    min_lr = max_lr * 0.12
    warmup_pt = max(8, pretrain_steps // 12)
    loss_curve: List[Dict[str, Any]] = []
    checkpoint_paths: List[str] = []

    model.train()
    rng = random.Random(42)
    num_blocks = train_blocks.shape[0]
    tokens_processed = 0
    examples_processed = 0

    pt_budget_sec = max_wall_minutes * 60.0 * 0.62 if max_wall_minutes > 0 else 0.0
    sft_budget_sec = max_wall_minutes * 60.0 * 0.38 if max_wall_minutes > 0 else 0.0

    # --- Phase A: Next-Token Prediction Pretraining ---
    pt_steps_done = 0
    for step in range(pretrain_steps):
        if pt_budget_sec > 0 and (time.monotonic() - t_start) >= pt_budget_sec and step >= 60:
            break
        lr_now = cosine_lr(step, pretrain_steps, max_lr, min_lr, warmup_pt)
        for pg in optimizer.param_groups:
            pg["lr"] = lr_now

        optimizer.zero_grad()
        accum_loss = 0.0

        for _ in range(grad_accum):
            idxs = [rng.randrange(num_blocks) for _ in range(batch_size)]
            batch = train_blocks[idxs][:, : cfg.max_seq_len]
            out = model(batch, labels=batch)
            loss = out["loss"] / grad_accum
            loss.backward()
            accum_loss += float(out["loss"].item())
            tokens_processed += int(batch.shape[0] * (batch.shape[1] - 1))
            examples_processed += int(batch.shape[0])

        grad_norm = float(torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0).item())
        optimizer.step()
        pt_steps_done = step + 1

        step_loss = round(accum_loss / grad_accum, 4)
        elapsed = time.monotonic() - t_start
        tok_per_sec = round(tokens_processed / max(0.1, elapsed), 1)

        if step == 0 or (step + 1) % 20 == 0 or (step + 1) == pretrain_steps:
            val_snap = evaluate_next_token_metrics(model, tokenizer, val_blocks, max_eval_blocks=20)
            entry = {
                "phase": "pretrain",
                "step": pt_steps_done,
                "trainLoss": step_loss,
                "valLoss": val_snap["valCrossEntropy"],
                "valPpl": val_snap["perplexity"],
                "lr": round(lr_now, 6),
                "gradNorm": round(grad_norm, 3),
                "tokensProcessed": tokens_processed,
                "tokensPerSec": tok_per_sec,
                "rssMB": get_rss_mb(),
            }
            loss_curve.append(entry)
            write_json(progress_path, {
                "status": "training",
                "stage": stage_name,
                "phase": "pretrain",
                "step": pt_steps_done,
                "totalSteps": pretrain_steps + sft_steps,
                "latestTrainLoss": step_loss,
                "latestValLoss": val_snap["valCrossEntropy"],
                "latestValPpl": val_snap["perplexity"],
                "tokensProcessed": tokens_processed,
                "examplesProcessed": examples_processed,
                "tokensPerSec": tok_per_sec,
                "elapsedSeconds": round(elapsed, 1),
                "rssMB": entry["rssMB"],
                "recentCurve": loss_curve[-30:],
            })
            print(
                f"[{stage_name} Pretrain step={pt_steps_done}] loss={step_loss:.4f} "
                f"val_loss={val_snap['valCrossEntropy']:.4f} ppl={val_snap['perplexity']:.2f} "
                f"tok/s={tok_per_sec} elapsed={round(elapsed)}s RSS={entry['rssMB']}MB",
                flush=True,
            )

        if pt_steps_done % 120 == 0 and step + 1 < pretrain_steps:
            ckpt_step_dir = ckpt_root / f"{stage_name.lower()}-pt-step-{pt_steps_done}"
            model.save_checkpoint(ckpt_step_dir, metadata={"stage": stage_name, "phase": "pretrain", "step": pt_steps_done, "loss": step_loss})
            checkpoint_paths.append(str(ckpt_step_dir))

    # --- Phase B: Humanoid Conversational & Knowledge SFT with Pretrain Replay (Anti-Forgetting) ---
    sft_steps_done = 0
    t_sft_start = time.monotonic()
    if sft_steps > 0 and sft_train_tensors:
        sft_lr = max_lr * 0.45
        sft_opt = build_optimizer(model, lr=sft_lr, weight_decay=0.04)
        warmup_sft = max(6, sft_steps // 10)
        sft_accum = max(3, grad_accum)
        n_sft = len(sft_train_tensors)

        for s_step in range(sft_steps):
            if sft_budget_sec > 0 and (time.monotonic() - t_sft_start) >= sft_budget_sec and s_step >= 40:
                break
            lr_now = cosine_lr(s_step, sft_steps, sft_lr, sft_lr * 0.1, warmup_sft)
            for pg in sft_opt.param_groups:
                pg["lr"] = lr_now

            sft_opt.zero_grad()
            accum_loss = 0.0
            valid_micro = 0
            for m_idx in range(sft_accum):
                # Replay 20% pretraining blocks during SFT to prevent catastrophic forgetting
                if m_idx == sft_accum - 1 and num_blocks > 0:
                    idx_pt = rng.randrange(num_blocks)
                    batch_pt = train_blocks[idx_pt : idx_pt + 1, : cfg.max_seq_len]
                    out_pt = model(batch_pt, labels=batch_pt)
                    if torch.isfinite(out_pt["loss"]):
                        ((out_pt["loss"] * 0.5) / sft_accum).backward()
                        tokens_processed += int(batch_pt.shape[1] - 1)
                        examples_processed += 1
                    continue

                x, y = sft_train_tensors[rng.randrange(n_sft)]
                out = model(x, labels=y)
                if torch.isfinite(out["loss"]):
                    (out["loss"] / sft_accum).backward()
                    accum_loss += float(out["loss"].item())
                    valid_micro += 1
                    tokens_processed += int(x.shape[1])
                    examples_processed += 1

            if valid_micro > 0:
                grad_norm = float(torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0).item())
                sft_opt.step()
            else:
                grad_norm = 0.0

            sft_steps_done = s_step + 1
            step_loss = round(accum_loss / max(1, valid_micro), 4)
            elapsed = time.monotonic() - t_start

            if s_step == 0 or sft_steps_done % 20 == 0 or sft_steps_done == sft_steps:
                sft_val = evaluate_sft_loss(model, sft_val_tensors, max_samples=28)
                entry = {
                    "phase": "sft",
                    "step": pt_steps_done + sft_steps_done,
                    "trainLoss": step_loss,
                    "valLoss": sft_val,
                    "lr": round(lr_now, 6),
                    "gradNorm": round(grad_norm, 3),
                    "tokensProcessed": tokens_processed,
                    "rssMB": get_rss_mb(),
                }
                loss_curve.append(entry)
                write_json(progress_path, {
                    "status": "training",
                    "stage": stage_name,
                    "phase": "sft",
                    "step": pt_steps_done + sft_steps_done,
                    "totalSteps": pt_steps_done + sft_steps,
                    "latestTrainLoss": step_loss,
                    "latestValLoss": sft_val,
                    "tokensProcessed": tokens_processed,
                    "examplesProcessed": examples_processed,
                    "elapsedSeconds": round(elapsed, 1),
                    "rssMB": entry["rssMB"],
                    "recentCurve": loss_curve[-30:],
                })
                print(
                    f"[{stage_name} SFT step={sft_steps_done}] loss={step_loss:.4f} sft_val_loss={sft_val:.4f} elapsed={round(elapsed)}s RSS={entry['rssMB']}MB",
                    flush=True,
                )

            if sft_steps_done % 100 == 0 and s_step + 1 < sft_steps:
                ckpt_sft_dir = ckpt_root / f"{stage_name.lower()}-sft-step-{sft_steps_done}"
                model.save_checkpoint(ckpt_sft_dir, metadata={"stage": stage_name, "phase": "sft", "step": sft_steps_done, "loss": step_loss})
                checkpoint_paths.append(str(ckpt_sft_dir))

    total_dur = round(time.monotonic() - t_start, 2)
    final_ntp = evaluate_next_token_metrics(model, tokenizer, val_blocks, max_eval_blocks=40)
    final_sft = evaluate_sft_loss(model, sft_val_tensors, max_samples=36)

    stage_meta = {
        "stage": stage_name,
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "durationSeconds": total_dur,
        "pretrainSteps": pt_steps_done,
        "sftSteps": sft_steps_done,
        "tokensProcessed": tokens_processed,
        "examplesProcessed": examples_processed,
        "baselineMetrics": baseline_ntp,
        "finalMetrics": final_ntp,
        "sftValLossBefore": baseline_sft,
        "sftValLossAfter": final_sft,
    }
    ckpt_file = model.save_checkpoint(stage_dir, optimizer=optimizer, metadata=stage_meta)
    checkpoint_paths.append(str(stage_dir))

    del model, optimizer
    gc.collect()

    reloaded_model, _ = HIForCausalLM.load_checkpoint(stage_dir)
    gen_bench = benchmark_generation_suite(reloaded_model, tokenizer, max_new_tokens=56)
    verified_loadable = bool(ckpt_file.exists() and len(gen_bench["promptResults"]) >= 6)

    del reloaded_model
    gc.collect()

    return {
        "stage": stage_name,
        "architecture": arch,
        "checkpointPath": str(stage_dir),
        "intermediateCheckpoints": checkpoint_paths,
        "verifiedLoadable": verified_loadable,
        "durationSeconds": total_dur,
        "pretrainStepsCompleted": pt_steps_done,
        "sftStepsCompleted": sft_steps_done,
        "tokensProcessed": tokens_processed,
        "examplesProcessed": examples_processed,
        "avgTrainTokensPerSec": round(tokens_processed / max(0.1, total_dur), 1),
        "baselineMetrics": baseline_ntp,
        "finalMetrics": final_ntp,
        "sftValLossBefore": baseline_sft,
        "sftValLossAfter": final_sft,
        "generationBenchmark": gen_bench,
        "lossCurve": loss_curve,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="HYDROGEN (HI) 50-Minute Training & Optimization Pipeline")
    parser.add_argument("--out-dir", default="/app/applet/models/hi-llm")
    parser.add_argument("--vocab-size", type=int, default=4096)
    parser.add_argument("--ctx-len", type=int, default=256)
    parser.add_argument("--stage1-pt-steps", type=int, default=70)
    parser.add_argument("--stage1-sft-steps", type=int, default=35)
    parser.add_argument("--stage2-pt-steps", type=int, default=900)
    parser.add_argument("--stage2-sft-steps", type=int, default=550)
    parser.add_argument("--target-minutes", type=float, default=28.0)
    args = parser.parse_args()

    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    try:
        os.nice(10)
    except Exception:
        pass

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    ckpt_root = out_dir / "checkpoints"
    progress_path = out_dir / "training_progress.json"
    report_path = out_dir / "training_report.json"

    overall_start = time.monotonic()
    write_json(progress_path, {"status": "preparing_datasets", "step": 0, "totalSteps": 1, "rssMB": get_rss_mb()})

    # 1. Dataset collection & processing
    corpus = collect_corpora(out_dir / "data_cache")
    print(
        f"[HI-Train] Corpus loaded -> pretrain_train={len(corpus['pretrain_train'])}, "
        f"pretrain_val={len(corpus['pretrain_val'])}, sft_train={len(corpus['sft_train'])}, sft_val={len(corpus['sft_val'])}",
        flush=True,
    )

    # 2. Custom Tokenizer training from scratch
    tok_path = out_dir / "hi_tokenizer.json"
    t_tok = time.monotonic()
    tokenizer = HITokenizer.train_from_texts(
        corpus["pretrain_train"],
        target_vocab_size=args.vocab_size,
        min_freq=2,
    )
    tokenizer.save(tok_path)
    tok_time = round(time.monotonic() - t_tok, 2)

    sample_probe = "Hello HI! Why is `f(x) = x^2 + 3` useful in Python? 100% UTF-8."
    roundtrip = tokenizer.decode(tokenizer.encode(sample_probe, add_bos=True, add_eos=True))
    print(
        f"[HI-Train] HITokenizer built in {tok_time}s | vocab={tokenizer.vocab_size} | "
        f"merges={len(tokenizer.merges)} | exact_roundtrip={roundtrip == sample_probe}",
        flush=True,
    )

    # 3. Pack token blocks & build multi-turn SFT tensors
    train_blocks = pack_token_blocks(corpus["pretrain_train"], tokenizer, seq_len=args.ctx_len, max_blocks=7500)
    val_blocks = pack_token_blocks(corpus["pretrain_val"], tokenizer, seq_len=args.ctx_len, max_blocks=200)
    sft_train_tensors = build_sft_tensors(corpus["sft_train"], tokenizer, seq_len=args.ctx_len)
    sft_val_tensors = build_sft_tensors(corpus["sft_val"], tokenizer, seq_len=args.ctx_len)
    print(
        f"[HI-Train] Packed blocks -> train={train_blocks.shape}, val={val_blocks.shape}, "
        f"sft_train={len(sft_train_tensors)}, sft_val={len(sft_val_tensors)}",
        flush=True,
    )

    # 4. Stage 1: Experimental Micro Baseline (HI-Micro-1.5M)
    cfg_stage1 = HIConfig(
        model_name="HI-Micro-1.5M",
        vocab_size=tokenizer.vocab_size,
        d_model=128,
        n_layers=4,
        n_heads=4,
        d_ff=352,
        max_seq_len=args.ctx_len,
        dropout=0.07,
    )
    stage1_report = train_stage(
        stage_name="Stage1_Micro",
        cfg=cfg_stage1,
        tokenizer=tokenizer,
        train_blocks=train_blocks,
        val_blocks=val_blocks,
        sft_train_tensors=sft_train_tensors,
        sft_val_tensors=sft_val_tensors,
        stage_dir=out_dir / "stage1-micro",
        ckpt_root=ckpt_root,
        progress_path=progress_path,
        pretrain_steps=args.stage1_pt_steps,
        sft_steps=args.stage1_sft_steps,
        batch_size=4,
        grad_accum=2,
        max_lr=1.2e-3,
        max_wall_minutes=2.5,
    )

    # Save baseline benchmark on untrained Stage2 architecture BEFORE Stage 2 optimization
    untrained_stage2 = HIConfig(
        model_name="HI-Core-6M-Hydrogen",
        vocab_size=tokenizer.vocab_size,
        d_model=256,
        n_layers=6,
        n_heads=8,
        d_ff=704,
        max_seq_len=args.ctx_len,
        dropout=0.07,
    )
    stage2_budget = max(5.0, args.target_minutes - ((time.monotonic() - overall_start) / 60.0))

    # 5. Stage 2: Scaled-Up HYDROGEN Core Model (HI-Core-6M-Hydrogen)
    stage2_report = train_stage(
        stage_name="Stage2_Core_Hydrogen",
        cfg=untrained_stage2,
        tokenizer=tokenizer,
        train_blocks=train_blocks,
        val_blocks=val_blocks,
        sft_train_tensors=sft_train_tensors,
        sft_val_tensors=sft_val_tensors,
        stage_dir=out_dir / "active",
        ckpt_root=ckpt_root,
        progress_path=progress_path,
        pretrain_steps=args.stage2_pt_steps,
        sft_steps=args.stage2_sft_steps,
        batch_size=4,
        grad_accum=3,
        max_lr=8.5e-4,
        max_wall_minutes=stage2_budget,
    )

    total_elapsed = round(time.monotonic() - overall_start, 2)
    final_report = {
        "status": "completed",
        "builtFromScratch": True,
        "externalLLMDependencies": "None (Zero Ollama, Llama, Qwen, Mistral, DeepSeek, Gemini, or OpenAI)",
        "hardware": {
            "cpuCores": os.cpu_count() or 2,
            "gpu": "None (CPU x86_64)",
            "memoryLimitGB": 4.0,
        },
        "tokenizer": {
            "path": str(tok_path),
            "type": "Custom Byte-Level BPE (trained from scratch)",
            "vocabSize": tokenizer.vocab_size,
            "learnedMerges": len(tokenizer.merges),
            "trainSeconds": tok_time,
            "zeroUnkRoundtripVerified": roundtrip == sample_probe,
            "sampleTokens": tokenizer.token_preview(18),
        },
        "datasets": corpus["sources"],
        "datasetSplitCounts": {
            "pretrainTrainDocs": len(corpus["pretrain_train"]),
            "pretrainValDocs": len(corpus["pretrain_val"]),
            "sftTrainExamples": len(corpus["sft_train"]),
            "sftValExamples": len(corpus["sft_val"]),
        },
        "totalTrainingSeconds": total_elapsed,
        "completedAt": datetime.now(timezone.utc).isoformat(),
        "stages": [stage1_report, stage2_report],
        "activeModelDir": str(out_dir / "active"),
    }

    write_json(report_path, final_report)
    write_json(progress_path, {
        "status": "completed",
        "stage": "Stage2_Core_Hydrogen",
        "phase": "completed",
        "step": stage2_report["pretrainStepsCompleted"] + stage2_report["sftStepsCompleted"],
        "totalSteps": stage2_report["pretrainStepsCompleted"] + stage2_report["sftStepsCompleted"],
        "latestValLoss": stage2_report["finalMetrics"]["valCrossEntropy"],
        "latestValPpl": stage2_report["finalMetrics"]["perplexity"],
        "sftValLossAfter": stage2_report["sftValLossAfter"],
        "examplesProcessed": stage1_report["examplesProcessed"] + stage2_report["examplesProcessed"],
        "elapsedSeconds": total_elapsed,
        "rssMB": get_rss_mb(),
    })
    print(
        f"\n[HI-Train] ALL STAGES COMPLETE in {total_elapsed}s! "
        f"Stage1 ppl={stage1_report['finalMetrics']['perplexity']} -> "
        f"Stage2 ppl={stage2_report['finalMetrics']['perplexity']} "
        f"(SFT loss {stage2_report['sftValLossBefore']} -> {stage2_report['sftValLossAfter']})",
        flush=True,
    )


if __name__ == "__main__":
    main()
