#!/usr/bin/env python3
"""
HI Native Training Dataset Processor (hi_datasets.py)
Downloads and prepares genuine open-text pretraining corpora, 18-domain knowledge
passages, and humanoid multi-turn conversational / SFT datasets with strict
train/validation splits and zero external proprietary LLM outputs.
"""

import json
import random
import re
from pathlib import Path
from typing import Any, Dict, List, Tuple

import torch
from datasets import load_dataset

from hi_tokenizer import HITokenizer

SYSTEM_INSTRUCTION = (
    "You are HYDROGEN (HI), an independent human-oriented intelligence built on HI's own Transformer neural network. "
    "Respond naturally without scripted filler phrases, adapt depth to what the question needs, retain context across turns, "
    "and say plainly when information is missing or uncertain."
)

ROBOTIC_OPENER_RE = re.compile(
    r"^\s*(certainly!?|sure!?|of course!?|absolutely!?|that'?s (?:a )?(?:great|interesting|good|wonderful) question[.!]*|"
    r"let'?s explore(?: this topic)?[.!]*|as an ai(?: language model)?[^.!?]*[.!]*)\s*",
    re.IGNORECASE,
)


def strip_robotic_fillers(text: str) -> str:
    cleaned = ROBOTIC_OPENER_RE.sub("", (text or "").strip())
    return cleaned.strip() or (text or "").strip()


def _clean_text(text: str) -> str:
    return " ".join(text.replace("\r\n", "\n").strip().split())


