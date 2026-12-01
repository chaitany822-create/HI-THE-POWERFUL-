#!/usr/bin/env python3
"""
HI Native Tokenizer & Vocabulary (HITokenizer)
Built completely from scratch using Byte-Level Byte-Pair Encoding (BPE).
Zero external pretrained tokenizer or vocabulary files are used.

Token ID Layout:
  0: <|pad|>
  1: <|bos|>
  2: <|eos|>
  3: <|sys|>
  4: <|user|>
  5: <|hi|>
  6: <|sep|>
  7..262: Raw UTF-8 bytes 0x00..0xFF (guarantees zero unknown/<unk> tokens)
  263..vocab_size-1: Corpus-learned BPE merge tokens
"""

import heapq
import json
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

SPECIAL_TOKENS: List[str] = [
    "<|pad|>",
    "<|bos|>",
    "<|eos|>",
    "<|sys|>",
    "<|user|>",
    "<|hi|>",
    "<|sep|>",
]

NUM_SPECIAL = len(SPECIAL_TOKENS)
BYTE_OFFSET = NUM_SPECIAL
BASE_VOCAB_SIZE = NUM_SPECIAL + 256  # 263

# Clean regex pre-tokenizer separating contractions, words (with leading space),
# numbers, whitespace runs, and punctuation/operators cleanly.
PRETOKEN_PATTERN = re.compile(
    r"""'s|'t|'re|'ve|'m|'ll|'d| ?[A-Za-z]+| ?[0-9]+| ?[^\sA-Za-z0-9]+|\s+(?!\S)|\s+"""
)


