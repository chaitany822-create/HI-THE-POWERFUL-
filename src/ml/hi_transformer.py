#!/usr/bin/env python3
"""
HI Original Decoder-Only Transformer Architecture (HIForCausalLM)
Built completely from scratch in PyTorch with zero pretrained or third-party LLM weights.

Architecture Components:
  1. HIEmbedding: Learned token embedding layer
  2. HIRotaryPositionalEncoding: Rotary Positional Encoding (RoPE) sin/cos caches
  3. HIRMSNorm: Root Mean Square Layer Normalization
  4. HICausalSelfAttention: Multi-Head Masked Causal Self-Attention + KV-Cache
  5. HISwiGLUFeedForward: Gated SwiGLU Feed-Forward Network
  6. HITransformerBlock: Pre-norm residual Transformer decoder block
  7. HIForCausalLM: Full autoregressive LLM with weight-tied LM head, next-token
     cross-entropy loss, and streaming KV-cached nucleus/top-k decoder.
"""

import json
import math
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Dict, Generator, List, Optional, Tuple

import torch
import torch.nn as nn
import torch.nn.functional as F


@dataclass
class HIConfig:
    model_name: str = "HI-Core-Transformer-v1"
    vocab_size: int = 4096
    d_model: int = 256
    n_layers: int = 6
    n_heads: int = 8
    d_ff: int = 704
    max_seq_len: int = 256
    dropout: float = 0.08
    rope_theta: float = 10000.0
    norm_eps: float = 1e-6
    tie_embeddings: bool = True

    @property
    def head_dim(self) -> int:
        if self.d_model % self.n_heads != 0:
            raise ValueError(f"d_model ({self.d_model}) must be divisible by n_heads ({self.n_heads})")
        return self.d_model // self.n_heads

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "HIConfig":
        valid = {k: v for k, v in data.items() if k in cls.__dataclass_fields__}
        return cls(**valid)


class HIRMSNorm(nn.Module):
    def __init__(self, dim: int, eps: float = 1e-6) -> None:
        super().__init__()
        self.eps = eps
        self.weight = nn.Parameter(torch.ones(dim))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        norm = x * torch.rsqrt(x.pow(2).mean(dim=-1, keepdim=True) + self.eps)
        return norm * self.weight


