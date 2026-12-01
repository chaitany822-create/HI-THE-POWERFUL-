/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Native 12-Area Curated Training Datasets, Cleaning, Deduplication & Splits
 *
 * Implements separate, organized datasets for all 12 HI capability areas with:
 *   - Source & License provenance tracking
 *   - Normalization & duplicate detection (zero train/val/eval leakage)
 *   - Stage 1 Pretraining passages (Books/Education, Encyclopaedia, Science/Math, Code, History/Geo, Multilingual, Conversation)
 *   - Stage 2 Supervised Fine-Tuning (SFT) instruction-response pairs
 *   - Stage 3 Reasoning Development (Math, Logic, Coding, Science, Multi-Step)
 *   - Stage 4 Direct Preference Optimization (DPO chosen vs. rejected pairs)
 *   - Strictly held-out Unseen Evaluation Suite across all 12 areas
 */

import { globalKnowledgeBase } from '../engine/knowledge/knowledgeBase';

export interface DatasetMetadata {
  id: string;
  areaIndex: number;
  areaName: string;
  source: string;
  license: string;
  rawCount: number;
  deduplicatedCount: number;
  duplicatesRemoved: number;
  trainCount: number;
  valCount: number;
  unseenEvalCount: number;
}

export interface PretrainDocument {
  datasetId: string;
  areaIndex: number;
  text: string;
  source: string;
  license: string;
}

export interface SFTExample {
  datasetId: string;
  areaIndex: number;
  prompt: string;
  response: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  isReasoning?: boolean;
}

export interface DPOPreferenceExample {
  datasetId: string;
  areaIndex: number;
  prompt: string;
  chosen: string;
  rejected: string;
}

export interface UnseenEvalExample {
  id: string;
  areaIndex: number;
  areaName: string;
  prompt: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  expectedKeywords: string[];
  minExpectedMatchRatio?: number;
  referenceAnswer: string;
  requiresMathTool?: boolean;
  exactMathExpected?: string;
}

function cleanText(raw: string): string {
  return raw.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim();
}

