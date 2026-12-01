#!/usr/bin/env python3
"""
HI NEURAL LAB — Stage 3 Natural Language, 15-Science & Humanoid Intelligence Training Pipeline
Resumes from preserved Stage 2 checkpoint (models/hi-llm/stage2-base), eliminates noisy data
poisoning (TinyStories / <<calc>> / def_ snippets), prepares clean SciQ + OpenBookQA + WikiText +
15-Science + Humanoid Multi-Turn/Style curricula, runs mini-batch Pretraining & Batched-Padded SFT
with strict validation-loss checkpointing and overfitting detection, and executes the complete
Categories A–H Evaluation Lab.

Zero fabricated metrics. Zero external LLMs.
"""

import argparse
import gc
import json
import math
import os
import random
import re
import shutil
import time
from datetime import datetime, timezone
from itertools import islice
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import torch
from datasets import load_dataset

from hi_benchmark import (
    CONCISE_SYSTEM_PROMPT,
    benchmark_generation_suite,
    evaluate_next_token_metrics,
    evaluate_sft_loss,
    get_rss_mb,
)
from hi_datasets import pack_token_blocks, strip_robotic_fillers
from hi_tokenizer import HITokenizer
from hi_transformer import HIForCausalLM

SYS_DIRECT = "HI Science AI. Answer clearly and accurately."
SYS_NORMAL = "HI Science AI. Explain clearly and concisely."
SYS_DETAILED = "HI Science AI. Explain definition, mechanism, example, and conclusion clearly."
SYS_HUMANOID = "HI Assistant. Respond calmly and empathetically."
SYS_CLARIFY = "HI Assistant. Ask one brief clarifying question."

MATH_MARKUP_RE = re.compile(r"<<[^>]+>>|####")


def write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    tmp.replace(path)


def build_optimizer(model: HIForCausalLM, lr: float, weight_decay: float = 0.06) -> torch.optim.AdamW:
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
    return torch.optim.AdamW(
        [
            {"params": decay_params, "weight_decay": weight_decay},
            {"params": no_decay_params, "weight_decay": 0.0},
        ],
        lr=lr,
        betas=(0.9, 0.95),
        eps=1e-8,
    )


def cosine_lr(step: int, total_steps: int, max_lr: float, min_lr: float, warmup_steps: int) -> float:
    if step < warmup_steps:
        return max_lr * ((step + 1) / max(1, warmup_steps))
    if step >= total_steps:
        return min_lr
    progress = (step - warmup_steps) / max(1, total_steps - warmup_steps)
    coeff = 0.5 * (1.0 + math.cos(math.pi * progress))
    return min_lr + coeff * (max_lr - min_lr)