class HIRotaryPositionalEncoding(nn.Module):
    """Precomputed Rotary Positional Encoding (RoPE) tables for exact token positions."""

    def __init__(self, head_dim: int, max_seq_len: int, theta: float = 10000.0) -> None:
        super().__init__()
        inv_freq = 1.0 / (theta ** (torch.arange(0, head_dim, 2, dtype=torch.float32) / head_dim))
        positions = torch.arange(0, max_seq_len, dtype=torch.float32)
        freqs = torch.outer(positions, inv_freq)  # [T, head_dim // 2]
        emb = torch.cat([freqs, freqs], dim=-1)    # [T, head_dim]
        self.register_buffer("cos_cached", emb.cos(), persistent=False)
        self.register_buffer("sin_cached", emb.sin(), persistent=False)

    @staticmethod
    def _rotate_half(x: torch.Tensor) -> torch.Tensor:
        half = x.shape[-1] // 2
        x1 = x[..., :half]
        x2 = x[..., half:]
        return torch.cat([-x2, x1], dim=-1)

    def forward(
        self, q: torch.Tensor, k: torch.Tensor, start_pos: int = 0
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        # q, k: [B, n_heads, T, head_dim]
        seq_len = q.shape[-2]
        end_pos = start_pos + seq_len
        cos = self.cos_cached[start_pos:end_pos].unsqueeze(0).unsqueeze(0)
        sin = self.sin_cached[start_pos:end_pos].unsqueeze(0).unsqueeze(0)
        q_rot = (q * cos) + (self._rotate_half(q) * sin)
        k_rot = (k * cos) + (self._rotate_half(k) * sin)
        return q_rot, k_rot


class HICausalSelfAttention(nn.Module):
    """Multi-head masked causal self-attention with KV-cache and explicit attention math."""

    def __init__(self, cfg: HIConfig, rope: HIRotaryPositionalEncoding) -> None:
        super().__init__()
        self.n_heads = cfg.n_heads
        self.head_dim = cfg.head_dim
        self.d_model = cfg.d_model
        self.rope = rope

        self.q_proj = nn.Linear(cfg.d_model, cfg.d_model, bias=False)
        self.k_proj = nn.Linear(cfg.d_model, cfg.d_model, bias=False)
        self.v_proj = nn.Linear(cfg.d_model, cfg.d_model, bias=False)
        self.o_proj = nn.Linear(cfg.d_model, cfg.d_model, bias=False)
        self.attn_dropout = nn.Dropout(cfg.dropout)
        self.resid_dropout = nn.Dropout(cfg.dropout)

        mask = torch.tril(torch.ones(cfg.max_seq_len, cfg.max_seq_len, dtype=torch.bool))
        self.register_buffer("causal_mask", mask, persistent=False)

    def forward(
        self,
        x: torch.Tensor,
        past_kv: Optional[Tuple[torch.Tensor, torch.Tensor]] = None,
        use_cache: bool = False,
    ) -> Tuple[torch.Tensor, Optional[Tuple[torch.Tensor, torch.Tensor]]]:
        bsz, seq_len, _ = x.shape

        q = self.q_proj(x).view(bsz, seq_len, self.n_heads, self.head_dim).transpose(1, 2)
        k = self.k_proj(x).view(bsz, seq_len, self.n_heads, self.head_dim).transpose(1, 2)
        v = self.v_proj(x).view(bsz, seq_len, self.n_heads, self.head_dim).transpose(1, 2)

        start_pos = past_kv[0].shape[-2] if past_kv is not None else 0
        q, k = self.rope(q, k, start_pos=start_pos)

        if past_kv is not None:
            k = torch.cat([past_kv[0], k], dim=-2)
            v = torch.cat([past_kv[1], v], dim=-2)

        new_kv = (k, v) if use_cache else None

        total_len = k.shape[-2]
        scale = 1.0 / math.sqrt(self.head_dim)
        scores = torch.matmul(q, k.transpose(-2, -1)) * scale

        # Apply strict causal lower-triangular mask
        causal_slice = self.causal_mask[start_pos : start_pos + seq_len, :total_len]
        scores = scores.masked_fill(~causal_slice.unsqueeze(0).unsqueeze(0), float("-inf"))

        probs = F.softmax(scores, dim=-1)
        probs = self.attn_dropout(probs)

        ctx = torch.matmul(probs, v)
        ctx = ctx.transpose(1, 2).contiguous().view(bsz, seq_len, self.d_model)
        out = self.resid_dropout(self.o_proj(ctx))
        return out, new_kv


class HISwiGLUFeedForward(nn.Module):
    """Gated SwiGLU Feed-Forward Network: down(SiLU(gate(x)) * up(x))."""

    def __init__(self, cfg: HIConfig) -> None:
        super().__init__()
        self.gate_proj = nn.Linear(cfg.d_model, cfg.d_ff, bias=False)
        self.up_proj = nn.Linear(cfg.d_model, cfg.d_ff, bias=False)
        self.down_proj = nn.Linear(cfg.d_ff, cfg.d_model, bias=False)
        self.dropout = nn.Dropout(cfg.dropout)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        gated = F.silu(self.gate_proj(x)) * self.up_proj(x)
        return self.dropout(self.down_proj(gated))


class HITransformerBlock(nn.Module):
    """Pre-Norm Decoder Transformer Block combining Causal Attention + SwiGLU FFN."""

    def __init__(self, cfg: HIConfig, rope: HIRotaryPositionalEncoding) -> None:
        super().__init__()
        self.norm1 = HIRMSNorm(cfg.d_model, eps=cfg.norm_eps)
        self.attn = HICausalSelfAttention(cfg, rope)
        self.norm2 = HIRMSNorm(cfg.d_model, eps=cfg.norm_eps)
        self.ffn = HISwiGLUFeedForward(cfg)

    def forward(
        self,
        x: torch.Tensor,
        past_kv: Optional[Tuple[torch.Tensor, torch.Tensor]] = None,
        use_cache: bool = False,
    ) -> Tuple[torch.Tensor, Optional[Tuple[torch.Tensor, torch.Tensor]]]:
        attn_out, new_kv = self.attn(self.norm1(x), past_kv=past_kv, use_cache=use_cache)
        x = x + attn_out
        x = x + self.ffn(self.norm2(x))
        return x, new_kv


class HIEmbedding(nn.Module):
    def __init__(self, cfg: HIConfig) -> None:
        super().__init__()
        self.token_embedding = nn.Embedding(cfg.vocab_size, cfg.d_model)
        self.drop = nn.Dropout(cfg.dropout)

    def forward(self, input_ids: torch.Tensor) -> torch.Tensor:
        return self.drop(self.token_embedding(input_ids))


class HIForCausalLM(nn.Module):
    """HI's Original Autoregressive Transformer Language Model."""

    def __init__(self, cfg: HIConfig) -> None:
        super().__init__()
        self.config = cfg
        self.embedding = HIEmbedding(cfg)
        self.rope = HIRotaryPositionalEncoding(cfg.head_dim, cfg.max_seq_len, theta=cfg.rope_theta)
        self.blocks = nn.ModuleList([HITransformerBlock(cfg, self.rope) for _ in range(cfg.n_layers)])
        self.final_norm = HIRMSNorm(cfg.d_model, eps=cfg.norm_eps)
        self.lm_head = nn.Linear(cfg.d_model, cfg.vocab_size, bias=False)

        if cfg.tie_embeddings:
            self.lm_head.weight = self.embedding.token_embedding.weight

        self.apply(self._init_weights)
        # Depth-scaled residual projection initialization
        resid_std = 0.02 / math.sqrt(2 * max(1, cfg.n_layers))
        for name, param in self.named_parameters():
            if name.endswith("o_proj.weight") or name.endswith("down_proj.weight"):
                nn.init.normal_(param, mean=0.0, std=resid_std)

    @staticmethod
    def _init_weights(module: nn.Module) -> None:
        if isinstance(module, nn.Linear):
            nn.init.normal_(module.weight, mean=0.0, std=0.02)
            if module.bias is not None:
                nn.init.zeros_(module.bias)
        elif isinstance(module, nn.Embedding):
            nn.init.normal_(module.weight, mean=0.0, std=0.02)

    def count_parameters(self, unique: bool = True) -> int:
        if unique:
            seen = set()
            total = 0
            for p in self.parameters():
                if id(p) not in seen:
                    seen.add(id(p))
                    total += p.numel()
            return total
        return sum(p.numel() for p in self.parameters())

    def architecture_summary(self) -> Dict[str, Any]:
        unique_params = self.count_parameters(unique=True)
        return {
            "modelName": self.config.model_name,
            "architecture": "Decoder-Only Pre-Norm Causal Transformer (RoPE + RMSNorm + SwiGLU)",
            "vocabSize": self.config.vocab_size,
            "dModel": self.config.d_model,
            "layers": self.config.n_layers,
            "attentionHeads": self.config.n_heads,
            "headDim": self.config.head_dim,
            "feedForwardDim": self.config.d_ff,
            "contextLength": self.config.max_seq_len,
            "tiedEmbeddings": self.config.tie_embeddings,
            "totalParameters": unique_params,
            "approxMemoryMB_fp32": round((unique_params * 4) / (1024 * 1024), 2),
        }

    def forward(
        self,
        input_ids: torch.Tensor,
        labels: Optional[torch.Tensor] = None,
        past_key_values: Optional[List[Tuple[torch.Tensor, torch.Tensor]]] = None,
        use_cache: bool = False,
    ) -> Dict[str, Any]:
        x = self.embedding(input_ids)
        new_kv_list: List[Tuple[torch.Tensor, torch.Tensor]] = []

        for idx, block in enumerate(self.blocks):
            layer_past = past_key_values[idx] if past_key_values is not None else None
            x, layer_kv = block(x, past_kv=layer_past, use_cache=use_cache)
            if use_cache and layer_kv is not None:
                new_kv_list.append(layer_kv)

        x = self.final_norm(x)
        logits = self.lm_head(x)

        loss = None
        if labels is not None:
            shift_logits = logits[:, :-1, :].contiguous()
            shift_labels = labels[:, 1:].contiguous()
            loss = F.cross_entropy(
                shift_logits.view(-1, shift_logits.size(-1)),
                shift_labels.view(-1),
                ignore_index=-100,
            )

        return {
            "logits": logits,
            "loss": loss,
            "past_key_values": new_kv_list if use_cache else None,
        }

    @torch.no_grad()
    def generate_stream(
        self,
        prompt_ids: List[int],
        max_new_tokens: int = 96,
        temperature: float = 0.55,
        top_k: int = 28,
        top_p: float = 0.88,
        repetition_penalty: float = 1.25,
        frequency_penalty: float = 0.4,
        no_repeat_ngram_size: int = 3,
        min_new_tokens: int = 4,
        stop_token_ids: Optional[List[int]] = None,
        ban_token_ids: Optional[List[int]] = None,
    ) -> Generator[int, None, None]:
        """Autoregressive KV-cached next-token generator with anti-repetition & loop safeguards."""
        self.eval()
        stop_set = set(stop_token_ids or [])
        # Always ban structural padding/control tokens from leaking into generated prose
        ban_set = set(ban_token_ids if ban_token_ids is not None else [0, 1, 3, 6])
        max_ctx = self.config.max_seq_len

        ctx = list(prompt_ids[-(max_ctx - 1) :]) if prompt_ids else [1]
        generated: List[int] = []

        input_tensor = torch.tensor([ctx], dtype=torch.long)
        out = self.forward(input_tensor, use_cache=True)
        logits = out["logits"][0, -1, :]
        past_kv = out["past_key_values"]

        # Track n-grams across generated output to prevent repetitive loops
        banned_ngrams: Dict[Tuple[int, ...], set] = {}

        for step in range(max_new_tokens):
            if len(ctx) + step >= max_ctx:
                break

            step_logits = logits.clone()

            # 1. Frequency + presence repetition penalty over recent tokens
            freq_counts: Dict[int, int] = {}
            for tid in generated[-72:]:
                freq_counts[tid] = freq_counts.get(tid, 0) + 1
            for tid in ctx[-24:]:
                if tid not in freq_counts:
                    freq_counts[tid] = 1

            for tid, count in freq_counts.items():
                if tid in stop_set:
                    continue
                eff_rep = min(2.4, repetition_penalty ** min(3, count))
                if step_logits[tid] > 0:
                    step_logits[tid] /= eff_rep
                else:
                    step_logits[tid] *= eff_rep
                if tid in generated[-72:]:
                    step_logits[tid] -= frequency_penalty * min(6, count)

            # 2. Block repeated n-grams (n=3 kills "the a the the" cycles cleanly)
            if no_repeat_ngram_size >= 2 and len(generated) >= no_repeat_ngram_size - 1:
                prefix = tuple(generated[-(no_repeat_ngram_size - 1) :])
                blocked = banned_ngrams.get(prefix)
                if blocked:
                    for b_tid in blocked:
                        if b_tid not in stop_set:
                            step_logits[b_tid] = float("-inf")

            # 3. Mask structural/control tokens cleanly & defer EOS until min_new_tokens
            for bad_id in ban_set:
                if 0 <= bad_id < step_logits.size(-1):
                    step_logits[bad_id] = float("-inf")
            if step < min_new_tokens:
                for s_id in stop_set:
                    if 0 <= s_id < step_logits.size(-1):
                        step_logits[s_id] = float("-inf")

            # Guard against -inf collapse
            if not torch.isfinite(step_logits).any():
                break

            if temperature <= 0.05:
                next_id = int(torch.argmax(step_logits).item())
            else:
                scaled = step_logits / max(0.05, temperature)
                if 0 < top_k < scaled.size(-1):
                    v, _ = torch.topk(scaled, min(top_k, int(torch.isfinite(scaled).sum().item()) or 1))
                    scaled = scaled.masked_fill(scaled < v[-1], float("-inf"))

                if 0.0 < top_p < 1.0:
                    sorted_logits, sorted_indices = torch.sort(scaled, descending=True)
                    cumulative_probs = torch.cumsum(F.softmax(sorted_logits, dim=-1), dim=-1)
                    sorted_remove = cumulative_probs > top_p
                    sorted_remove[1:] = sorted_remove[:-1].clone()
                    sorted_remove[0] = False
                    indices_to_remove = sorted_indices[sorted_remove]
                    scaled[indices_to_remove] = float("-inf")

                probs = F.softmax(scaled, dim=-1)
                if not torch.isfinite(probs).all() or probs.sum().item() <= 0:
                    next_id = int(torch.argmax(step_logits).item())
                else:
                    next_id = int(torch.multinomial(probs, num_samples=1).item())

            if next_id in stop_set:
                break

            # Update banned n-gram map before appending next_id
            if no_repeat_ngram_size >= 2 and len(generated) >= no_repeat_ngram_size - 1:
                prefix = tuple(generated[-(no_repeat_ngram_size - 1) :])
                banned_ngrams.setdefault(prefix, set()).add(next_id)

            generated.append(next_id)
            yield next_id

            # 4. Degenerate alternating-pair loop termination safeguard
            if len(generated) >= 6:
                if generated[-1] == generated[-3] == generated[-5] and generated[-2] == generated[-4] == generated[-6]:
                    break
            if len(generated) >= 4 and len(set(generated[-4:])) == 1:
                break

            next_tensor = torch.tensor([[next_id]], dtype=torch.long)
            out = self.forward(next_tensor, past_key_values=past_kv, use_cache=True)
            logits = out["logits"][0, -1, :]
            past_kv = out["past_key_values"]

    def verify_weights_finite(self) -> bool:
        for param in self.parameters():
            if not torch.isfinite(param).all():
                return False
        return True

    def save_checkpoint(
        self,
        ckpt_dir: str | Path,
        optimizer: Optional[torch.optim.Optimizer] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> Path:
        out_dir = Path(ckpt_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "model_config.json").write_text(json.dumps(self.config.to_dict(), indent=2), encoding="utf-8")
        payload: Dict[str, Any] = {
            "model_state_dict": self.state_dict(),
            "config": self.config.to_dict(),
            "metadata": metadata or {},
        }
        if optimizer is not None:
            payload["optimizer_state_dict"] = optimizer.state_dict()
        ckpt_file = out_dir / "hi_model.pt"
        torch.save(payload, ckpt_file)
        if metadata is not None:
            (out_dir / "checkpoint_meta.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
        return ckpt_file

    @classmethod
    def load_checkpoint(
        cls,
        ckpt_dir: str | Path,
        load_optimizer: bool = False,
    ) -> Tuple["HIForCausalLM", Dict[str, Any]]:
        cdir = Path(ckpt_dir)
        ckpt_file = cdir / "hi_model.pt"
        if not ckpt_file.exists():
            raise FileNotFoundError(f"Checkpoint weights file missing: {ckpt_file}")
        raw = torch.load(ckpt_file, map_location="cpu", weights_only=False)
        cfg = HIConfig.from_dict(raw["config"])
        model = cls(cfg)
        model.load_state_dict(raw["model_state_dict"], strict=True)
        if not model.verify_weights_finite():
            raise ValueError(f"Loaded checkpoint contains NaN/Inf weights: {ckpt_file}")
        meta = dict(raw.get("metadata") or {})
        if load_optimizer and "optimizer_state_dict" in raw:
            meta["optimizer_state_dict"] = raw["optimizer_state_dict"]
        return model, meta