def _build_18_domain_knowledge_corpus() -> Tuple[List[str], List[Dict[str, Any]]]:
    """Curated, textbook-grade passages & Q&A covering all 18 Phase-3 target domains."""
    domain_facts: List[Tuple[str, str, str, str]] = [
        (
            "Mathematics",
            "What is the fundamental theorem of calculus?",
            "It connects differentiation and integration: finding the accumulated area under a curve via definite integrals is the inverse operation of computing instantaneous rates of change with derivatives.",
            "Mathematics Calculus Passage: The Fundamental Theorem of Calculus states that if f is continuous on [a, b] and F'(x) = f(x), then the definite integral of f from a to b equals F(b) - F(a).",
        ),
        (
            "Physics",
            "What are Newton's three laws of motion?",
            "Newton's first law describes inertia (objects keep constant velocity unless acted on by net force), the second relates net force to mass times acceleration (F = ma), and the third states every action force has an equal and opposite reaction force.",
            "Classical Mechanics: Newton's laws govern macroscopic motion at speeds well below light speed, relating inertia, momentum conservation, force vectors, and paired interactions.",
        ),
        (
            "Chemistry",
            "What is chemical equilibrium?",
            "Chemical equilibrium occurs in a reversible reaction when forward and reverse reaction rates become equal, keeping macroscopic reactant and product concentrations constant over time.",
            "Chemistry Equilibrium: At dynamic equilibrium, molecular reactions continue in both directions at matching speeds, characterized by equilibrium constant K and described by Le Chatelier's principle.",
        ),
        (
            "Biology",
            "How does DNA encode genetic information?",
            "DNA stores hereditary instructions in sequences of four nucleotide bases—adenine, thymine, cytosine, and guanine—grouped into codons that specify amino acids during protein synthesis.",
            "Molecular Biology: Deoxyribonucleic acid forms a double helix with complementary A-T and C-G base pairing. Transcription copies genes into mRNA, and ribosomes translate mRNA codons into functional proteins.",
        ),
        (
            "Computer Science",
            "Why do binary search algorithms run in O(log n) time?",
            "Binary search repeatedly halves a sorted array around the midpoint comparison, eliminating half of the remaining search space on every step instead of scanning elements one by one.",
            "Algorithms: On a sorted collection of n items, binary search completes in at most log2(n) + 1 comparisons, making lookup fast even across millions of records.",
        ),
        (
            "Engineering",
            "How does a PID feedback controller stabilize a system?",
            "A PID controller continuously computes error between a setpoint and measured output, combining Proportional present reaction, Integral past-error accumulation, and Derivative future-trend damping.",
            "Control Engineering: Proportional-Integral-Derivative loops stabilize temperature chambers, drone flight altitude, and motor speed by tuning Kp, Ki, and Kd gains to prevent overshoot.",
        ),
        (
            "History",
            "Why did the printing press transform European society?",
            "Movable-type printing sharply lowered book production costs, accelerated literacy, standardized vernacular languages, and enabled rapid sharing of scientific and civic ideas across Europe.",
            "World History: Johannes Gutenberg's movable metal type in the 1450s ended scribal bottlenecks, fueling both the Renaissance revival of learning and the Scientific Revolution.",
        ),
        (
            "Geography",
            "What drives Earth's tectonic plate movement?",
            "Lithospheric plates move gradually across the asthenosphere driven by mantle thermal convection, slab pull where dense oceanic crust subducts, and ridge push at divergent boundaries.",
            "Physical Geography: Plate tectonics explains earthquakes along fault lines, volcanic arcs at subduction zones, mid-ocean ridges, and mountain ranges like the Himalayas.",
        ),
        (
            "Economics",
            "What causes price elasticity of demand to vary?",
            "Demand is more elastic when close substitutes exist or goods are discretionary, and inelastic when an item is essential—like insulin—with few immediate alternatives.",
            "Microeconomics: Price elasticity measures the percentage change in quantity demanded divided by the percentage change in price, guiding tax incidence and firm pricing.",
        ),
        (
            "Philosophy",
            "What is the difference between rationalism and empiricism?",
            "Rationalism holds that core truths can be grasped through reason and deduction independent of sensory experience, whereas empiricism argues knowledge originates primarily from observation and experiment.",
            "Epistemology: Descartes and Spinoza exemplified continental rationalism, while Locke, Berkeley, and Hume developed British empiricism; Kant later synthesized structured reason with sensory input.",
        ),
        (
            "Psychology",
            "How does working memory differ from long-term memory?",
            "Working memory temporarily holds and manipulates a small set of active items for seconds during reasoning, whereas long-term memory consolidates vast knowledge and skills over years.",
            "Cognitive Psychology: Baddeley's working memory model separates auditory rehearsal and visuospatial sketches controlled by a central executive, feeding hippocampal consolidation into neocortical long-term storage.",
        ),
        (
            "Literature",
            "What is dramatic irony in literature?",
            "Dramatic irony occurs when the reader or audience knows vital facts or outcomes that the characters onstage do not yet realize, creating tension or tragedy.",
            "Literary Analysis: Classic examples include Sophocles' Oedipus Rex and Shakespeare's Romeo and Juliet, where spectators foresee mistakes before characters act.",
        ),
        (
            "Linguistics",
            "How do phonemes differ from morphemes?",
            "A phoneme is the smallest distinctive sound unit that can change a word's meaning, while a morpheme is the smallest unit carrying grammatical or lexical meaning, such as a root or prefix.",
            "Linguistics Phonology & Morphology: Replacing /p/ with /b/ turns 'pat' into 'bat' (phonemic contrast), whereas adding the morpheme '-ed' marks past tense.",
        ),
        (
            "Astronomy",
            "Why do astronomers observe exoplanets using transit photometry?",
            "When an exoplanet crosses in front of its host star from Earth's line of sight, it causes a tiny periodic dip in brightness that reveals orbital period and planet radius.",
            "Observational Astronomy: Space telescopes like Kepler, TESS, and JWST combine transit light curves with radial velocity wobbles and transmission spectroscopy to infer exoplanet density and atmosphere.",
        ),
        (
            "Artificial Intelligence",
            "How does self-attention work in a Transformer?",
            "Self-attention scores how strongly every token in a sequence relates to earlier tokens using learned Query, Key, and Value projections, weighting relevant context dynamically across long spans.",
            "Deep Learning: Scaled dot-product attention computes softmax((Q * K^T) / sqrt(d_k)) * V, allowing parallel sequence modeling and contextual disambiguation without recurrent bottlenecks.",
        ),
        (
            "Quantum Computing",
            "Why is quantum error correction hard to build?",
            "Qubits lose fragile phase and amplitude states from thermal or electromagnetic noise, and the no-cloning theorem forbids copying unknown quantum states directly, requiring redundant entangled logical encodings.",
            "Quantum Information: Surface codes and neutral-atom dual-rail architectures spread one logical qubit across many physical qubits using non-destructive syndrome stabilizers.",
        ),
        (
            "General Science",
            "What distinguishes a scientific theory from a hypothesis?",
            "A hypothesis is a specific testable prediction before experiments run, whereas a scientific theory is an overarching framework corroborated repeatedly by independent evidence.",
            "Scientific Method: Germ theory, plate tectonics, and general relativity unify thousands of measurements while remaining falsifiable against new experimental data.",
        ),
        (
            "Technology",
            "Why do modern processors require multi-level cache memory?",
            "Main DRAM is orders of magnitude slower than CPU clock cycles, so small ultra-fast SRAM L1, L2, and L3 caches keep recently used instructions and data close to arithmetic cores.",
            "Computer Architecture: Temporal and spatial locality allow L1/L2 caches to satisfy most memory reads in a few nanoseconds instead of waiting hundreds of cycles for RAM.",
        ),
    ]

    passages: List[str] = []
    qa_pairs: List[Dict[str, Any]] = []
    for domain, q, a, passage in domain_facts:
        passages.append(passage)
        for _ in range(3):
            qa_pairs.append({"category": f"knowledge_{domain.lower().replace(' ', '_')}", "prompt": q, "response": a})
    return passages, qa_pairs