def _15_science_curriculum() -> Tuple[List[str], List[Dict[str, Any]]]:
    """
    Comprehensive 15-science curriculum + grammar + multi-style response examples +
    humanoid conversational / multi-turn threads across Physics, Chemistry, Biology,
    Mathematics, Astronomy, Quantum physics, Genetics, Neuroscience, Microbiology,
    Environmental science, Earth science, Biotechnology, Thermodynamics, Electronics,
    and Materials science.
    """
    passages: List[str] = [
        "Physics studies matter, motion, energy, and fundamental forces across spacetime. Newton's laws govern macroscopic dynamics: inertia preserves constant velocity unless a net force acts, net force equals mass times acceleration (F = ma), and paired action-reaction forces conserve momentum.",
        "Rayleigh scattering explains why the daytime sky looks blue: nitrogen and oxygen molecules scatter short blue wavelengths of sunlight roughly ten times more efficiently than longer red wavelengths, filling Earth's atmosphere with scattered blue light.",
        "Electricity involves stationary and moving electric charges. Electrons drifting through a conductor create electric current (amperes) driven by voltage (volts) across resistance (ohms) following Ohm's law V = IR.",
        "Photography captures visible light focused through an optical lens onto a photosensitive digital CMOS sensor or film. Balancing aperture, shutter speed, and ISO sensitivity controls exposure and image sharpness.",
        "Thermodynamics governs heat, work, and entropy. The First Law conserves total internal energy; the Second Law states that entropy in isolated macroscopic systems never decreases, constraining heat-engine efficiency.",
        "Electronics relies on semiconductors, resistors, capacitors, and Faraday's electromagnetic induction law, where changing magnetic flux induces electromotive voltage in conductors to power generators and transformers.",
        "Quantum physics describes discrete energy states, wave-particle duality, and quantum entanglement, where particles share a single non-separable wavefunction so measuring one instantly determines its partner's correlated state.",
        "Quantum computing uses qubits in linear superposition (alpha|0> + beta|1>) and multi-qubit entanglement to evaluate complex interference algorithms faster than classical bits for specialized problems.",
        "Chemistry investigates atomic structure, periodic trends, and chemical bonding. Ionic bonds transfer valence electrons between metals and nonmetals, covalent bonds share electron pairs, and metallic bonds form delocalized electron clouds.",
        "Materials science relates atomic crystal lattices, grain boundaries, polymers, ceramics, and alloys to mechanical strength, conductivity, and superconductivity.",
        "Biology explores cellular structure and energy metabolism. Photosynthesis inside plant chloroplasts converts sunlight, water, and carbon dioxide into glucose and oxygen, while cellular respiration in mitochondria breaks glucose with oxygen to synthesize ATP.",
        "Evolution by natural selection changes heritable allele frequencies in populations across generations as random mutations and traits suited to environmental pressures improve survival and reproduction.",
        "Genetics and DNA replication copy hereditary chromosomes before cell division: helicase unwinds double-helix base pairs and DNA polymerase synthesizes complementary A-T and G-C strands.",
        "Neuroscience maps neurons firing electrochemical action potentials across synaptic junctions via neurotransmitters to support perception, learning, memory, and cognition.",
        "Microbiology studies microscopic bacteria, archaea, fungi, and viruses, explaining microbial ecosystems, nutrient cycling, immune defense, and infectious disease mechanisms.",
        "Biotechnology applies biological systems, enzymes, and CRISPR-Cas9 gene editing for medical therapeutics, recombinant insulin, vaccines, and resilient crops.",
        "Astronomy and astrophysics examine stars, galaxies, and orbital geometry. The Moon changes appearance over a 29.5-day cycle because sunlight illuminates half of the orbiting Moon while Earth's viewing angle shifts from New Moon to Full Moon. Massive stars form black holes when core nuclear fusion ends and gravity collapses matter inside an event horizon.",
        "Earth science investigates lithospheric plate tectonics, mantle convection, minerals, ocean currents, and atmospheric circulation.",
        "Environmental science studies ecological food webs, biogeochemical carbon and water cycles, biodiversity conservation, and renewable energy transitions.",
        "Mathematics models structure and quantitative relationships through calculus (derivatives measuring instantaneous change and integrals measuring accumulated area), linear algebra matrices, probability, and proof-based reasoning.",
        "Artificial intelligence builds algorithms and neural networks capable of pattern recognition, decision making, and language modeling from structured and unstructured data.",
    ]

    qa_pairs: List[Dict[str, Any]] = []

    # NORMAL / DIRECT core knowledge & science Q&A (varied phrasings)
    core_qa: List[Tuple[str, str, str]] = [
        (SYS_DIRECT, "What is photography?", "Photography is the process of capturing light through an optical lens onto a digital image sensor or photosensitive film to record a visual scene."),
        (SYS_NORMAL, "Explain photography.", "Photography is the art and science of forming images using light. A camera lens focuses incoming light onto a sensor or film while aperture, shutter speed, and ISO control brightness and sharpness. For example, a fast shutter speed freezes motion in sports photography."),
        (SYS_DIRECT, "Why is the sky blue?", "Earth's atmosphere scatters shorter blue wavelengths of sunlight much more strongly than longer red wavelengths, a physical effect known as Rayleigh scattering."),
        (SYS_NORMAL, "Why does the sky appear blue?", "Sunlight contains all visible colors, and gas molecules in the atmosphere scatter shorter blue waves in every direction roughly ten times more than red waves. As a result, looking anywhere away from the Sun shows scattered blue light overhead."),
        (SYS_DIRECT, "What is photosynthesis?", "Photosynthesis is the biological process by which green plants, algae, and cyanobacteria use sunlight captured by chlorophyll to convert water and carbon dioxide into glucose sugar and oxygen."),
        (SYS_NORMAL, "Explain photosynthesis.", "Photosynthesis turns solar energy into chemical energy inside plant chloroplasts. Chlorophyll absorbs sunlight to split water molecules, release oxygen, and power carbon fixation into glucose. For instance, green leaves absorb carbon dioxide through stomata to grow plant tissue."),
        (SYS_DETAILED, "Explain photosynthesis in detail.", "DEFINITION: Photosynthesis converts light energy into chemical energy inside chloroplasts.\nMECHANISM: Light reactions in thylakoid membranes split water to produce ATP, NADPH, and oxygen, then the Calvin cycle fixes carbon dioxide into glucose.\nEXPLANATION: Chlorophyll captures red and blue photons to drive electron transport.\nEXAMPLE: Crops such as wheat convert sunlight and carbon dioxide into starch reserves.\nCONCLUSION: Photosynthesis sustains plant biomass and Earth's oxygen atmosphere."),
        (SYS_DIRECT, "What is quantum computing?", "Quantum computing performs computation using quantum bits (qubits) that exploit superposition and entanglement to manipulate probability amplitudes across correlated states."),
        (SYS_NORMAL, "Explain quantum computing.", "Quantum computing encodes data in qubits instead of binary bits of 0 or 1. Through superposition and entanglement, quantum logic gates interfere probability paths so correct solutions amplify while wrong paths cancel. Applications include molecular simulation and cryptography."),
        (SYS_DIRECT, "Explain Newton's laws.", "Newton's first law states objects keep constant velocity unless a net force acts (inertia); the second states net force equals mass times acceleration (F = ma); the third states every action has an equal and opposite reaction."),
        (SYS_NORMAL, "What are Newton's three laws of motion?", "Newton's laws link forces to motion: inertia resists velocity changes, acceleration scales inversely with mass under a net force (F = ma), and forces always arise in equal, opposite pairs. Pushing backward on water to move a boat forward illustrates the third law."),
        (SYS_DIRECT, "How does DNA replicate?", "During semiconservative DNA replication, helicase unwinds the double helix and DNA polymerase synthesizes complementary new strands following A-T and C-G base pairing."),
        (SYS_NORMAL, "Explain DNA replication.", "Cells duplicate DNA before dividing so each daughter cell receives one original strand and one newly built strand. Helicase unzips hydrogen bonds at the replication fork, primase adds short RNA starters, and DNA polymerase matches free nucleotides along each template strand."),
        (SYS_DIRECT, "What is artificial intelligence?", "Artificial intelligence is the branch of computer science that designs algorithms and neural networks capable of learning patterns, reasoning, and solving complex tasks from data."),
        (SYS_NORMAL, "Explain artificial intelligence.", "Artificial intelligence systems learn statistical and structural patterns from training data rather than following only fixed rules. Neural networks adjust millions of numerical weights through gradient optimization to classify images, translate text, or generate responses."),
        (SYS_DIRECT, "Why does the Moon change appearance?", "The Moon's appearance shifts over a 29.5-day orbit because sunlight illuminates one half of the Moon while our viewing angle from Earth changes from New Moon to Full Moon."),
        (SYS_NORMAL, "Explain Moon phases.", "Moon phases happen due to Sun-Earth-Moon orbital geometry rather than Earth's shadow. As the Moon orbits Earth each month, we see a growing sunlit crescent, half-lit quarter, and full disk before waning back toward New Moon."),
        (SYS_DIRECT, "Explain electricity.", "Electricity is the flow or buildup of electric charge, usually electrons moving through a conductor driven by voltage across circuit resistance according to Ohm's law (V = IR)."),
        (SYS_NORMAL, "What is electricity?", "Electricity results from electric charges carried by electrons and protons. When a battery or generator establishes voltage across a closed conducting path, electric current flows to deliver power to lights, motors, and electronics."),
        (SYS_DIRECT, "What is evolution?", "Evolution is the gradual change in heritable traits of biological populations over successive generations through natural selection, genetic mutation, and drift."),
        (SYS_NORMAL, "Explain how evolution works.", "Biological evolution begins with genetic variation introduced by DNA mutations and recombination. Individuals whose inherited traits aid survival and reproduction pass those alleles on more frequently, gradually adapting species to changing habitats."),
        (SYS_DIRECT, "Explain quantum entanglement.", "Quantum entanglement links two or more particles into a single shared quantum state so measuring one particle's property instantaneously reveals the correlated outcome for its partner."),
        (SYS_DIRECT, "How do black holes form?", "Black holes form when massive stars exhaust nuclear fuel and collapse inward under gravity during a core-collapse supernova, compressing mass inside an event horizon."),
        (SYS_DIRECT, "Explain chemical bonding.", "Chemical bonding holds atoms together to reach lower energy: ionic bonds transfer electrons between opposite ions, covalent bonds share electron pairs, and metallic bonds share delocalized electrons."),
        (SYS_DIRECT, "What is cellular respiration?", "Cellular respiration is the metabolic pathway in cells and mitochondria that breaks down glucose with oxygen to produce ATP energy, carbon dioxide, and water."),
        (SYS_DIRECT, "Explain electromagnetic induction.", "Electromagnetic induction produces voltage across a conductor whenever the magnetic flux passing through a circuit changes over time, governed by Faraday's law."),
        # Additional 15-science coverage
        (SYS_DIRECT, "How do neurons communicate in neuroscience?", "Neurons transmit electrical action potentials down axons and release chemical neurotransmitters across synapses to excite or inhibit neighboring neurons."),
        (SYS_DIRECT, "What is the role of CRISPR in biotechnology?", "CRISPR-Cas9 is a molecular gene-editing tool that uses a guide RNA sequence to target and cut specific DNA regions for biomedical and agricultural engineering."),
        (SYS_DIRECT, "What does thermodynamics teach about entropy?", "Thermodynamics defines entropy as energy dispersal; the Second Law states isolated systems naturally evolve toward higher entropy over time."),
        (SYS_DIRECT, "What is studied in microbiology?", "Microbiology examines single-celled bacteria, archaea, fungi, and viruses to understand fermentation, ecosystems, immunity, and disease."),
        (SYS_DIRECT, "How do Earth science and environmental science differ?", "Earth science focuses on geology, oceans, and atmosphere, whereas environmental science studies interactions between living ecosystems and human impacts on air, water, and climate."),
        (SYS_DIRECT, "Why are materials science and alloys important?", "Materials science tailors atomic crystal structures—such as carbon alloying in iron to make steel—to achieve high tensile strength, heat tolerance, or electrical conductivity."),
        (SYS_DIRECT, "What does the fundamental theorem of calculus connect?", "The fundamental theorem of calculus connects differentiation and integration as inverse operations linking instantaneous rate of change to total accumulated area."),
        # Grammar & instruction styles
        (SYS_DIRECT, "Correct the grammar: She don't likes rainy days.", "The grammatically correct sentence is: \"She doesn't like rainy days.\""),
        (SYS_DIRECT, "Correct the grammar: Me and him goes to school yesterday.", "The grammatically correct sentence is: \"He and I went to school yesterday.\""),
        (SYS_DETAILED, "Explain osmosis.", "DEFINITION: Osmosis is net diffusion of water molecules across a semipermeable membrane toward higher solute concentration.\nMECHANISM: Water crosses aquaporin channels down its chemical potential gradient while large solutes stay blocked.\nEXPLANATION: Solvent movement equalizes osmotic pressure on both sides of the membrane.\nEXAMPLE: Plant root hairs absorb soil water into hypertonic vacuole sap.\nCONCLUSION: Osmosis regulates cell turgor and fluid balance across living organisms."),
        # Humanoid responsiveness, clarification & uncertainty
        (SYS_DIRECT, "Hello! How are you?", "Hello! Doing well and ready to help. What topic or question would you like to explore today?"),
        (SYS_DIRECT, "Hi there!", "Hi! How can I help you today?"),
        (SYS_DIRECT, "Good morning!", "Good morning! What are we working on today?"),
        (SYS_CLARIFY, "Can you fix my script?", "Sure—please share the script and the exact error message you are seeing so I can help debug it."),
        (SYS_CLARIFY, "It keeps failing.", "Could you share which command failed and the error text so we can pinpoint the cause?"),
        (SYS_DIRECT, "What will the exact stock price of Acme Corp be next Friday?", "I cannot predict or verify exact future stock prices because market movements are uncertain and real-time private data is unavailable."),
        (SYS_HUMANOID, "I've been debugging this issue for hours and feel exhausted.", "Long debugging sessions take a toll. Take a short breath, share the failing snippet or error log, and we can narrow it down step by step."),
        (SYS_DIRECT, "What is 14 + 27?", "14 + 27 equals 41."),
        (SYS_DIRECT, "What is 36 divided by 4?", "36 divided by 4 equals 9."),
    ]

    for sys_p, q, a in core_qa:
        for _ in range(4):
            qa_pairs.append({"category": "core_science_lang", "system": sys_p, "prompt": q, "response": a})

    # Clean multi-turn context retention conversations
    multi_turns = [
        [
            {"role": "user", "content": "What is the James Webb Space Telescope?"},
            {"role": "assistant", "content": "JWST is a space infrared observatory orbiting near the Sun-Earth L2 point to study early galaxies and exoplanets."},
            {"role": "user", "content": "Why does its mirror use gold?"},
            {"role": "assistant", "content": "A thin gold coating reflects infrared light wavelengths much more efficiently than standard aluminum."},
        ],
        [
            {"role": "user", "content": "What is photosynthesis?"},
            {"role": "assistant", "content": "Photosynthesis turns sunlight, carbon dioxide, and water into glucose and oxygen in plants."},
            {"role": "user", "content": "Which gas does it release?"},
            {"role": "assistant", "content": "Photosynthesis releases oxygen gas (O2) produced when light reactions split water molecules."},
        ],
        [
            {"role": "user", "content": "Explain binary search briefly."},
            {"role": "assistant", "content": "Binary search checks the middle item of a sorted list and eliminates half of the search space each step."},
            {"role": "user", "content": "Does it work on unsorted lists?"},
            {"role": "assistant", "content": "No, binary search requires sorted order so comparing the middle value rules out one half safely."},
        ],
    ]
    for thread in multi_turns:
        for _ in range(4):
            qa_pairs.append({"category": "multiturn_retention", "system": SYS_DIRECT, "messages": thread})

    return passages, qa_pairs