class HITokenizer:
    def __init__(
        self,
        merges: Optional[List[Tuple[int, int, int]]] = None,
        vocab_size: int = BASE_VOCAB_SIZE,
    ) -> None:
        self.special_tokens: Dict[str, int] = {tok: i for i, tok in enumerate(SPECIAL_TOKENS)}
        self.id_to_special: Dict[int, str] = {i: tok for i, tok in enumerate(SPECIAL_TOKENS)}

        self.pad_id = self.special_tokens["<|pad|>"]
        self.bos_id = self.special_tokens["<|bos|>"]
        self.eos_id = self.special_tokens["<|eos|>"]
        self.sys_id = self.special_tokens["<|sys|>"]
        self.user_id = self.special_tokens["<|user|>"]
        self.hi_id = self.special_tokens["<|hi|>"]
        self.sep_id = self.special_tokens["<|sep|>"]

        # Map each token id -> raw byte sequence (for non-special tokens)
        self.token_bytes: Dict[int, bytes] = {
            BYTE_OFFSET + b: bytes([b]) for b in range(256)
        }
        self.merges: List[Tuple[int, int, int]] = []
        self.merge_ranks: Dict[Tuple[int, int], Tuple[int, int]] = {}  # (a, b) -> (rank, new_id)
        self._chunk_cache: Dict[str, List[int]] = {}

        if merges:
            for rank, (a, b, new_id) in enumerate(merges):
                self.merges.append((a, b, new_id))
                self.merge_ranks[(a, b)] = (rank, new_id)
                self.token_bytes[new_id] = self.token_bytes[a] + self.token_bytes[b]

        self.vocab_size = max(vocab_size, BASE_VOCAB_SIZE + len(self.merges))

    @classmethod
    def train_from_texts(
        cls,
        texts: Iterable[str],
        target_vocab_size: int = 4096,
        min_freq: int = 2,
        max_chunks: int = 120000,
    ) -> "HITokenizer":
        """
        Train an original Byte-Level BPE vocabulary from scratch on corpus texts.
        Uses incremental pair-index updates for fast CPU execution.
        """
        chunk_counts: Counter[str] = Counter()
        for doc in texts:
            if not doc:
                continue
            for match in PRETOKEN_PATTERN.findall(doc):
                chunk_counts[match] += 1
            if len(chunk_counts) >= max_chunks:
                break

        # Represent each unique chunk as tuple of initial byte-token IDs + frequency
        word_seqs: List[List[int]] = []
        word_freqs: List[int] = []
        for chunk_str, freq in chunk_counts.items():
            raw = chunk_str.encode("utf-8")
            if not raw:
                continue
            seq = [BYTE_OFFSET + b for b in raw]
            if len(seq) >= 2:
                word_seqs.append(seq)
                word_freqs.append(freq)

        pair_counts: Dict[Tuple[int, int], int] = defaultdict(int)
        pair_to_words: Dict[Tuple[int, int], set] = defaultdict(set)

        for wid, seq in enumerate(word_seqs):
            f = word_freqs[wid]
            for i in range(len(seq) - 1):
                p = (seq[i], seq[i + 1])
                pair_counts[p] += f
                pair_to_words[p].add(wid)

        heap: List[Tuple[int, Tuple[int, int]]] = [
            (-cnt, pair) for pair, cnt in pair_counts.items() if cnt >= min_freq
        ]
        heapq.heapify(heap)

        num_merges = max(0, target_vocab_size - BASE_VOCAB_SIZE)
        learned_merges: List[Tuple[int, int, int]] = []
        next_id = BASE_VOCAB_SIZE

        while len(learned_merges) < num_merges and heap:
            neg_cnt, best_pair = heapq.heappop(heap)
            cur_cnt = pair_counts.get(best_pair, 0)
            if cur_cnt < min_freq or -neg_cnt != cur_cnt:
                if cur_cnt >= min_freq:
                    heapq.heappush(heap, (-cur_cnt, best_pair))
                continue

            a, b = best_pair
            new_id = next_id
            next_id += 1
            learned_merges.append((a, b, new_id))

            affected_wids = list(pair_to_words.get(best_pair, ()))
            touched_pairs: set = set()

            for wid in affected_wids:
                seq = word_seqs[wid]
                if len(seq) < 2:
                    continue
                f = word_freqs[wid]

                # Remove old adjacent pairs for this sequence
                for i in range(len(seq) - 1):
                    old_p = (seq[i], seq[i + 1])
                    pair_counts[old_p] -= f
                    touched_pairs.add(old_p)

                # Merge occurrences of (a, b) -> new_id
                merged: List[int] = []
                i = 0
                n = len(seq)
                while i < n:
                    if i + 1 < n and seq[i] == a and seq[i + 1] == b:
                        merged.append(new_id)
                        i += 2
                    else:
                        merged.append(seq[i])
                        i += 1
                word_seqs[wid] = merged

                # Add new adjacent pairs
                for i in range(len(merged) - 1):
                    new_p = (merged[i], merged[i + 1])
                    pair_counts[new_p] += f
                    pair_to_words[new_p].add(wid)
                    touched_pairs.add(new_p)

            pair_to_words.pop(best_pair, None)
            pair_counts[best_pair] = 0

            for p in touched_pairs:
                cnt = pair_counts.get(p, 0)
                if cnt >= min_freq:
                    heapq.heappush(heap, (-cnt, p))

        return cls(merges=learned_merges, vocab_size=BASE_VOCAB_SIZE + len(learned_merges))

    def _encode_chunk(self, chunk: str) -> List[int]:
        cached = self._chunk_cache.get(chunk)
        if cached is not None:
            return cached

        ids = [BYTE_OFFSET + b for b in chunk.encode("utf-8")]
        if len(ids) >= 2 and self.merge_ranks:
            while len(ids) >= 2:
                best_pair = None
                best_rank = 1_000_000_000
                best_new_id = -1
                for i in range(len(ids) - 1):
                    pair = (ids[i], ids[i + 1])
                    info = self.merge_ranks.get(pair)
                    if info is not None and info[0] < best_rank:
                        best_rank = info[0]
                        best_pair = pair
                        best_new_id = info[1]
                if best_pair is None:
                    break
                a, b = best_pair
                nxt: List[int] = []
                i = 0
                n = len(ids)
                while i < n:
                    if i + 1 < n and ids[i] == a and ids[i + 1] == b:
                        nxt.append(best_new_id)
                        i += 2
                    else:
                        nxt.append(ids[i])
                        i += 1
                ids = nxt

        if len(self._chunk_cache) < 32768:
            self._chunk_cache[chunk] = ids
        return ids

    def encode(self, text: str, add_bos: bool = False, add_eos: bool = False) -> List[int]:
        if not text:
            out: List[int] = []
            if add_bos:
                out.append(self.bos_id)
            if add_eos:
                out.append(self.eos_id)
            return out

        tokens: List[int] = [self.bos_id] if add_bos else []

        # Split around special tokens cleanly if present
        special_regex = "(" + "|".join(re.escape(s) for s in SPECIAL_TOKENS) + ")"
        parts = re.split(special_regex, text)
        for part in parts:
            if not part:
                continue
            sid = self.special_tokens.get(part)
            if sid is not None:
                tokens.append(sid)
            else:
                for chunk in PRETOKEN_PATTERN.findall(part):
                    tokens.extend(self._encode_chunk(chunk))

        if add_eos:
            tokens.append(self.eos_id)
        return tokens

    def decode(self, ids: Sequence[int], skip_special_tokens: bool = True) -> str:
        buf = bytearray()
        parts: List[str] = []
        for tid in ids:
            tid_int = int(tid)
            if tid_int in self.id_to_special:
                if not skip_special_tokens:
                    if buf:
                        parts.append(buf.decode("utf-8", errors="replace"))
                        buf.clear()
                    parts.append(self.id_to_special[tid_int])
                continue
            b = self.token_bytes.get(tid_int)
            if b is not None:
                buf.extend(b)
        if buf:
            parts.append(buf.decode("utf-8", errors="replace"))
        return "".join(parts)

    def decode_token_bytes(self, tid: int) -> bytes:
        if tid in self.id_to_special:
            return b""
        return self.token_bytes.get(int(tid), b"")

    def format_chat_prompt(
        self,
        messages: List[Dict[str, str]],
        max_seq_len: int = 256,
        reserve_generation_tokens: int = 96,
    ) -> List[int]:
        """
        Format multi-turn dialogue cleanly within HI's context window:
          <|bos|><|sys|>...<|user|>...<|hi|>...<|eos|><|user|>...<|hi|>
        Preserves structural boundary tokens (<|bos|>, <|sys|>, <|user|>, <|hi|>)
        and guarantees generation headroom of `reserve_generation_tokens`.
        """
        system_prompt = ""
        dialogue: List[Dict[str, str]] = []
        for m in messages:
            role = (m.get("role") or "user").strip().lower()
            content = (m.get("content") or "").strip()
            if not content:
                continue
            if role == "system" and not system_prompt:
                system_prompt = content
            else:
                dialogue.append({"role": role, "content": content})

        if not dialogue:
            dialogue = [{"role": "user", "content": "Hello"}]

        reserve = min(max(32, reserve_generation_tokens), max(48, max_seq_len // 2))
        max_prompt_tokens = max(32, max_seq_len - reserve)

        sys_ids: List[int] = [self.bos_id]
        if system_prompt:
            raw_sys = self.encode(system_prompt)
            max_sys_content = max(16, min(96, max_prompt_tokens // 2))
            if len(raw_sys) > max_sys_content:
                raw_sys = raw_sys[:max_sys_content]
            sys_ids.append(self.sys_id)
            sys_ids.extend(raw_sys)

        turn_blocks: List[List[int]] = []
        for turn in dialogue:
            if turn["role"] == "assistant":
                turn_blocks.append([self.hi_id] + self.encode(turn["content"]) + [self.eos_id])
            else:
                turn_blocks.append([self.user_id] + self.encode(turn["content"]))

        # Always keep the latest user turn intact inside budget; fill older turns newest-first
        remaining_budget = max(12, max_prompt_tokens - len(sys_ids) - 1)  # -1 for trailing <|hi|>
        latest_blk = turn_blocks[-1]
        if len(latest_blk) > remaining_budget:
            # Keep <|user|> marker + latest tokens of the query
            latest_blk = [latest_blk[0]] + latest_blk[1 : remaining_budget]

        selected_reversed: List[List[int]] = [latest_blk]
        used = len(latest_blk)
        for blk in reversed(turn_blocks[:-1]):
            if used + len(blk) <= remaining_budget:
                selected_reversed.append(blk)
                used += len(blk)
            else:
                break

        prompt_ids = list(sys_ids)
        for blk in reversed(selected_reversed):
            prompt_ids.extend(blk)
        prompt_ids.append(self.hi_id)
        return prompt_ids[:max_prompt_tokens]

    def token_preview(self, limit: int = 24) -> List[Dict[str, str]]:
        samples: List[Dict[str, str]] = []
        start_id = BASE_VOCAB_SIZE
        end_id = min(self.vocab_size, start_id + limit)
        for tid in range(start_id, end_id):
            txt = self.token_bytes.get(tid, b"").decode("utf-8", errors="replace")
            samples.append({"id": str(tid), "token": repr(txt)})
        return samples

    def save(self, path: str | Path) -> None:
        out_path = Path(path)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "version": "1.0",
            "special_tokens": SPECIAL_TOKENS,
            "vocab_size": self.vocab_size,
            "merges": self.merges,
        }
        out_path.write_text(json.dumps(payload), encoding="utf-8")

    @classmethod
    def load(cls, path: str | Path) -> "HITokenizer":
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        merges = [tuple(m) for m in data.get("merges", [])]
        return cls(merges=merges, vocab_size=int(data.get("vocab_size", BASE_VOCAB_SIZE + len(merges))))