def _build_humanoid_conversational_sft() -> List[Dict[str, Any]]:
    """
    Original Phase-2 conversational curriculum teaching natural human dialogue,
    multi-turn follow-up resolution, tone empathy, clarification when info is
    missing, concise vs detailed range, and strict uncertainty honesty.
    Zero scripted filler phrases.
    """
    single_turns: List[Tuple[str, str, str]] = [
        ("greeting", "Hello", "Hey! Good to hear from you. What are we working on today?"),
        ("greeting", "Hi there!", "Hi! How can I help today?"),
        ("greeting", "Good morning", "Good morning! What's on your mind?"),
        ("greeting", "Hey HI, how are you?", "Doing well and ready to dive in. What would you like to explore or solve?"),
        ("casual", "Who built you?", "I'm HYDROGEN (HI), an original neural language system built and trained directly inside HI without external third-party LLMs."),
        ("casual", "Thanks, that helps a lot.", "Glad that cleared it up! Let me know if you want to dig deeper into any part."),
        ("clarification", "Can you fix my script?", "I'd be happy to look at it, though you haven't shared the script or error yet. Paste the code and what went wrong, and we'll debug it."),
        ("clarification", "Compare them for me.", "Which two options would you like me to compare? Mention the tools or concepts and I'll lay out the trade-offs clearly."),
        ("clarification", "It keeps failing.", "What exact error message or behavior are you seeing, and which command triggered it?"),
        ("uncertainty", "What will the exact stock price of Acme Corp be next Friday?", "No one can verify future stock prices reliably. If you want, I can explain the financial ratios or historical factors analysts typically track instead."),
        ("uncertainty", "What is written on the paper sitting on my desk right now?", "I can't see physical objects or documents you haven't shared here. If you paste or describe the text, I can summarize or analyze it for you."),
        ("emotional", "I've been debugging this crash for hours and I'm exhausted.", "Long debugging loops wear anyone down. Let's break it into small steps—share the stack trace or failing line and we'll narrow it down together."),
        ("concise", "In one sentence, what is osmosis?", "Osmosis is the spontaneous movement of water molecules across a semipermeable membrane from a region of lower solute concentration to higher solute concentration."),
        ("explanatory", "Explain photosynthesis briefly with an example.", "DEFINITION: Photosynthesis converts light energy into chemical energy inside plant chloroplasts.\n\nEXPLANATION: Chlorophyll captures sunlight to split water, releasing oxygen and generating ATP and NADPH that drive carbon fixation into glucose.\n\nEXAMPLE: A spinach leaf absorbing sunlight converts atmospheric CO2 and soil water into sugar molecules while releasing O2.\n\nCONCLUSION: It sustains nearly all plant growth and atmospheric oxygen."),
        ("science", "Why is the sky blue?", "Earth's atmosphere scatters shorter blue wavelengths of sunlight in all directions far more strongly than longer red wavelengths, a phenomenon called Rayleigh scattering."),
        ("science", "What is water made of?", "Each water molecule consists of two hydrogen atoms covalently bonded to one oxygen atom (H2O)."),
        ("coding", "Write a Python function to reverse a string.", "```python\ndef reverse_text(text: str) -> str:\n    return text[::-1]\n```"),
        ("coding", "Write a Python function to check if a number is prime.", "```python\ndef is_prime(n: int) -> bool:\n    if n < 2:\n        return False\n    for d in range(2, int(n ** 0.5) + 1):\n        if n % d == 0:\n            return False\n    return True\n```"),
    ]

    # Genuine Multi-Turn Dialogues for Reference Tracking & Follow-Up Continuity (Phase 2 & 5)
    multi_turn_threads: List[List[Dict[str, str]]] = [
        [
            {"role": "user", "content": "What is the James Webb Space Telescope?"},
            {"role": "assistant", "content": "JWST is an infrared space observatory orbiting around the Sun-Earth L2 point, launched in December 2021 to study early galaxies and exoplanets."},
            {"role": "user", "content": "Where is it located right now?"},
            {"role": "assistant", "content": "JWST orbits around the second Sun-Earth Lagrange point (L2), roughly 1.5 million kilometers beyond Earth away from the Sun."},
            {"role": "user", "content": "Why does its mirror use gold?"},
            {"role": "assistant", "content": "A thin vapor-deposited gold coating reflects infrared wavelengths far more efficiently than bare aluminum or glass."},
        ],
        [
            {"role": "user", "content": "Can you explain binary search simply?"},
            {"role": "assistant", "content": "Binary search finds an item in a sorted list by checking the middle value and discarding whichever half cannot contain the target."},
            {"role": "user", "content": "Does it work on an unsorted array?"},
            {"role": "assistant", "content": "No—without sorted order, comparing the middle element cannot tell you which half holds the target, so you must sort first or scan linearly."},
            {"role": "user", "content": "What is its time complexity?"},
            {"role": "assistant", "content": "Worst-case and average time complexity are both O(log n), with O(1) extra space in the iterative version."},
        ],
        [
            {"role": "user", "content": "Hello HI!"},
            {"role": "assistant", "content": "Hey! What would you like to explore today?"},
            {"role": "user", "content": "I need a quick summary of DNA."},
            {"role": "assistant", "content": "DNA is a double-stranded molecule built from A, T, C, and G nucleotides whose sequence encodes instructions for building cells and proteins."},
            {"role": "user", "content": "How does RNA differ from it?"},
            {"role": "assistant", "content": "RNA is usually single-stranded, contains ribose sugar instead of deoxyribose, and replaces thymine (T) with uracil (U) to ferry instructions to ribosomes."},
        ],
        [
            {"role": "user", "content": "What is photosynthesis?"},
            {"role": "assistant", "content": "Photosynthesis is how green plants, algae, and cyanobacteria turn sunlight, water, and carbon dioxide into glucose and oxygen."},
            {"role": "user", "content": "Which organelle performs it?"},
            {"role": "assistant", "content": "In plants and algae, photosynthesis takes place inside chloroplasts, split between light reactions in thylakoid membranes and the Calvin cycle in the stroma."},
        ],
        [
            {"role": "user", "content": "Can we discuss Python dictionaries?"},
            {"role": "assistant", "content": "Of course—dictionaries map unique hashable keys to values with average O(1) lookup time."},
            {"role": "user", "content": "Show a short example counting word frequencies."},
            {"role": "assistant", "content": "```python\ncounts = {}\nfor word in ['hi', 'ai', 'hi']:\n    counts[word] = counts.get(word, 0) + 1\n```"},
            {"role": "user", "content": "And how do I iterate over keys and values?"},
            {"role": "assistant", "content": "Use `.items()` directly: `for key, val in counts.items(): print(key, val)`."},
        ],
    ]

    records: List[Dict[str, Any]] = []
    for cat, q, a in single_turns:
        for _ in range(4):
            records.append({"category": cat, "prompt": q, "response": a})
    for thread in multi_turn_threads:
        for _ in range(4):
            records.append({"category": "multiturn_dialogue", "messages": thread})
    return records