def build_stage3_corpus(cache_dir: Path) -> Dict[str, Any]:
    cache_file = cache_dir / "science_language_corpus_v3.json"
    if cache_file.exists():
        data = json.loads(cache_file.read_text(encoding="utf-8"))
        if len(data.get("pretrain_train", [])) >= 1200 and len(data.get("sft_train", [])) >= 1200:
            print(f"[HI-Stage3] Loaded cached clean corpus: {cache_file}", flush=True)
            return data

    cache_dir.mkdir(parents=True, exist_ok=True)
    pretrain_texts: List[str] = []
    pretrain_val_texts: List[str] = []
    sft_train: List[Dict[str, Any]] = []
    sft_val: List[Dict[str, Any]] = []
    sources: List[Dict[str, str]] = []

    # 1. SciQ textbook science knowledge & Q&A (Train + Official Validation split!)
    try:
        ds_sciq_tr = load_dataset("allenai/sciq", split="train", streaming=True)
        cnt = 0
        for row in islice(ds_sciq_tr, 6000):
            q = (row.get("question") or "").strip()
            ans = (row.get("correct_answer") or "").strip()
            sup = (row.get("support") or "").strip()
            if sup and 60 <= len(sup) <= 1200:
                pretrain_texts.append(sup)
            if q and ans:
                if sup and len(sup) <= 420:
                    resp = f"The answer is {ans}. {sup}"
                else:
                    resp = f"The answer is {ans}."
                if len(resp) <= 520:
                    sft_train.append({"category": "sciq", "system": SYS_DIRECT, "prompt": q, "response": resp})
                    cnt += 1
        ds_sciq_va = load_dataset("allenai/sciq", split="validation", streaming=True)
        val_cnt = 0
        for row in islice(ds_sciq_va, 160):
            q = (row.get("question") or "").strip()
            ans = (row.get("correct_answer") or "").strip()
            sup = (row.get("support") or "").strip()
            if sup and 60 <= len(sup) <= 1200:
                pretrain_val_texts.append(sup)
            if q and ans:
                resp = f"The answer is {ans}. {sup[:280]}" if sup else f"The answer is {ans}."
                sft_val.append({"category": "sciq_val", "system": SYS_DIRECT, "prompt": q, "response": resp})
                val_cnt += 1
        sources.append({"name": "allenai/sciq (train+val)", "license": "CC-BY-NC-3.0", "samples": f"{cnt} train / {val_cnt} val"})
        print(f"[HI-Stage3] SciQ loaded: {cnt} train, {val_cnt} val", flush=True)
    except Exception as exc:
        print(f"[HI-Stage3] Warning SciQ: {exc}", flush=True)

    # 2. OpenBookQA elementary science reasoning
    try:
        ds_obqa = load_dataset("allenai/openbookqa", "main", split="train", streaming=True)
        cnt = 0
        for row in islice(ds_obqa, 3000):
            stem = (row.get("question_stem") or "").strip()
            key = (row.get("answerKey") or "").strip()
            choices = row.get("choices") or {}
            labels = choices.get("label") or []
            texts = choices.get("text") or []
            ans_text = ""
            for lbl, txt in zip(labels, texts):
                if lbl == key:
                    ans_text = str(txt).strip()
                    break
            if stem and ans_text:
                q_clean = stem.rstrip(".?") + "?"
                r_clean = f"{stem.rstrip('.?!')} — the correct scientific answer is {ans_text}."
                pretrain_texts.append(f"{q_clean} {r_clean}")
                sft_train.append({"category": "openbookqa", "system": SYS_DIRECT, "prompt": q_clean, "response": r_clean})
                cnt += 1
        sources.append({"name": "allenai/openbookqa", "license": "Apache-2.0", "samples": str(cnt)})
        print(f"[HI-Stage3] OpenBookQA loaded: {cnt} samples", flush=True)
    except Exception as exc:
        print(f"[HI-Stage3] Warning OpenBookQA: {exc}", flush=True)

    # 3. WikiText-2 encyclopedic English prose (clean sentences, zero code/story poison)
    try:
        ds_wiki = load_dataset("Salesforce/wikitext", "wikitext-2-raw-v1", split="train", streaming=True)
        cnt = 0
        buf: List[str] = []
        for row in islice(ds_wiki, 9000):
            line = (row.get("text") or "").strip()
            if not line or line.startswith("="):
                if buf:
                    joined = " ".join(buf)
                    if 120 <= len(joined) <= 1600:
                        pretrain_texts.append(joined)
                        cnt += 1
                    buf = []
                continue
            buf.append(line)
            if cnt >= 1800:
                break
        ds_wiki_val = load_dataset("Salesforce/wikitext", "wikitext-2-raw-v1", split="validation", streaming=True)
        v_cnt = 0
        v_buf: List[str] = []
        for row in islice(ds_wiki_val, 800):
            line = (row.get("text") or "").strip()
            if not line or line.startswith("="):
                if v_buf:
                    joined = " ".join(v_buf)
                    if 120 <= len(joined) <= 1600:
                        pretrain_val_texts.append(joined)
                        v_cnt += 1
                    v_buf = []
                continue
            v_buf.append(line)
            if v_cnt >= 60:
                break
        sources.append({"name": "Salesforce/wikitext-2-raw-v1 (clean prose)", "license": "CC-BY-SA-3.0", "samples": f"{cnt} train / {v_cnt} val"})
        print(f"[HI-Stage3] WikiText-2 loaded: {cnt} train, {v_cnt} val", flush=True)
    except Exception as exc:
        print(f"[HI-Stage3] Warning WikiText: {exc}", flush=True)

    # 4. Clean Dolly Q&A filtered specifically for explanation/open_qa/summarization (no code/markup)
    try:
        ds_dolly = load_dataset("databricks/databricks-dolly-15k", split="train", streaming=True)
        cnt = 0
        for row in islice(ds_dolly, 3500):
            cat = str(row.get("category") or "")
            if cat not in ("open_qa", "general_qa", "closed_qa", "summarization", "classification"):
                continue
            inst = (row.get("instruction") or "").strip()
            ctx = (row.get("context") or "").strip()
            resp = strip_robotic_fillers((row.get("response") or "").strip())
            if not inst or not resp or len(resp) < 24 or len(resp) > 420:
                continue
            if "language model" in resp.lower() or "def " in resp or "<<" in resp:
                continue
            prompt = f"{inst}\n{ctx[:160]}" if ctx else inst
            sft_train.append({"category": f"dolly_{cat}", "system": SYS_DIRECT, "prompt": prompt, "response": resp})
            cnt += 1
            if cnt >= 1400:
                break
        sources.append({"name": "databricks/databricks-dolly-15k (filtered QA)", "license": "CC-BY-SA-3.0", "samples": str(cnt)})
        print(f"[HI-Stage3] Filtered Dolly loaded: {cnt} samples", flush=True)
    except Exception as exc:
        print(f"[HI-Stage3] Warning Dolly: {exc}", flush=True)

    # 5. 15-Science Curriculum, Grammar, Multi-Style & Multi-Turn Humanness
    sci_passages, sci_qa = _15_science_curriculum()
    pretrain_texts.extend(sci_passages * 3)
    sft_train.extend(sci_qa)

    # Clean arithmetic reasoning without <<calc>> noise
    rng = random.Random(3030)
    for _ in range(180):
        a = rng.randint(2, 60)
        b = rng.randint(2, 60)
        op = rng.choice(["+", "-", "*"])
        ans = a + b if op == "+" else (a - b if op == "-" else a * b)
        sft_train.append({"category": "arithmetic_clean", "system": SYS_DIRECT, "prompt": f"What is {a} {op} {b}?", "response": f"{a} {op} {b} equals {ans}."})

    sources.append({
        "name": "HI-15-Science-Grammar-Humanoid-Curriculum-v3",
        "license": "Apache-2.0",
        "samples": str(len(sci_passages) + len(sci_qa) + 180),
    })

    rng.shuffle(pretrain_texts)
    rng.shuffle(pretrain_val_texts)
    rng.shuffle(sft_train)
    rng.shuffle(sft_val)

    payload = {
        "sources": sources,
        "pretrain_train": pretrain_texts,
        "pretrain_val": pretrain_val_texts[:200],
        "sft_train": sft_train,
        "sft_val": sft_val[:140],
    }
    cache_file.write_text(json.dumps(payload), encoding="utf-8")
    return payload