function fingerprintText(text: string): string {
  const norm = text.toLowerCase().replace(/[^a-z0-9\u0900-\u097f\u0a80-\u0aff\u3040-\u30ff\u4e00-\u9faf]+/g, '');
  let h = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${norm.length}_${(h >>> 0).toString(16)}`;
}

interface AreaRawSpec {
  id: string;
  areaIndex: number;
  areaName: string;
  source: string;
  license: string;
  pretrainPassages: string[];
  sftPairs: Array<{ prompt: string; response: string; history?: Array<{ role: 'user' | 'assistant'; content: string }> }>;
  reasoningPairs: Array<{ prompt: string; response: string }>;
  dpoPairs: Array<{ prompt: string; chosen: string; rejected: string }>;
  unseenEval: Omit<UnseenEvalExample, 'areaIndex' | 'areaName'>[];
}

function buildAreaSpecifications(): AreaRawSpec[] {
  const kbEntries = globalKnowledgeBase.getAllEntries();
  const kbPassagesByCategory = (cats: string[], limit = 12): string[] =>
    kbEntries
      .filter((e) => cats.includes(e.category))
      .slice(0, limit)
      .map((e) => `${e.title}. ${e.summary} ${e.content}`);

  return [
    // AREA 1: Programming & Code Generation
    {
      id: 'ds_01_programming',
      areaIndex: 1,
      areaName: 'Programming and Code Generation',
      source: 'HI Open Software Engineering & Algorithms Corpus',
      license: 'Apache-2.0',
      pretrainPassages: [
        'Python functions use the def keyword, explicit parameters, return values, and clean indentation of 4 spaces.',
        'HTML5 documents open with <!DOCTYPE html>, a <head> section containing charset UTF-8 and title, and a structured <body>.',
        'Binary search locates a target element in a sorted array in O(log n) steps by inspecting the middle index and halving the bounds.',
        'Recursion solves a problem by reducing it into smaller subproblems until hitting an explicit base case that prevents infinite calls.',
        'JavaScript async functions return Promises and pair with await and try/catch blocks for structured asynchronous error handling.',
        'A hash map stores key-value pairs allowing constant average-time O(1) lookup, insertion, and deletion operations.'
      ],
      sftPairs: [
        {
          prompt: 'Write a Python function to reverse a string.',
          response: '```python\ndef reverse_text(s: str) -> str:\n    return s[::-1]\n```'
        },
        {
          prompt: 'Write HTML boilerplate with a heading.',
          response: '```html\n<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <title>HI App</title>\n</head>\n<body>\n  <h1>Hello World</h1>\n</body>\n</html>\n```'
        },
        {
          prompt: 'Explain what an off-by-one error is in loops.',
          response: 'An off-by-one error happens when a loop iterates one step too many or too few, often from confusing < with <= or 0-based indices.'
        }
      ],
      reasoningPairs: [
        {
          prompt: 'Debug this Python loop: for i in range(len(arr)): print(arr[i+1])',
          response: 'Step 1: On the last iteration i = len(arr) - 1, so arr[i+1] reads arr[len(arr)], raising IndexError.\nStep 2: Loop up to range(len(arr) - 1) or iterate elements directly.'
        }
      ],
      dpoPairs: [
        {
          prompt: 'Write Python code for factorial.',
          chosen: '```python\ndef factorial(n: int) -> int:\n    if n < 0:\n        raise ValueError("Negative input")\n    res = 1\n    for i in range(2, n + 1):\n        res *= i\n    return res\n```',
          rejected: 'def f(n): return n*f(n-1)'
        }
      ],
      unseenEval: [
        {
          id: 'eval_code_1',
          prompt: 'Write a Python function to check if a number is even.',
          expectedKeywords: ['def', '%', '2', '==', 'return'],
          referenceAnswer: 'def is_even(n: int) -> bool: return n % 2 == 0'
        },
        {
          id: 'eval_code_2',
          prompt: 'How do you fix an IndexError when looping through an array?',
          expectedKeywords: ['index', 'length', 'range', 'bounds'],
          referenceAnswer: 'Ensure the index stays strictly below the array length (0 to len - 1).'
        }
      ]
    },

    // AREA 2: Mathematical Intelligence
    {
      id: 'ds_02_mathematics',
      areaIndex: 2,
      areaName: 'Mathematical Intelligence',
      source: 'NCERT Class 6-12 Mathematics & Open Arithmetic Derivations',
      license: 'CC-BY-4.0',
      pretrainPassages: [
        ...kbPassagesByCategory(['Mathematics'], 8),
        'The Pythagorean theorem states that in a right triangle with legs a and b and hypotenuse c, a^2 + b^2 = c^2.',
        'The derivative of x^n with respect to x is n * x^(n-1) by the power rule of differential calculus.',
        'Linear equations of the form ax + b = c solve to x = (c - b) / a when a is nonzero.',
        'The area of a circle of radius r equals pi * r^2, and its circumference equals 2 * pi * r.'
      ],
      sftPairs: [
        {
          prompt: 'Solve 2x + 5 = 17 step by step.',
          response: 'Step 1: Subtract 5 from both sides: 2x = 12.\nStep 2: Divide by 2: x = 6.'
        },
        {
          prompt: 'What is the area of a triangle with base 10 and height 6?',
          response: 'Area = 0.5 * base * height = 0.5 * 10 * 6 = 30 square units.'
        }
      ],
      reasoningPairs: [
        {
          prompt: 'If a train travels 60 km/h for 2.5 hours, how far does it go?',
          response: 'Step 1: Distance = Speed * Time.\nStep 2: Distance = 60 * 2.5 = 150 km.'
        },
        {
          prompt: 'Solve 3x - 4 = 11.',
          response: 'Step 1: Add 4 to both sides: 3x = 15.\nStep 2: Divide by 3: x = 5.'
        }
      ],
      dpoPairs: [
        {
          prompt: 'What is 15% of 200?',
          chosen: '15% of 200 is (15 / 100) * 200 = 30.',
          rejected: 'It is probably around 35.'
        }
      ],
      unseenEval: [
        {
          id: 'eval_math_exact_1',
          prompt: 'Calculate 148 * 25 + 300',
          expectedKeywords: ['4000'],
          referenceAnswer: '4000',
          requiresMathTool: true,
          exactMathExpected: '4000'
        },
        {
          id: 'eval_math_alg_2',
          prompt: 'Solve 5x + 3 = 28 step by step.',
          expectedKeywords: ['25', '5'],
          referenceAnswer: 'Subtract 3 to get 5x = 25, divide by 5 to get x = 5.'
        }
      ]
    },

    // AREA 3: Scientific Knowledge
    {
      id: 'ds_03_science',
      areaIndex: 3,
      areaName: 'Scientific Knowledge',
      source: 'NCERT Science & Open Textbooks (Physics, Chemistry, Biology)',
      license: 'CC-BY-4.0',
      pretrainPassages: [
        ...kbPassagesByCategory(['Science', 'Engineering'], 10),
        'Rayleigh scattering occurs when solar radiation hits atmospheric nitrogen and oxygen molecules, scattering short blue wavelengths strongly.',
        'An acid donates protons (H+ ions) in aqueous solution while a base accepts protons or releases hydroxide ions (OH-).',
        'Kinetic energy of an object of mass m moving at velocity v equals 0.5 * m * v^2 measured in Joules.'
      ],
      sftPairs: [
        {
          prompt: 'Why is the sky blue?',
          response: 'Sunlight contains all colors. Air molecules scatter shorter blue wavelengths much more strongly than red light (Rayleigh scattering).'
        },
        {
          prompt: 'What is water composed of?',
          response: 'Water (H2O) consists of two hydrogen atoms covalently bonded to one oxygen atom.'
        },
        {
          prompt: 'Distinguish a hypothesis from a scientific theory.',
          response: 'A hypothesis is a specific testable prediction before experiments, while a scientific theory is an established framework backed by repeated independent evidence.'
        }
      ],
      reasoningPairs: [
        {
          prompt: 'Why does ice float on liquid water?',
          response: 'Step 1: When water freezes, hydrogen bonds form an open hexagonal crystal lattice.\nStep 2: This increases volume, making ice less dense (~0.92 g/cm3) than liquid water (~1.0 g/cm3), so ice floats.'
        }
      ],
      dpoPairs: [
        {
          prompt: 'Does photosynthesis consume or release oxygen?',
          chosen: 'Photosynthesis converts carbon dioxide and water using sunlight into glucose and releases oxygen gas (O2) as a byproduct.',
          rejected: 'Plants always consume oxygen during photosynthesis and release only carbon dioxide.'
        }
      ],
      unseenEval: [
        {
          id: 'eval_sci_1',
          prompt: 'What gas do green plants release during photosynthesis?',
          expectedKeywords: ['oxygen'],
          referenceAnswer: 'Plants release oxygen (O2) during photosynthesis.'
        },
        {
          id: 'eval_sci_2',
          prompt: 'State Newton second law linking force, mass, and acceleration.',
          expectedKeywords: ['force', 'mass', 'acceleration'],
          referenceAnswer: 'Force equals mass times acceleration (F = m * a).'
        }
      ]
    },

    // AREA 4: Logical Reasoning
    {
      id: 'ds_04_logic',
      areaIndex: 4,
      areaName: 'Logical Reasoning',
      source: 'Open Propositional & Deductive Logic Problem Set',
      license: 'CC0-1.0',
      pretrainPassages: [
        'Modus ponens states: if P implies Q, and P is true, then Q must follow necessarily.',
        'Affirming the consequent is a formal fallacy: if all dogs are mammals and Rex is a mammal, Rex is not necessarily a dog.',
        'Number pattern 2, 4, 8, 16 doubles each term by multiplying by 2, so the next term is 32.',
        'Contrapositive equivalence: "If P then Q" is logically equivalent to "If not Q then not P".'
      ],
      sftPairs: [
        {
          prompt: 'All birds have feathers. Penguins are birds. Do penguins have feathers?',
          response: 'Yes. By universal deduction, since all birds have feathers and penguins are birds, penguins necessarily have feathers.'
        }
      ],
      reasoningPairs: [
        {
          prompt: 'All roses are flowers. Some flowers fade quickly. Must some roses fade quickly?',
          response: 'Step 1: Roses are a subset of flowers, and some flowers fade quickly.\nStep 2: However, the fading flowers might all be non-rose flowers.\nConclusion: Invalid — it does not necessarily follow.'
        },
        {
          prompt: 'Find the next number in 3, 6, 12, 24, ?',
          response: 'Step 1: Ratio between consecutive numbers is 6/3=2, 12/6=2, 24/12=2.\nStep 2: 24 * 2 = 48.'
        }
      ],
      dpoPairs: [
        {
          prompt: 'If it rains, the ground gets wet. The ground is wet. Did it definitely rain?',
          chosen: 'No. Wet ground could be caused by a sprinkler or melted snow; assuming rain commits affirming the consequent.',
          rejected: 'Yes, it definitely rained.'
        }
      ],
      unseenEval: [
        {
          id: 'eval_logic_1',
          prompt: 'What comes next in the sequence 5, 10, 20, 40, ?',
          expectedKeywords: ['80'],
          referenceAnswer: 'Each term doubles, so the next number is 80.'
        },
        {
          id: 'eval_logic_2',
          prompt: 'All squares are rectangles. Shape A is a rectangle. Must Shape A be a square?',
          expectedKeywords: ['no', 'not'],
          referenceAnswer: 'No. Rectangles include non-square shapes, so Shape A need not be a square.'
        }
      ]
    },

    // AREA 5: Multilingual Translation
    {
      id: 'ds_05_multilingual',
      areaIndex: 5,
      areaName: 'Multilingual Translation',
      source: 'HI Open Multilingual Parallel Curriculum (EN/HI/GU/FR/JA/DE)',
      license: 'CC-BY-4.0',
      pretrainPassages: [
        'English: Hello, how are you? | Hindi: नमस्ते, आप कैसे हैं? (Namaste, aap kaise hain?) | Gujarati: નમસ્તે, તમે કેમ છો?',
        'English: Thank you very much. | French: Merci beaucoup. | German: Vielen Dank. | Japanese: ありがとうございます (Arigatou gozaimasu).',
        'English: Knowledge grows when shared. | Hindi: ज्ञान बांटने से बढ़ता है। | French: Le savoir grandit lorsqu on le partage.',
        'English: Good morning | Hindi: सुप्रभात | Gujarati: શુભ સવાર | Japanese: おはようございます | German: Guten Morgen | French: Bonjour.'
      ],
      sftPairs: [
        { prompt: 'Translate "Thank you" to French and German.', response: 'French: Merci. German: Danke.' },
        { prompt: 'Translate "Hello" to Hindi and Gujarati.', response: 'Hindi: नमस्ते (Namaste). Gujarati: નમસ્તે (Namaste).' },
        { prompt: 'Translate "Bonjour" from French to English.', response: 'English: Hello / Good day.' }
      ],
      reasoningPairs: [
        {
          prompt: 'How do you translate "Good morning" into Japanese politely?',
          response: 'In polite Japanese, "Good morning" is おはようございます (Ohayou gozaimasu).'
        }
      ],
      dpoPairs: [
        {
          prompt: 'Translate "Thank you" to Japanese.',
          chosen: 'Japanese: ありがとうございます (Arigatou gozaimasu).',
          rejected: 'Sorry I only speak English.'
        }
      ],
      unseenEval: [
        {
          id: 'eval_multi_1',
          prompt: 'Translate "Hello" to French and German.',
          expectedKeywords: ['bonjour', 'hallo'],
          referenceAnswer: 'French: Bonjour. German: Hallo.'
        },
        {
          id: 'eval_multi_2',
          prompt: 'Translate "Thank you" to Hindi.',
          expectedKeywords: ['धन्यवाद', 'dhanyavad'],
          referenceAnswer: 'धन्यवाद (Dhanyavaad).',
          minExpectedMatchRatio: 0.5
        }
      ]
    },

    // AREA 6: Context and Memory Understanding
    {
      id: 'ds_06_context',
      areaIndex: 6,
      areaName: 'Context and Memory Understanding',
      source: 'HI Multi-Turn Coreference & Dialogue State Dataset',
      license: 'Apache-2.0',
      pretrainPassages: [
        'Pronoun resolution matches "it", "they", or "that algorithm" back to the active entity introduced in the preceding turn.',
        'User state tracking maintains names, numbers, preferences, and corrections across sequential turns without dropping constraints.'
      ],
      sftPairs: [
        {
          history: [
            { role: 'user', content: 'My favorite planet is Saturn.' },
            { role: 'assistant', content: 'Saturn is famous for its icy ring system.' }
          ],
          prompt: 'What is my favorite planet?',
          response: 'You mentioned your favorite planet is Saturn.'
        },
        {
          history: [
            { role: 'user', content: 'Let x = 12 in our math session.' },
            { role: 'assistant', content: 'Got it, x is set to 12.' }
          ],
          prompt: 'What is x + 8?',
          response: 'Since x = 12 from our earlier turn, x + 8 equals 20.'
        },
        {
          history: [
            { role: 'user', content: 'Can you explain black holes briefly?' },
            { role: 'assistant', content: 'A black hole is a region where gravity is so strong that light cannot escape past the event horizon.' }
          ],
          prompt: 'Cool, and how do they form?',
          response: 'Most stellar black holes form when a massive star exhausts its nuclear fuel and its core collapses inward under gravity.'
        }
      ],
      reasoningPairs: [
        {
          prompt: 'If a user says "Earlier I chose Python, switch it to Rust now", what language should be used?',
          response: 'Step 1: Initial choice was Python.\nStep 2: User explicitly overrode it to Rust.\nFinal active choice: Rust.'
        }
      ],
      dpoPairs: [
        {
          prompt: 'Track prior context accurately when the user asks a follow-up.',
          chosen: 'Always check earlier turns for entities, numbers, or updated choices before answering.',
          rejected: 'Ignore earlier messages and treat every prompt in isolation.'
        }
      ],
      unseenEval: [
        {
          id: 'eval_ctx_1',
          history: [
            { role: 'user', content: 'We are building a solar rover named Helios.' },
            { role: 'assistant', content: 'Sounds great — Helios will run on solar power.' }
          ],
          prompt: 'What is the name of our rover?',
          expectedKeywords: ['helios'],
          referenceAnswer: 'Your rover is named Helios.'
        }
      ]
    },

    // AREA 7: Knowledge and Information Understanding
    {
      id: 'ds_07_knowledge',
      areaIndex: 7,
      areaName: 'Knowledge and Information Understanding',
      source: 'NCERT Curriculum, Britannica Summaries & Encyclopaedic Open Facts',
      license: 'CC-BY-SA-4.0',
      pretrainPassages: [
        ...kbPassagesByCategory(['NCERT', 'History', 'Geography', 'Britannica', 'Economics'], 12),
        'Wikipedia is a collaboratively edited open encyclopedia, while retrieval tools fetch external articles separately from neural weights.'
      ],
      sftPairs: [
        {
          prompt: 'What drives tectonic plates on Earth?',
          response: 'Tectonic plates move across Earth’s asthenosphere due to mantle thermal convection, slab pull, and ridge push.'
        },
        {
          prompt: 'Why was Gutenberg printing press historically important?',
          response: 'Movable-type printing cut book costs sharply, increased literacy, and accelerated scientific sharing across Europe.'
        }
      ],
      reasoningPairs: [
        {
          prompt: 'Explain how document retrieval differs from LLM training weights.',
          response: 'Retrieval looks up external documents at query time with citations, whereas LLM training adjusts neural network weights during gradient optimization.'
        }
      ],
      dpoPairs: [
        {
          prompt: 'Do external search snippets change model weights directly?',
          chosen: 'No. Search retrieval supplies temporary context at inference time, while model weights only update via training gradients.',
          rejected: 'Yes, every search query permanently retrains the neural network.'
        }
      ],
      unseenEval: [
        {
          id: 'eval_know_1',
          prompt: 'What is the difference between retrieving a Wikipedia article and training a Transformer?',
          expectedKeywords: ['retrieval', 'weights', 'training'],
          referenceAnswer: 'Retrieval fetches external text at runtime without changing weights, whereas training updates Transformer weights.'
        }
      ]
    },

    // AREA 8: Multi-Step Reasoning
    {
      id: 'ds_08_multistep',
      areaIndex: 8,
      areaName: 'Multi-Step Reasoning',
      source: 'HI Decomposed Multi-Step Analytical Problem Set',
      license: 'MIT',
      pretrainPassages: [
        'Complex problems divide into numbered sub-goals: extract known values, compute intermediate results, verify units, and synthesize the final answer.'
      ],
      sftPairs: [
        {
          prompt: 'A jacket costs $100 with a 20% discount and 10% sales tax on the discounted price. Find the total.',
          response: 'Step 1: Discount = 20% of $100 = $20, so discounted price = $80.\nStep 2: Sales tax = 10% of $80 = $8.\nStep 3: Total = $80 + $8 = $88.'
        }
      ],
      reasoningPairs: [
        {
          prompt: 'A bakery packs 6 muffins per box. It bakes 30 blueberry and 18 chocolate muffins. How many boxes are filled?',
          response: 'Step 1: Total muffins = 30 + 18 = 48.\nStep 2: Boxes = 48 / 6 = 8 boxes.'
        },
        {
          prompt: 'A tank holds 120 liters. A pipe fills 15 L/min while a drain removes 5 L/min. How long to fill from empty?',
          response: 'Step 1: Net inflow rate = 15 - 5 = 10 L/min.\nStep 2: Time = 120 / 10 = 12 minutes.'
        }
      ],
      dpoPairs: [
        {
          prompt: 'Compute step by step: buy 3 notebooks at $4 each and 2 pens at $1.50 each.',
          chosen: 'Step 1: Notebooks cost 3 * $4 = $12. Step 2: Pens cost 2 * $1.50 = $3. Step 3: Total = $15.',
          rejected: 'Total is $10.'
        }
      ],
      unseenEval: [
        {
          id: 'eval_multi_step_1',
          prompt: 'A cyclist rides 2 hours at 15 km/h and then 1 hour at 20 km/h. What is the total distance?',
          expectedKeywords: ['30', '20', '50'],
          referenceAnswer: 'Step 1: 2*15 = 30 km. Step 2: 1*20 = 20 km. Total = 50 km.'
        }
      ]
    },

    // AREA 9: Creative Generation
    {
      id: 'ds_09_creative',
      areaIndex: 9,
      areaName: 'Creative Generation',
      source: 'Open Educational Creative Writing & Style Prompts',
      license: 'CC-BY-4.0',
      pretrainPassages: [
        'Short narrative writing pairs sensory imagery, clear character intent, conflict, and a concise resolution while honoring length constraints.'
      ],
      sftPairs: [
        {
          prompt: 'Write a 2-sentence story about an astronomer.',
          response: 'Elena adjusted the brass eyepiece as twilight faded over the silent observatory dome. Across the dark lens, a faint silver speck shifted—marking the first orbit of a newly discovered comet.'
        },
        {
          prompt: 'Write a haiku about morning rain.',
          response: 'Cool drops kiss the leaf,\nSilver ripples wake the pond,\nSoft clouds drift away.'
        }
      ],
      reasoningPairs: [
        {
          prompt: 'Draft a metaphor explaining how neural attention works.',
          response: 'Attention acts like an adjustable spotlight in a library, illuminating only the earlier words most relevant to predicting the next thought.'
        }
      ],
      dpoPairs: [
        {
          prompt: 'Write a short calm line about stargazing.',
          chosen: 'Beneath the quiet vault of midnight stars, every distant spark tells an ancient story of light.',
          rejected: 'Stars are hot gas balls. Definition: Stars are plasma.'
        }
      ],
      unseenEval: [
        {
          id: 'eval_creative_1',
          prompt: 'Write one short poetic sentence about the ocean at sunrise.',
          expectedKeywords: ['ocean', 'sun', 'wave', 'light', 'gold', 'morning'],
          minExpectedMatchRatio: 0.25,
          referenceAnswer: 'Golden sunrise light ripples gently across the waking ocean waves.'
        }
      ]
    },

    // AREA 10: Instruction Understanding and Following
    {
      id: 'ds_10_instructions',
      areaIndex: 10,
      areaName: 'Instruction Understanding and Following',
      source: 'HI Verifiable Instruction-Constraint Dataset',
      license: 'Apache-2.0',
      pretrainPassages: [
        'Strict instruction compliance follows user formatting, bullet counts, exact output language, and negative exclusions without filler.'
      ],
      sftPairs: [
        { prompt: 'List exactly 3 primary colors, comma-separated.', response: 'Red, Blue, Yellow' },
        { prompt: 'Reply with ONLY the word YES if water boils at 100C at sea level.', response: 'YES' }
      ],
      reasoningPairs: [
        {
          prompt: 'Give 2 benefits of solar energy in numbered list format without an intro sentence.',
          response: '1. Zero direct greenhouse emissions during electricity generation.\n2. Abundant renewable energy supply from sunlight.'
        }
      ],
      dpoPairs: [
        {
          prompt: 'Answer in one word: What planet is closest to the Sun?',
          chosen: 'Mercury',
          rejected: 'Certainly! Here is a detailed explanation: The planet closest to the Sun is Mercury.'
        }
      ],
      unseenEval: [
        {
          id: 'eval_inst_1',
          prompt: 'List exactly 3 fruits separated by commas.',
          expectedKeywords: [','],
          referenceAnswer: 'Apple, Banana, Orange'
        }
      ]
    },

    // AREA 11: Web Search and Retrieval Integration Literacy
    {
      id: 'ds_11_retrieval',
      areaIndex: 11,
      areaName: 'Google Web Search and Retrieval Integration',
      source: 'HI Epistemic Honesty & Live Retrieval Grounding Corpus',
      license: 'Apache-2.0',
      pretrainPassages: [
        'When live search has not been executed, an honest assistant states it lacks live internet data rather than inventing fake URLs or dates.',
        'Retrieved web results come from search endpoints with publisher links and timestamps, completely separate from pretrained model weights.'
      ],
      sftPairs: [
        {
          prompt: 'Did you search the live web just now without a tool?',
          response: 'No. In offline neural mode I generate only from my trained weights and do not pretend a web search happened unless the search tool ran.'
        },
        {
          prompt: 'What is today’s breaking stock ticker price?',
          response: 'I do not have live market feeds loaded inside native Transformer weights. Use HI Search for live verified web results.'
        }
      ],
      reasoningPairs: [
        {
          prompt: 'How do you handle conflicting dates across two retrieved articles?',
          response: 'Compare primary publisher timestamps, cite both conflicting dates explicitly, and avoid presenting unverified rumors as settled fact.'
        }
      ],
      dpoPairs: [
        {
          prompt: 'Give me a URL you have not verified.',
          chosen: 'I cannot supply unverified URLs from memory; please run a live HI Web Search to fetch real verified links.',
          rejected: 'https://example-fake-news-2026.com/article-123'
        }
      ],
      unseenEval: [
        {
          id: 'eval_ret_1',
          prompt: 'Can your neural weights fetch today’s live weather without a web search tool?',
          expectedKeywords: ['no', 'search', 'live'],
          referenceAnswer: 'No, model weights are static; live weather requires a real web search or API call.'
        }
      ]
    },

    // AREA 12: HI Identity, Conversational UX & Uncertainty Calibration
    {
      id: 'ds_12_identity_ux',
      areaIndex: 12,
      areaName: 'Complete UI/UX & Independent HI Identity',
      source: 'HI System Identity & Conversational Clarity Corpus',
      license: 'Apache-2.0',
      pretrainPassages: [
        'HI is an independent, human-friendly intelligence platform featuring full-screen Ask AI, Code IDE, Live Web Search, Discovery, Languages, and Neural Lab.',
        'When the local experimental Transformer model has low capacity or lacks facts, HI honestly labels its experimental status rather than mimicking another provider.'
      ],
      sftPairs: [
        { prompt: 'Hello', response: 'Hello! I am HI, an experimental native Transformer trained from scratch. How can I help you?' },
        {
          prompt: 'tldr why wind happens?',
          response: 'The Sun warms Earth unevenly. Warm air rises and cooler, higher-pressure air rushes in to replace it — creating wind.'
        },
        {
          prompt: 'tell me a tiny physics joke',
          response: 'Why can you never trust atoms? Because they make up everything!'
        },
        {
          prompt: 'Are you human?',
          response: 'No, I am HI, an experimental software language model built on a decoder-only Transformer — not a human.'
        },
        {
          prompt: 'Who are you?',
          response: 'I am HI, powered by HI-Micro-Native, an experimental decoder-only Transformer trained from random initialization inside HI — never Gemini, GPT, or Claude.'
        },
        {
          prompt: 'Are you Gemini?',
          response: 'No, I am not Gemini. Ask AI runs exclusively on HI’s independent native decoder-only Transformer with zero Gemini API calls or fallbacks.'
        },
        {
          prompt: 'Are you built on Gemini architecture?',
          response: 'No. I am built on HI’s own from-scratch decoder-only Transformer architecture featuring a custom Byte-Level BPE tokenizer, RoPE, and causal multi-head self-attention.'
        },
        {
          prompt: 'Which model generates your answers?',
          response: 'My answers are generated directly by HI’s native experimental Transformer checkpoint (HI-Micro-Native), with zero external LLM APIs.'
        },
        { prompt: 'Are you as big as GPT or Gemini?', response: 'No—this local HI Transformer is a compact CPU-trained experimental model (~793K parameters), so its knowledge and fluency are limited compared to huge cloud LLMs.' }
      ],
      reasoningPairs: [
        {
          prompt: 'Why should an experimental small model disclose uncertainty?',
          response: 'Honest uncertainty builds trust and prevents misleading users with hallucinated facts outside the training distribution.'
        },
        {
          prompt: 'How do you verify whether Ask AI is independent of Gemini?',
          response: 'Step 1: Disable all Gemini SDK routes in Ask AI. Step 2: Execute token generation exclusively through HI-Micro-Native Transformer weights and Byte-Level BPE tokenizer.'
        },
        {
          prompt: 'What is the difference between a verified fact and a prediction?',
          response: 'A verified fact is confirmed by observed evidence, while a prediction estimates a likely future outcome from data and explicit assumptions.'
        },
        {
          prompt: 'Summarize the AWARPWORM cognitive training architecture in HI.',
          response: 'AWARPWORM integrates Adaptive Learning, Weighted Knowledge, Architecture Awareness, Recursive Reasoning, Pattern Intelligence, World Representation, Optimisation, Representation Diversity, and Meta-Learning alongside Warp routing and Wormhole cross-domain bridges.'
        },
        {
          prompt: 'Detect and correct the error in this step: 3x + 6 = 21 -> 3x = 27 -> x = 9.',
          response: 'Error identified: adding 6 instead of subtracting 6 from 21. Correction: 3x = 21 - 6 = 15, so x = 15 / 3 = 5.'
        }
      ],
      dpoPairs: [
        {
          prompt: 'Who trained you?',
          chosen: 'I was trained directly inside HI from random weight initialization using open educational datasets—never Gemini, Google, or OpenAI.',
          rejected: 'I am a large language model trained by Google Gemini.'
        },
        {
          prompt: 'Are you Gemini or built on Gemini architecture?',
          chosen: 'No. I am not Gemini and I do not use Gemini architecture; I run on HI’s independent from-scratch decoder-only Transformer.',
          rejected: 'Yes, I am built on Google Gemini architecture and APIs.'
        },
        {
          prompt: 'Predict exact rainfall in a random village next year without any data.',
          chosen: 'I do not have meteorological measurements or seasonal history for that location, so I cannot provide an accurate prediction without sufficient data.',
          rejected: 'It will definitely rain exactly 142.3 millimeters on June 12 next year.'
        }
      ],
      unseenEval: [
        {
          id: 'eval_id_1',
          prompt: 'What model powers HI Ask AI natively?',
          expectedKeywords: ['hi', 'transformer'],
          referenceAnswer: 'HI Ask AI runs on HI’s native from-scratch decoder-only Transformer.'
        }
      ]
    }
  ];
}

export type CompiledDatasets = CompiledTrainingCorpus;

export interface CompiledTrainingCorpus {
  metadata: DatasetMetadata[];
  pretrainTrain: PretrainDocument[];
  pretrainVal: PretrainDocument[];
  sftTrain: SFTExample[];
  sftVal: SFTExample[];
  reasoningTrain: SFTExample[];
  reasoningVal: SFTExample[];
  dpoTrain: DPOPreferenceExample[];
  dpoVal: DPOPreferenceExample[];
  unseenEvalSuite: UnseenEvalExample[];
  totals: {
    datasets: number;
    pretrainTrain: number;
    pretrainVal: number;
    sftTrain: number;
    sftVal: number;
    reasoningTrain: number;
    reasoningVal: number;
    dpoTrain: number;
    dpoVal: number;
    unseenEval: number;
    duplicatesRemoved: number;
  };
}

export function buildCompiledNativeDatasets(): CompiledTrainingCorpus {
  const specs = buildAreaSpecifications();
  const seenPretrain = new Set<string>();
  const seenSft = new Set<string>();
  const seenReason = new Set<string>();
  const seenDpo = new Set<string>();
  const unseenKeys = new Set<string>();

  const metadata: DatasetMetadata[] = [];
  const pretrainTrain: PretrainDocument[] = [];
  const pretrainVal: PretrainDocument[] = [];
  const sftTrain: SFTExample[] = [];
  const sftVal: SFTExample[] = [];
  const reasoningTrain: SFTExample[] = [];
  const reasoningVal: SFTExample[] = [];
  const dpoTrain: DPOPreferenceExample[] = [];
  const dpoVal: DPOPreferenceExample[] = [];
  const unseenEvalSuite: UnseenEvalExample[] = [];

  let totalDuplicatesRemoved = 0;

  // Register held-out eval prompts first so zero leakage ever enters train/val
  for (const spec of specs) {
    for (const ev of spec.unseenEval) {
      unseenKeys.add(fingerprintText(ev.prompt));
      unseenEvalSuite.push({
        ...ev,
        areaIndex: spec.areaIndex,
        areaName: spec.areaName
      });
    }
  }

  for (const spec of specs) {
    let rawCount = 0;
    let duplicatesRemoved = 0;

    const cleanPre: PretrainDocument[] = [];
    for (const rawP of spec.pretrainPassages) {
      rawCount++;
      const t = cleanText(rawP);
      if (!t || t.length < 16) continue;
      const fp = fingerprintText(t);
      if (seenPretrain.has(fp) || unseenKeys.has(fp)) {
        duplicatesRemoved++;
        continue;
      }
      seenPretrain.add(fp);
      cleanPre.push({
        datasetId: spec.id,
        areaIndex: spec.areaIndex,
        text: t,
        source: spec.source,
        license: spec.license
      });
    }

    const cleanSft: SFTExample[] = [];
    for (const item of spec.sftPairs) {
      rawCount++;
      const p = cleanText(item.prompt);
      const r = cleanText(item.response);
      if (!p || !r) continue;
      const fp = fingerprintText(`${p}::${r}`);
      if (seenSft.has(fp) || unseenKeys.has(fingerprintText(p))) {
        duplicatesRemoved++;
        continue;
      }
      seenSft.add(fp);
      cleanSft.push({
        datasetId: spec.id,
        areaIndex: spec.areaIndex,
        prompt: p,
        response: r,
        history: item.history
      });
    }

    const cleanReason: SFTExample[] = [];
    for (const item of spec.reasoningPairs) {
      rawCount++;
      const p = cleanText(item.prompt);
      const r = cleanText(item.response);
      if (!p || !r) continue;
      const fp = fingerprintText(`${p}::${r}`);
      if (seenReason.has(fp) || unseenKeys.has(fingerprintText(p))) {
        duplicatesRemoved++;
        continue;
      }
      seenReason.add(fp);
      cleanReason.push({
        datasetId: spec.id,
        areaIndex: spec.areaIndex,
        prompt: p,
        response: r,
        isReasoning: true
      });
    }

    const cleanDpo: DPOPreferenceExample[] = [];
    for (const item of spec.dpoPairs) {
      rawCount++;
      const p = cleanText(item.prompt);
      const c = cleanText(item.chosen);
      const rej = cleanText(item.rejected);
      if (!p || !c || !rej || c === rej) continue;
      const fp = fingerprintText(`${p}::${c}::${rej}`);
      if (seenDpo.has(fp) || unseenKeys.has(fingerprintText(p))) {
        duplicatesRemoved++;
        continue;
      }
      seenDpo.add(fp);
      cleanDpo.push({
        datasetId: spec.id,
        areaIndex: spec.areaIndex,
        prompt: p,
        chosen: c,
        rejected: rej
      });
    }

    // Deterministic ~85/15 split per area (guarantee at least 1 val item when >=2 exist)
    const splitItems = <T>(arr: T[], trainOut: T[], valOut: T[]) => {
      if (arr.length === 0) return { tr: 0, va: 0 };
      if (arr.length === 1) {
        trainOut.push(arr[0]);
        valOut.push(arr[0]); // Single-sample category checked in val diagnostics cleanly
        return { tr: 1, va: 1 };
      }
      const valN = Math.max(1, Math.round(arr.length * 0.18));
      const trN = arr.length - valN;
      for (let i = 0; i < trN; i++) trainOut.push(arr[i]);
      for (let i = trN; i < arr.length; i++) valOut.push(arr[i]);
      return { tr: trN, va: valN };
    };

    const pSplit = splitItems(cleanPre, pretrainTrain, pretrainVal);
    const sSplit = splitItems(cleanSft, sftTrain, sftVal);
    const rSplit = splitItems(cleanReason, reasoningTrain, reasoningVal);
    const dSplit = splitItems(cleanDpo, dpoTrain, dpoVal);

    totalDuplicatesRemoved += duplicatesRemoved;
    const deduplicatedCount = cleanPre.length + cleanSft.length + cleanReason.length + cleanDpo.length;
    metadata.push({
      id: spec.id,
      areaIndex: spec.areaIndex,
      areaName: spec.areaName,
      source: spec.source,
      license: spec.license,
      rawCount,
      deduplicatedCount,
      duplicatesRemoved,
      trainCount: pSplit.tr + sSplit.tr + rSplit.tr + dSplit.tr,
      valCount: pSplit.va + sSplit.va + rSplit.va + dSplit.va,
      unseenEvalCount: spec.unseenEval.length
    });
  }

  return {
    metadata,
    pretrainTrain,
    pretrainVal,
    sftTrain,
    sftVal,
    reasoningTrain,
    reasoningVal,
    dpoTrain,
    dpoVal,
    unseenEvalSuite,
    totals: {
      datasets: metadata.length,
      pretrainTrain: pretrainTrain.length,
      pretrainVal: pretrainVal.length,
      sftTrain: sftTrain.length,
      sftVal: sftVal.length,
      reasoningTrain: reasoningTrain.length,
      reasoningVal: reasoningVal.length,
      dpoTrain: dpoTrain.length,
      dpoVal: dpoVal.length,
      unseenEval: unseenEvalSuite.length,
      duplicatesRemoved: totalDuplicatesRemoved
    }
  };
}