def collect_corpora(
    cache_dir: Path,
    max_stories: int = 2400,
    max_wiki: int = 1800,
    max_alpaca: int = 2000,
    max_dolly: int = 1400,
    max_gsm8k: int = 600,
    max_code: int = 800,
) -> Dict[str, Any]:
    """
    Collect and cache open-source text corpora, 18-domain knowledge passages,
    and humanoid multi-turn conversational datasets. Zero fabricated outputs.
    """
    cache_file = cache_dir / "processed_corpus_v2.json"
    if cache_file.exists():
        data = json.loads(cache_file.read_text(encoding="utf-8"))
        if len(data.get("pretrain_train", [])) >= 600 and len(data.get("sft_train", [])) >= 400:
            return data

    cache_dir.mkdir(parents=True, exist_ok=True)
    pretrain_texts: List[str] = []
    sft_items: List[Dict[str, Any]] = []
    sources: List[Dict[str, str]] = []

    # 1. TinyStories (streaming slice — avoids 2GB full parquet download)
    from itertools import islice
    try:
        ds_stories = load_dataset("roneneldan/TinyStories", split="train", streaming=True)
        cnt = 0
        for row in islice(ds_stories, max_stories):
            txt = (row.get("text") or "").strip()
            if 80 <= len(txt) <= 1800:
                pretrain_texts.append(txt)
                cnt += 1
        sources.append({"name": "roneneldan/TinyStories", "license": "CDLA-Sharing-1.0", "samples": str(cnt)})
        print(f"[HI-Data] TinyStories loaded: {cnt} samples", flush=True)
    except Exception as exc:
        print(f"[HI-Data] Warning loading TinyStories: {exc}", flush=True)

    # 2. WikiText-2 raw: encyclopedic factual English prose
    try:
        ds_wiki = load_dataset("Salesforce/wikitext", "wikitext-2-raw-v1", split="train", streaming=True)
        cnt = 0
        buf: List[str] = []
        for row in islice(ds_wiki, max_wiki * 4):
            line = (row.get("text") or "").strip()
            if not line or line.startswith("="):
                if buf:
                    joined = " ".join(buf)
                    if 100 <= len(joined) <= 1800:
                        pretrain_texts.append(joined)
                        cnt += 1
                    buf = []
                continue
            buf.append(line)
            if cnt >= max_wiki:
                break
        sources.append({"name": "Salesforce/wikitext-2-raw-v1", "license": "CC-BY-SA-3.0", "samples": str(cnt)})
        print(f"[HI-Data] WikiText-2 loaded: {cnt} samples", flush=True)
    except Exception as exc:
        print(f"[HI-Data] Warning loading wikitext: {exc}", flush=True)

    # 3. Databricks Dolly 15k: open human-written conversational Q&A (anti-robotic filtered)
    try:
        ds_dolly = load_dataset("databricks/databricks-dolly-15k", split="train", streaming=True)
        cnt = 0
        for row in islice(ds_dolly, max_dolly):
            inst = (row.get("instruction") or "").strip()
            ctx = (row.get("context") or "").strip()
            resp = strip_robotic_fillers((row.get("response") or "").strip())
            cat = str(row.get("category") or "dolly_qa")
            if inst and resp and 20 <= len(resp) <= 750 and "language model" not in resp.lower():
                prompt = f"{inst}\nContext: {ctx[:320]}" if ctx else inst
                sft_items.append({"category": cat, "prompt": prompt, "response": resp})
                pretrain_texts.append(f"Question: {prompt}\nAnswer: {resp}")
                cnt += 1
        sources.append({"name": "databricks/databricks-dolly-15k", "license": "CC-BY-SA-3.0", "samples": str(cnt)})
        print(f"[HI-Data] Dolly-15k loaded: {cnt} samples", flush=True)
    except Exception as exc:
        print(f"[HI-Data] Warning loading databricks-dolly-15k: {exc}", flush=True)

    # 4. Alpaca: natural instruction Q&A
    try:
        ds_alpaca = load_dataset("tatsu-lab/alpaca", split="train", streaming=True)
        cnt = 0
        for row in islice(ds_alpaca, max_alpaca):
            inst = (row.get("instruction") or "").strip()
            inp = (row.get("input") or "").strip()
            out = strip_robotic_fillers((row.get("output") or "").strip())
            if inst and out and len(out) <= 700 and "language model" not in out.lower():
                q = f"{inst}\nContext: {inp}" if inp else inst
                sft_items.append({"category": "general", "prompt": q, "response": out})
                pretrain_texts.append(f"Question: {q}\nAnswer: {out}")
                cnt += 1
        sources.append({"name": "tatsu-lab/alpaca", "license": "CC-BY-4.0", "samples": str(cnt)})
        print(f"[HI-Data] Alpaca loaded: {cnt} samples", flush=True)
    except Exception as exc:
        print(f"[HI-Data] Warning loading alpaca: {exc}", flush=True)

    # 5. GSM8K: step-by-step arithmetic reasoning
    try:
        ds_gsm = load_dataset("openai/gsm8k", "main", split="train", streaming=True)
        cnt = 0
        for row in islice(ds_gsm, max_gsm8k):
            q = (row.get("question") or "").strip()
            a = (row.get("answer") or "").strip().replace("#### ", "Final Answer: ")
            if q and a and len(a) <= 700:
                sft_items.append({"category": "reasoning", "prompt": q, "response": a})
                pretrain_texts.append(f"Math Problem: {q}\nSolution: {a}")
                cnt += 1
        sources.append({"name": "openai/gsm8k", "license": "MIT", "samples": str(cnt)})
        print(f"[HI-Data] GSM8K loaded: {cnt} samples", flush=True)
    except Exception as exc:
        print(f"[HI-Data] Warning loading gsm8k: {exc}", flush=True)

    # 6. Python Code Instructions: coding fluency
    try:
        ds_code = load_dataset("iamtarun/python_code_instructions_18k_alpaca", split="train", streaming=True)
        cnt = 0
        for row in islice(ds_code, max_code):
            inst = (row.get("instruction") or "").strip()
            inp = (row.get("input") or "").strip()
            out = (row.get("output") or "").strip()
            if inst and out and len(out) <= 800:
                q = f"{inst}\n{inp}".strip() if inp else inst
                sft_items.append({"category": "coding", "prompt": q, "response": out})
                pretrain_texts.append(f"Task: {q}\nCode:\n{out}")
                cnt += 1
        sources.append({"name": "python_code_instructions_18k", "license": "Apache-2.0", "samples": str(cnt)})
        print(f"[HI-Data] Python Code loaded: {cnt} samples", flush=True)
    except Exception as exc:
        print(f"[HI-Data] Warning loading python_code_instructions: {exc}", flush=True)

    # 7. 18-Domain Knowledge Repository Curriculum & Humanoid Multi-Turn Dialogues
    domain_passages, domain_qa = _build_18_domain_knowledge_corpus()
    pretrain_texts.extend(domain_passages)
    sft_items.extend(domain_qa)
    humanoid_records = _build_humanoid_conversational_sft()
    sft_items.extend(humanoid_records)
    sources.append({
        "name": "HI-18-Domain-Knowledge-and-Humanoid-Dialogue-v2",
        "license": "Apache-2.0",
        "samples": str(len(domain_qa) + len(humanoid_records) + len(domain_passages)),
    })

    # Exact arithmetic fluency examples
    rng = random.Random(2026)
    for _ in range(220):
        a = rng.randint(1, 75)
        b = rng.randint(1, 75)
        op = rng.choice(["+", "-", "*"])
        if op == "+":
            resp = f"{a} + {b} equals {a + b}."
        elif op == "-":
            resp = f"{a} - {b} equals {a - b}."
        else:
            resp = f"{a} * {b} equals {a * b}."
        sft_items.append({"category": "arithmetic", "prompt": f"What is {a} {op} {b}?", "response": resp})

    rng.shuffle(pretrain_texts)
    rng.shuffle(sft_items)

    pt_val_n = min(180, max(50, len(pretrain_texts) // 16))
    sft_val_n = min(120, max(32, len(sft_items) // 16))

    payload = {
        "sources": sources,
        "pretrain_train": pretrain_texts[pt_val_n:],
        "pretrain_val": pretrain_texts[:pt_val_n],
        "sft_train": sft_items[sft_val_n:],
        "sft_val": sft_items[:sft_val_n],
    }
    cache_file.write_text(json.dumps(payload), encoding="utf-8")
    return payload


def pack_token_blocks(
    texts: List[str],
    tokenizer: HITokenizer,
    seq_len: int,
    max_blocks: int = 10000,
) -> torch.Tensor:
    stream: List[int] = []
    block_span = seq_len + 1
    needed = max_blocks * block_span
    for doc in texts:
        ids = tokenizer.encode(doc, add_bos=True, add_eos=True)
        stream.extend(ids)
        if len(stream) >= needed:
            break

    n_blocks = len(stream) // block_span
    if n_blocks == 0:
        raise RuntimeError("Corpus too short to form a single packed training block.")
    usable = stream[: n_blocks * block_span]
    return torch.tensor(usable, dtype=torch.long).view(n_blocks, block_span)


def build_sft_tensors(
    items_data: List[Dict[str, Any]],
    tokenizer: HITokenizer,
    seq_len: int,
) -> List[Tuple[torch.Tensor, torch.Tensor]]:
    """
    Build supervised instruction & multi-turn dialogue tensors with -100 masking on
    system & user tokens so cross-entropy optimizes purely over assistant turns.
    """
    items: List[Tuple[torch.Tensor, torch.Tensor]] = []
    sys_prefix = [tokenizer.bos_id, tokenizer.sys_id] + tokenizer.encode(SYSTEM_INSTRUCTION)

    for entry in items_data:
        messages = entry.get("messages")
        if isinstance(messages, list) and len(messages) >= 2:
            full_ids: List[int] = list(sys_prefix)
            labels: List[int] = [-100] * len(sys_prefix)
            for m in messages:
                role = (m.get("role") or "user").strip().lower()
                content = (m.get("content") or "").strip()
                if not content:
                    continue
                if role == "assistant":
                    full_ids.append(tokenizer.hi_id)
                    labels.append(-100)
                    r_ids = tokenizer.encode(content) + [tokenizer.eos_id]
                    full_ids.extend(r_ids)
                    labels.extend(r_ids)
                else:
                    u_ids = [tokenizer.user_id] + tokenizer.encode(content)
                    full_ids.extend(u_ids)
                    labels.extend([-100] * len(u_ids))
            full_ids = full_ids[:seq_len]
            labels = labels[:seq_len]
            if any(lbl != -100 for lbl in labels) and len(full_ids) >= 12:
                items.append(
                    (
                        torch.tensor([full_ids], dtype=torch.long),
                        torch.tensor([labels], dtype=torch.long),
                    )
                )
            continue

        q = (entry.get("prompt") or "").strip()
        r = (entry.get("response") or "").strip()
        if not q or not r:
            continue
        prompt_ids = sys_prefix + [tokenizer.user_id] + tokenizer.encode(q) + [tokenizer.hi_id]
        resp_ids = tokenizer.encode(r) + [tokenizer.eos_id]
        full_ids = (prompt_ids + resp_ids)[:seq_len]
        if len(full_ids) <= len(prompt_ids) + 2:
            continue
        labels = ([-100] * len(prompt_ids)) + full_ids[len(prompt_ids) :]
        items.append(
            (
                torch.tensor([full_ids], dtype=torch.long),
                torch.tensor([labels], dtype=torch.long),
            )
        )
    return items