def build_compact_sft_samples(
    items_data: List[Dict[str, Any]],
    tokenizer: HITokenizer,
    seq_len: int,
) -> List[Tuple[List[int], List[int]]]:
    """
    Tokenize SFT samples using matching compact system header (< 18 tokens), preserving
    200+ tokens for actual question, context, and fluent assistant answer.
    """
    samples: List[Tuple[List[int], List[int]]] = []
    for entry in items_data:
        sys_txt = (entry.get("system") or SYS_DIRECT).strip()
        sys_prefix = [tokenizer.bos_id, tokenizer.sys_id] + tokenizer.encode(sys_txt)

        messages = entry.get("messages")
        if isinstance(messages, list) and len(messages) >= 2:
            full_ids = list(sys_prefix)
            labels = [-100] * len(sys_prefix)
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
            if sum(1 for lbl in labels if lbl != -100) >= 6:
                samples.append((full_ids, labels))
            continue

        q = (entry.get("prompt") or "").strip()
        r = (entry.get("response") or "").strip()
        if not q or not r:
            continue
        prompt_ids = sys_prefix + [tokenizer.user_id] + tokenizer.encode(q) + [tokenizer.hi_id]
        if len(prompt_ids) >= seq_len - 16:
            continue
        resp_ids = tokenizer.encode(r) + [tokenizer.eos_id]
        full_ids = (prompt_ids + resp_ids)[:seq_len]
        labels = ([-100] * len(prompt_ids)) + full_ids[len(prompt_ids) :]
        if sum(1 for lbl in labels if lbl != -100) >= 5:
            samples.append((full_ids, labels))
    return samples


def collate_padded_sft_batch(
    batch_items: List[Tuple[List[int], List[int]]],
    pad_id: int,
) -> Tuple[torch.Tensor, torch.Tensor]:
    max_len = max(len(x) for x, _ in batch_items)
    x_rows: List[List[int]] = []
    y_rows: List[List[int]] = []
    for x, y in batch_items:
        pad_n = max_len - len(x)
        x_rows.append(x + [pad_id] * pad_n)
        y_rows.append(y + [-100] * pad_n)
    return torch.tensor(x_rows, dtype=torch.long), torch.tensor(y_rows, dtype=torch.long)


def eval_compact_sft(
    model: HIForCausalLM,
    val_samples: List[Tuple[List[int], List[int]]],
    pad_id: int,
    max_samples: int = 128,
) -> float:
    model.eval()
    subset = val_samples[:max_samples]
    losses: List[float] = []
    with torch.no_grad():
        for i in range(0, len(subset), 8):
            chunk = subset[i : i + 8]
            xb, yb = collate_padded_sft_batch(chunk, pad_id)
            out = model(xb, labels=yb)
            v = float(out["loss"].item())
            if math.isfinite(v):
                losses.append(v)
    return round(sum(losses) / max(1, len(losses)), 4)


def run_stage3_training(target_minutes: float = 9.5) -> None:
    torch.set_num_threads(1)
    torch.set_num_interop_threads(1)
    try:
        os.nice(10)
    except Exception:
        pass

    out_dir = Path("/app/applet/models/hi-llm")
    tok_path = out_dir / "hi_tokenizer.json"
    active_dir = out_dir / "active"
    base_dir = out_dir / "stage2-base"
    best_dir = out_dir / "checkpoints" / "stage3_best"
    progress_path = out_dir / "training_progress.json"
    report_path = out_dir / "training_report.json"
    sci_report_path = out_dir / "science_training_report.json"

    t_start = time.monotonic()

    # Step 0: Preserve previous Stage 2 working checkpoint before Stage 3 updates
    if not (base_dir / "hi_model.pt").exists():
        if not (active_dir / "hi_model.pt").exists():
            raise RuntimeError("Missing active/stage2-base HI Transformer checkpoint to resume from.")
        shutil.copytree(active_dir, base_dir)
        print(f"[HI-Stage3] Preserved Stage 2 checkpoint backup at {base_dir}", flush=True)

    tokenizer = HITokenizer.load(tok_path)
    model, base_meta = HIForCausalLM.load_checkpoint(base_dir)
    if model.config.vocab_size != tokenizer.vocab_size:
        raise RuntimeError(f"Vocab mismatch: model={model.config.vocab_size}, tokenizer={tokenizer.vocab_size}")
    if not model.verify_weights_finite():
        raise RuntimeError("Base checkpoint weights contain NaN/Inf.")

    model.config.model_name = "HI-Core-6M-Hydrogen-Science"
    arch = model.architecture_summary()
    print(
        f"[HI-Stage3] Loaded {arch['modelName']} | exact_params={arch['totalParameters']:,} | vocab={tokenizer.vocab_size}",
        flush=True,
    )

    write_json(progress_path, {"status": "training", "stage": "Stage3_Science_Preparing", "step": 0, "totalSteps": 100, "rssMB": get_rss_mb()})

    # Step 1: Collect clean Stage 3 Science + Language Corpus
    corpus = build_stage3_corpus(out_dir / "data_cache")
    ctx_len = model.config.max_seq_len
    train_blocks = pack_token_blocks(corpus["pretrain_train"], tokenizer, seq_len=ctx_len, max_blocks=6500)
    val_blocks = pack_token_blocks(corpus["pretrain_val"], tokenizer, seq_len=ctx_len, max_blocks=160)
    sft_train = build_compact_sft_samples(corpus["sft_train"], tokenizer, seq_len=ctx_len)
    sft_val = build_compact_sft_samples(corpus["sft_val"], tokenizer, seq_len=ctx_len)

    print(
        f"[HI-Stage3] Tensors ready -> pt_train={train_blocks.shape}, pt_val={val_blocks.shape}, "
        f"sft_train={len(sft_train)}, sft_val={len(sft_val)}",
        flush=True,
    )

    # Step 2: Baseline Measurement BEFORE Stage 3 optimization
    baseline_ntp = evaluate_next_token_metrics(model, tokenizer, val_blocks, max_eval_blocks=40)
    baseline_sft = eval_compact_sft(model, sft_val, tokenizer.pad_id, max_samples=120)
    print(
        f"[HI-Stage3] Baseline (Stage2 weights on Science/Clean Val) -> "
        f"val_loss={baseline_ntp['valCrossEntropy']}, ppl={baseline_ntp['perplexity']}, "
        f"top1={baseline_ntp['top1AccuracyPct']}%, sft_val_loss={baseline_sft}",
        flush=True,
    )

    rng = random.Random(202611)
    loss_curve: List[Dict[str, Any]] = []
    tokens_processed = 0
    examples_processed = 0

    pt_budget_sec = target_minutes * 60.0 * 0.30   # ~2.85 min continual science pretrain
    sft_budget_sec = target_minutes * 60.0 * 0.56  # ~5.30 min batched science & dialogue SFT (remaining ~1.35m for final eval)

    # Phase A: Mini-Batch Pretraining on Clean Science + Wikipedia Prose
    batch_pt = 8
    grad_accum_pt = 2
    max_pt_steps = 120
    opt_pt = build_optimizer(model, lr=3.6e-4, weight_decay=0.06)
    num_blocks = train_blocks.shape[0]
    best_pt_val = baseline_ntp["valCrossEntropy"]
    pt_steps_done = 0

    model.train()
    for step in range(max_pt_steps):
        if (time.monotonic() - t_start) >= pt_budget_sec and step >= 20:
            break
        lr_now = cosine_lr(step, max_pt_steps, 3.6e-4, 6e-5, 10)
        for pg in opt_pt.param_groups:
            pg["lr"] = lr_now

        opt_pt.zero_grad()
        accum_loss = 0.0
        for _ in range(grad_accum_pt):
            idxs = [rng.randrange(num_blocks) for _ in range(batch_pt)]
            xb = train_blocks[idxs][:, :ctx_len]
            out = model(xb, labels=xb)
            (out["loss"] / grad_accum_pt).backward()
            accum_loss += float(out["loss"].item())
            tokens_processed += int(xb.shape[0] * (xb.shape[1] - 1))
            examples_processed += int(xb.shape[0])

        grad_norm = float(torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0).item())
        opt_pt.step()
        pt_steps_done = step + 1
        step_loss = round(accum_loss / grad_accum_pt, 4)

        if step == 0 or pt_steps_done % 15 == 0:
            snap = evaluate_next_token_metrics(model, tokenizer, val_blocks, max_eval_blocks=24)
            elapsed = time.monotonic() - t_start
            if snap["valCrossEntropy"] < best_pt_val:
                best_pt_val = snap["valCrossEntropy"]
            entry = {
                "phase": "pretrain_science",
                "step": pt_steps_done,
                "trainLoss": step_loss,
                "valLoss": snap["valCrossEntropy"],
                "valPpl": snap["perplexity"],
                "lr": round(lr_now, 6),
                "gradNorm": round(grad_norm, 3),
                "tokensProcessed": tokens_processed,
                "rssMB": get_rss_mb(),
            }
            loss_curve.append(entry)
            write_json(progress_path, {
                "status": "training",
                "stage": "Stage3_Science_Pretrain",
                "step": pt_steps_done,
                "totalSteps": max_pt_steps + 220,
                "latestTrainLoss": step_loss,
                "latestValLoss": snap["valCrossEntropy"],
                "latestValPpl": snap["perplexity"],
                "tokensProcessed": tokens_processed,
                "examplesProcessed": examples_processed,
                "elapsedSeconds": round(elapsed, 1),
                "rssMB": entry["rssMB"],
            })
            print(
                f"[Stage3 Pretrain step={pt_steps_done}] train={step_loss:.4f} val={snap['valCrossEntropy']:.4f} "
                f"ppl={snap['perplexity']:.2f} elapsed={round(elapsed)}s RSS={entry['rssMB']}MB",
                flush=True,
            )

    post_pt_ntp = evaluate_next_token_metrics(model, tokenizer, val_blocks, max_eval_blocks=40)

    # Phase B: Batched Padded SFT (Grammar, Science, Styles, Humanoid Multi-Turn) + Replay
    del opt_pt
    gc.collect()

    t_sft_start = time.monotonic()
    batch_sft = 8
    grad_accum_sft = 2
    max_sft_steps = 260
    opt_sft = build_optimizer(model, lr=3.2e-4, weight_decay=0.04)

    best_sft_val = baseline_sft
    best_sft_step = 0
    saved_best_checkpoint = False
    overfit_warnings = 0
    consecutive_worse = 0
    sft_steps_done = 0
    n_sft = len(sft_train)

    for s_step in range(max_sft_steps):
        if (time.monotonic() - t_sft_start) >= sft_budget_sec and s_step >= 30:
            break
        lr_now = cosine_lr(s_step, max_sft_steps, 3.2e-4, 3.5e-5, 14)
        for pg in opt_sft.param_groups:
            pg["lr"] = lr_now

        opt_sft.zero_grad()
        accum_loss = 0.0
        for g_idx in range(grad_accum_sft):
            if g_idx == grad_accum_sft - 1 and num_blocks > 0 and (s_step % 3 == 0):
                # Replay 2 pretrain blocks occasionally to prevent catastrophic forgetting
                p_idxs = [rng.randrange(num_blocks) for _ in range(4)]
                xb_pt = train_blocks[p_idxs][:, :ctx_len]
                out_pt = model(xb_pt, labels=xb_pt)
                ((out_pt["loss"] * 0.4) / grad_accum_sft).backward()
                accum_loss += float(out_pt["loss"].item())
                tokens_processed += int(xb_pt.shape[0] * (xb_pt.shape[1] - 1))
                examples_processed += int(xb_pt.shape[0])
            else:
                picks = [sft_train[rng.randrange(n_sft)] for _ in range(batch_sft)]
                xb, yb = collate_padded_sft_batch(picks, tokenizer.pad_id)
                out = model(xb, labels=yb)
                (out["loss"] / grad_accum_sft).backward()
                accum_loss += float(out["loss"].item())
                tokens_processed += int(xb.shape[0] * xb.shape[1])
                examples_processed += int(xb.shape[0])

        grad_norm = float(torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0).item())
        opt_sft.step()
        sft_steps_done = s_step + 1
        step_loss = round(accum_loss / grad_accum_sft, 4)

        if s_step == 0 or sft_steps_done % 15 == 0:
            sft_val_now = eval_compact_sft(model, sft_val, tokenizer.pad_id, max_samples=120)
            elapsed = time.monotonic() - t_start

            # Validation-gated checkpointing + overfitting detector
            if sft_val_now < best_sft_val:
                best_sft_val = sft_val_now
                best_sft_step = sft_steps_done
                consecutive_worse = 0
                model.save_checkpoint(
                    best_dir,
                    metadata={
                        "stage": "Stage3_Hydrogen_Science_Language",
                        "step": sft_steps_done,
                        "sftValLoss": sft_val_now,
                    },
                )
                saved_best_checkpoint = True
            else:
                consecutive_worse += 1
                if (sft_val_now - step_loss) > 1.4 and consecutive_worse >= 3:
                    overfit_warnings += 1

            entry = {
                "phase": "sft_science_dialogue",
                "step": pt_steps_done + sft_steps_done,
                "trainLoss": step_loss,
                "valLoss": sft_val_now,
                "bestSftValLoss": best_sft_val,
                "lr": round(lr_now, 6),
                "gradNorm": round(grad_norm, 3),
                "tokensProcessed": tokens_processed,
                "rssMB": get_rss_mb(),
            }
            loss_curve.append(entry)
            write_json(progress_path, {
                "status": "training",
                "stage": "Stage3_Science_SFT",
                "step": pt_steps_done + sft_steps_done,
                "totalSteps": pt_steps_done + max_sft_steps,
                "latestTrainLoss": step_loss,
                "latestValLoss": sft_val_now,
                "latestSftValLoss": sft_val_now,
                "bestSftValLoss": best_sft_val,
                "tokensProcessed": tokens_processed,
                "examplesProcessed": examples_processed,
                "elapsedSeconds": round(elapsed, 1),
                "rssMB": entry["rssMB"],
            })
            print(
                f"[Stage3 SFT step={sft_steps_done}] train={step_loss:.4f} sft_val={sft_val_now:.4f} "
                f"(best={best_sft_val:.4f}) elapsed={round(elapsed)}s RSS={entry['rssMB']}MB",
                flush=True,
            )

            if consecutive_worse >= 6:
                print(f"[HI-Stage3] Early stopping triggered after {consecutive_worse} non-improving val checks.", flush=True)
                break

    del opt_sft
    gc.collect()

    # Promote Stage 3 Best Checkpoint to active ONLY if validation genuinely improved over baseline
    promoted = False
    if saved_best_checkpoint and best_sft_val < baseline_sft:
        best_model, _ = HIForCausalLM.load_checkpoint(best_dir)
        best_model.config.model_name = "HI-Core-6M-Hydrogen-Science"
        final_ntp = evaluate_next_token_metrics(best_model, tokenizer, val_blocks, max_eval_blocks=40)
        final_sft = eval_compact_sft(best_model, sft_val, tokenizer.pad_id, max_samples=120)
        stage_meta = {
            "stage": "Stage3_Hydrogen_Science_Language",
            "trainedAt": datetime.now(timezone.utc).isoformat(),
            "resumedFrom": str(base_dir),
            "bestSftStep": best_sft_step,
            "sftValLossBefore": baseline_sft,
            "sftValLossAfter": final_sft,
            "valCrossEntropyBefore": baseline_ntp["valCrossEntropy"],
            "valCrossEntropyAfter": final_ntp["valCrossEntropy"],
        }
        best_model.save_checkpoint(active_dir, metadata=stage_meta)
        promoted = True
        eval_model = best_model
        print(
            f"[HI-Stage3] Promoted best Stage3 checkpoint (step={best_sft_step}) -> active! "
            f"SFT loss {baseline_sft:.4f} -> {final_sft:.4f}",
            flush=True,
        )
    else:
        eval_model = model
        final_ntp = evaluate_next_token_metrics(eval_model, tokenizer, val_blocks, max_eval_blocks=40)
        final_sft = eval_compact_sft(eval_model, sft_val, tokenizer.pad_id, max_samples=120)
        print(
            f"[HI-Stage3] Validation did not beat baseline ({final_sft} vs {baseline_sft}); preserved active checkpoint.",
            flush=True,
        )

    # Reload strictly from disk (active/) for Evaluation Lab verification
    del eval_model
    gc.collect()
    reloaded, _ = HIForCausalLM.load_checkpoint(active_dir)
    gen_bench = benchmark_generation_suite(reloaded, tokenizer, max_new_tokens=84, system_prompt=CONCISE_SYSTEM_PROMPT)
    total_dur = round(time.monotonic() - t_start, 2)

    stage3_report = {
        "stage": "Stage3_Hydrogen_Science_Language",
        "architecture": reloaded.architecture_summary(),
        "checkpointPath": str(active_dir),
        "preservedStage2Backup": str(base_dir),
        "promotedToActive": promoted,
        "verifiedLoadable": True,
        "durationSeconds": total_dur,
        "pretrainStepsCompleted": pt_steps_done,
        "sftStepsCompleted": sft_steps_done,
        "bestSftStep": best_sft_step,
        "overfittingWarnings": overfit_warnings,
        "tokensProcessed": tokens_processed,
        "examplesProcessed": examples_processed,
        "avgTrainTokensPerSec": round(tokens_processed / max(0.1, total_dur), 1),
        "baselineMetrics": baseline_ntp,
        "postPretrainMetrics": post_pt_ntp,
        "finalMetrics": final_ntp,
        "sftValLossBefore": baseline_sft,
        "sftValLossAfter": final_sft,
        "generationBenchmark": gen_bench,
        "lossCurve": loss_curve,
    }

    write_json(sci_report_path, stage3_report)

    # Append Stage 3 cleanly to master training_report.json
    master_report: Dict[str, Any] = {}
    if report_path.exists():
        try:
            master_report = json.loads(report_path.read_text(encoding="utf-8"))
        except Exception:
            master_report = {}

    stages_list = [
        s for s in (master_report.get("stages") or [])
        if s.get("stage") != "Stage3_Hydrogen_Science_Language"
    ]
    stages_list.append(stage3_report)
    master_report["status"] = "completed"
    master_report["stages"] = stages_list
    master_report["scienceDatasets"] = corpus["sources"]
    master_report["activeModelDir"] = str(active_dir)
    master_report["completedAt"] = datetime.now(timezone.utc).isoformat()
    write_json(report_path, master_report)

    write_json(progress_path, {
        "status": "completed",
        "stage": "Stage3_Hydrogen_Science_Language",
        "phase": "completed",
        "step": pt_steps_done + sft_steps_done,
        "totalSteps": pt_steps_done + sft_steps_done,
        "latestValLoss": final_ntp["valCrossEntropy"],
        "latestValPpl": final_ntp["perplexity"],
        "sftValLossAfter": final_sft,
        "examplesProcessed": examples_processed,
        "elapsedSeconds": total_dur,
        "rssMB": get_rss_mb(),
    })

    print(
        f"\n[HI-Stage3] COMPLETE in {total_dur}s! promoted={promoted} | "
        f"val_loss {baseline_ntp['valCrossEntropy']} -> {final_ntp['valCrossEntropy']} "
        f"(ppl {baseline_ntp['perplexity']} -> {final_ntp['perplexity']}) | "
        f"sft_val_loss {baseline_sft} -> {final_sft} | "
        f"relevance={gen_bench['topicRelevancePct']}% coherence={gen_bench['coherenceRatePct']}% "
        f"repRate={gen_bench['meanRepetitionRate']} tok/s={gen_bench['tokensPerSec']}",
        flush=True,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="HI Stage 3 Science & Natural Language Training")
    parser.add_argument("--target-minutes", type=float, default=9.5)
    args = parser.parse_args()
    run_stage3_training(target_minutes=args.target_minutes)


if __name__ == "__main__":
    main()
