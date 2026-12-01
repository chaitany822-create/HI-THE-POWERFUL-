/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 GRE — Pre-Retrieval Conversational & Multi-Tool Intent Classifier
 *
 * Classifies EVERY incoming prompt BEFORE Knowledge Base or External Search retrieval:
 *   - greeting
 *   - small_talk
 *   - assistant_identity
 *   - general_conversation
 *   - factual_question
 *   - educational_question
 *   - research_request
 *   - translation_request
 *   - coding_request
 *   - math_calculation
 *   - multimodal_analysis
 *   - compound_multi_tool
 *
 * Ensures greetings, small talk, assistant identity, and general conversation
 * NEVER enter factual retrieval pipelines or trigger "No verified evidence" errors.
 */

export type GREIntentCategory =
  | 'greeting'
  | 'small_talk'
  | 'assistant_identity'
  | 'general_conversation'
  | 'contextual_followup'
  | 'instruction_following'
  | 'logical_reasoning'
  | 'creative_writing'
  | 'word_math_problem'
  | 'text_analysis'
  | 'factual_question'
  | 'educational_question'
  | 'research_request'
  | 'translation_request'
  | 'coding_request'
  | 'math_calculation'
  | 'multimodal_analysis'
  | 'compound_multi_tool';

export interface IntentClassification {
  category: GREIntentCategory;
  requiresKnowledgeRetrieval: boolean;
  isConversationalDirect: boolean;
  preserveExactFormat: boolean;
  hasMathIntent: boolean;
  hasTranslationIntent: boolean;
  hasCodingIntent: boolean;
  hasResearchIntent: boolean;
  hasMultimodalAttachment: boolean;
  isCompoundRequest: boolean;
  recommendedTools: string[];
}

const GREETING_RX =
  /^(?:hi+|hello+|hey+|helo+|hii+|greetings|good\s+(?:morning|afternoon|evening)|namaste|namaskar|hola|bonjour|ciao|salaam|yo|hi\s+there|hello\s+there|hey\s+there)(?:[\s,!-]+(?:hi|ai|assistant|friend|team|there))?(?:[\s,!-]+(?:how\s+are\s+you(?:\s+(?:doing|today|feeling))?|how(?:'s|\s+is)\s+it\s+going|what(?:'s|\s+is)\s+(?:up|going\s+on)|nice\s+to\s+meet\s+you|hope\s+you(?:'re|\s+are)\s+well))?[\s!.,?]*$/i;

const SMALL_TALK_RX =
  /^(?:how\s+are\s+you(?:\s+(?:doing|today|feeling))?|how\s+do\s+you\s+do|how(?:'s|\s+is)\s+it\s+going|how(?:'s|\s+is)\s+everything|what(?:'s|\s+is)\s+up|what(?:'s|\s+is)\s+going\s+on|whats\s+up|sup|thank\s+you(?:\s+(?:so\s+much|very\s+much))?|thanks(?:\s+(?:a\s+lot|so\s+much))?|thx|goodbye|good\s+bye|bye(?:\s+bye)?|see\s+you(?:\s+(?:later|soon))?|take\s+care|have\s+a\s+(?:good|great|nice)\s+(?:day|evening|night)|good\s+night|nice\s+to\s+meet\s+you|pleased\s+to\s+meet\s+you|ok|okay|got\s+it|sounds\s+good|cool|nice|awesome|great|i(?:'m|\s+am)\s+(?:good|fine|great|doing\s+well)(?:\s*,?\s*thanks?)?)[\s!.,?]*$/i;

const IDENTITY_RX =
  /^(?:(?:can|could|would)\s+you\s+)?(?:tell\s+me\s+about\s+yourself|introduce\s+yourself|describe\s+yourself|explain\s+who\s+you\s+are)|^(?:who\s+are\s+you|what\s+are\s+you|what(?:'s|\s+is)\s+your\s+name|who\s+(?:made|created|built|developed)\s+you|what\s+can\s+you\s+do(?:\s+for\s+me)?|what\s+do\s+you\s+do|how\s+can\s+you\s+help(?:\s+me)?|what\s+are\s+your\s+(?:capabilities|features)|what\s+is\s+hi\b)[\s!.,?]*$/i;

const INSTRUCTION_FOLLOWING_RX =
  /\b(?:output\s+(?:only|exactly|strictly)|respond\s+(?:only|with\s+only|with\s+the\s+greeting|exclusively)|reply\s+(?:only|with\s+only|strictly\s+with|with\s+(?:ready|confirmed))|print\s+(?:only|exactly)|return\s+(?:only|exactly|valid\s+json|a\s+json|json\s+with)|(?:^|\s)say\s+(?:hello|hi\b|good\b|only\b|["':])|repeat\s*[:\-]|echo\s+the\s+phrase|greet\s+the\s+user|write\s+(?:exactly\s+\d+|a\s+3-line\s+haiku|\d+\s+(?:bullet\s+points?|numbered))|give\s+\d+\s+numbered|list\s+exactly\s+\d+|answer\s+(?:in\s+(?:exactly\s+)?(?:1|one)\s+word|strictly\s+yes\s+or\s+no)|without\s+using\s+the\s+(?:word|letter)|without\s+(?:any\s+)?(?:numbers?|digits?|exclamation|mentioning)|with\s+no\s+bullet|step\s+1\s*:.*step\s+2\s*:|first\s+.+,\s*then\s+|nothing\s+else|no\s+other\s+text|do\s+not\s+add\s+anything\s+else|without\s+any\s+(?:extra|additional)\s+(?:text|explanation|commentary|research)|word\s+for\s+word|reverse\s+the\s+characters|count\s+the\s+words|extract\s+the\s+email\s+domain|capitalize\s+this\s+sentence|give\s+me\s+one\s+sentence\s+of\s+encouragement)\b/i;

const TRANSLATION_RX =
  /\b(?:translate|translation|how\s+do\s+you\s+say|in(?:to)?\s+(?:hindi|gujarati|sanskrit|spanish|french|german|japanese|portuguese|arabic|chinese)|provide\s+a\s+brief\s+pronunciation\s+or\s+usage\s+note)\b/i;

const CODING_RX =
  /\b(?:python|javascript|typescript|html|css|java\b|c\+\+|c#|php|sql\b|kotlin|swift|rust\b|golang|algorithm|function\b|binary\s+search|debug|stack\s+trace|compile|compiler|api\s+endpoint|database\s+schema|regex|pytorch|react\s+component|refactor|write\s+(?:a\s+|me\s+|an\s+)?(?:working\s+)?(?:python|js|javascript|typescript|java|c\+\+|rust|go)?\s*(?:program|script|code|game|app)|code\s+for|rock[- ]paper[- ]scissors)\b/i;

const RESEARCH_RX =
  /\b(?:sources?|references?|citations?|cite\b|bibliography|further\s+reading|research\s+paper|peer[- ]reviewed|journal|doi\b|arxiv|systematic\s+review|compare\s+evidence|consensus|meta[- ]analysis|current\s+information|from\s+the\s+internet|search\s+(?:the\s+)?(?:web|internet)|live\s+updates?|recent\s+(?:news|developments?|events?)|latest\s+(?:news|updates?|information))\b/i;

const MATH_RX =
  /(?:\d+\s*(?:[+\-*/×÷^%]|\*\*)\s*\d+|\b(?:calculate|compute|evaluate|factorial|remainder|quotient|exponent)\b|\d+\s*!)/i;

const WORD_MATH_RX =
  /(?=.*\d)(?=.*\b(?:discount|off\b|sales?\s+tax|tax\b|final\s+price|total\s+(?:cost|price|amount)|originally\s+costs?|percentage|percent|profit|loss|interest|speed|distance|per\s+hour|km|miles?|ratio|average|remaining|how\s+much\s+(?:does|will|did|is\s+the\s+(?:total|final))|show\s+(?:each|every|your)\s+step)\b)/i;

const LOGIC_REASONING_RX =
  /(?:\b(?:all|some|no|every)\s+[a-z]{2,20}\s+(?:are|is|have|orbit|conduct|emit)\b|\b(?:can\s+we\s+conclude|logically\s+(?:follow|valid|entail|conclude)|valid\s+conclusion|deduce|deduction|syllogism|contradiction|paradox|logic\s+puzzle|true\s+or\s+false\s+that|definitely\s+(?:true|false|[a-z]+))\b)/i;

const CREATIVE_WRITING_RX =
  /\b(?:write|compose|craft|tell|create|generate)\s+(?:an?\s+|me\s+an?\s+)?(?:original\s+|short\s+|brief\s+|\d+[-\s]*words?\s+)?(?:story|short\s+story|poem|haiku|sonnet|fable|tale|novel|script|dialogue|song|lyrics|narrative|creative\s+(?:story|piece|writing))\b|\b\d+[-\s]*word\s+(?:story|poem|essay|tale)\b/i;

const MEMORY_STATEMENT_RX =
  /^(?:remember\s+(?:these|this|that|our|the|for\s+our\s+conversation)|keep\s+(?:this|these)\s+in\s+mind|for\s+(?:our|this)\s+conversation[,:]?|suppose\s+|given\s+that\s+|note\s+that\s+|set\s+|let\s+[a-z]+\s*=|i\s+have\s+\d+|alice\s+has|bob\s+has)/i;

const GENERAL_CONVERSATION_RX =
  /^(?:i\s+(?:am|'m)\s+(?:learning|studying|reading\s+about|practicing|working\s+on)\s+[a-z\s]+|i\s+feel\s+|i\s+am\s+feeling\s+|i(?:'m|\s+am)\s+(?:tired|stressed|overwhelmed|sad|anxious|happy|excited|bored)|tell\s+me\s+a\s+(?:short\s+clean\s+(?:science\s+)?)?joke|can\s+we\s+chat|let(?:'s|\s+us)\s+chat|chat\s+with\s+me|what\s+did\s+i\s+(?:just\s+)?ask|do\s+you\s+remember\s+my\s+name|my\s+name\s+is\s+|help\s+me\s+think|give\s+me\s+(?:motivation|one\s+sentence\s+of\s+encouragement)|i\s+had\s+a\s+long\s+day)\b/i;

const TEXT_ANALYSIS_RX =
  /^(?:summarize|paraphrase|rewrite|proofread|correct\s+the\s+(?:grammar|spelling)|improve\s+this\s+text|tone\s+of\s+this|extract\s+(?:\d+\s+)?key\s+points)\b/i;

const EDUCATIONAL_RX =
  /^(?:why\s+|how\s+(?:does|do|did|is|are|can|to)|explain\b|teach\s+me|help\s+me\s+understand|walk\s+me\s+through|describe\s+how|describe\s+why)\b/i;

const FACTUAL_RX =
  /^(?:what\s+(?:is|are|was|were)|who\s+(?:is|was|are|were|discovered|invented|founded)|when\s+(?:did|was|were)|where\s+(?:is|are|was|were)|which\s+|define\b|calculate\b|solve\b|value\s+of|formula\s+for|capital\s+of)\b/i;

export function classifyGREIntent(
  prompt: string,
  options: { attachmentCount?: number; hasHistory?: boolean } = {}
): IntentClassification {
  const clean = (prompt || '').trim();
  const lower = clean.toLowerCase();
  const hasMultimodalAttachment = (options.attachmentCount || 0) > 0;
  const hasHistory = Boolean(options.hasHistory);

  const preserveExactFormat = INSTRUCTION_FOLLOWING_RX.test(lower);
  const hasMathIntent = MATH_RX.test(clean) || WORD_MATH_RX.test(clean);
  const hasTranslationIntent = TRANSLATION_RX.test(lower);
  const hasCodingIntent = CODING_RX.test(lower);
  const hasResearchIntent = RESEARCH_RX.test(lower);

  const activeCapabilities = [
    hasMathIntent ? 'math_engine' : null,
    hasTranslationIntent ? 'translation_engine' : null,
    hasCodingIntent ? 'code_engine' : null,
    hasResearchIntent ? 'live_search' : null,
    hasMultimodalAttachment ? 'multimodal_vision_doc' : null
  ].filter(Boolean) as string[];

  const isCompoundRequest =
    !preserveExactFormat &&
    activeCapabilities.length >= 2 &&
    (/\b(and|also|plus|then|after|with)\b/i.test(lower) || hasMultimodalAttachment);

  if (hasMultimodalAttachment) {
    return {
      category: isCompoundRequest ? 'compound_multi_tool' : 'multimodal_analysis',
      requiresKnowledgeRetrieval: hasResearchIntent || /\b(search|verify|sources?|latest)\b/i.test(lower),
      isConversationalDirect: false,
      preserveExactFormat,
      hasMathIntent,
      hasTranslationIntent,
      hasCodingIntent,
      hasResearchIntent,
      hasMultimodalAttachment: true,
      isCompoundRequest,
      recommendedTools: Array.from(new Set(['multimodal_vision_doc', ...activeCapabilities, 'llm_generator']))
    };
  }

  if (!clean || GREETING_RX.test(lower)) {
    return {
      category: 'greeting',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: true,
      preserveExactFormat: false,
      hasMathIntent: false,
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['conversation_memory', 'llm_generator']
    };
  }
  if (SMALL_TALK_RX.test(lower)) {
    return {
      category: 'small_talk',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: true,
      preserveExactFormat: false,
      hasMathIntent: false,
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['conversation_memory', 'llm_generator']
    };
  }
  if (IDENTITY_RX.test(lower)) {
    return {
      category: 'assistant_identity',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: true,
      preserveExactFormat: false,
      hasMathIntent: false,
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['llm_generator']
    };
  }

  if (preserveExactFormat && !hasResearchIntent) {
    return {
      category: 'instruction_following',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: false,
      preserveExactFormat: true,
      hasMathIntent,
      hasTranslationIntent,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['llm_generator']
    };
  }

  if (MEMORY_STATEMENT_RX.test(lower)) {
    return {
      category: 'contextual_followup',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: false,
      preserveExactFormat: false,
      hasMathIntent: false,
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['conversation_memory', 'llm_generator']
    };
  }

  if (isCompoundRequest) {
    return {
      category: 'compound_multi_tool',
      requiresKnowledgeRetrieval: hasResearchIntent || (FACTUAL_RX.test(lower) && !WORD_MATH_RX.test(clean)),
      isConversationalDirect: false,
      preserveExactFormat,
      hasMathIntent,
      hasTranslationIntent,
      hasCodingIntent,
      hasResearchIntent,
      hasMultimodalAttachment: false,
      isCompoundRequest: true,
      recommendedTools: Array.from(new Set([...activeCapabilities, 'llm_generator']))
    };
  }

  if (LOGIC_REASONING_RX.test(lower)) {
    return {
      category: 'logical_reasoning',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: false,
      preserveExactFormat,
      hasMathIntent: false,
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['llm_generator']
    };
  }

  if (hasHistory && /\b(?:each\s+have\s+now|now\b|based\s+on\s+(?:what|that)|from\s+(?:earlier|before|above)|do\s+they|does\s+(?:he|she)|remember)\b/i.test(lower) && !hasResearchIntent) {
    return {
      category: 'contextual_followup',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: false,
      preserveExactFormat,
      hasMathIntent: WORD_MATH_RX.test(clean),
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['conversation_memory', 'llm_generator']
    };
  }

  if (WORD_MATH_RX.test(clean) && !hasTranslationIntent && !hasCodingIntent) {
    return {
      category: 'word_math_problem',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: false,
      preserveExactFormat,
      hasMathIntent: true,
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['math_engine', 'llm_generator']
    };
  }

  if (hasMathIntent && !hasTranslationIntent && !hasCodingIntent) {
    return {
      category: 'math_calculation',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: false,
      preserveExactFormat: false,
      hasMathIntent: true,
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['math_engine']
    };
  }

  if (hasTranslationIntent) {
    return {
      category: 'translation_request',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: false,
      preserveExactFormat,
      hasMathIntent,
      hasTranslationIntent: true,
      hasCodingIntent,
      hasResearchIntent,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['translation_engine', 'llm_generator']
    };
  }

  if (GENERAL_CONVERSATION_RX.test(lower)) {
    return {
      category: 'general_conversation',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: true,
      preserveExactFormat: false,
      hasMathIntent: false,
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['conversation_memory', 'llm_generator']
    };
  }

  if (hasCodingIntent) {
    return {
      category: 'coding_request',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: false,
      preserveExactFormat,
      hasMathIntent,
      hasTranslationIntent: false,
      hasCodingIntent: true,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['code_engine', 'llm_generator']
    };
  }

  if (CREATIVE_WRITING_RX.test(lower)) {
    return {
      category: 'creative_writing',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: false,
      preserveExactFormat,
      hasMathIntent: false,
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['llm_generator']
    };
  }

  if (hasResearchIntent) {
    return {
      category: 'research_request',
      requiresKnowledgeRetrieval: true,
      isConversationalDirect: false,
      preserveExactFormat: false,
      hasMathIntent,
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: true,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['knowledge_base', 'live_search', 'llm_generator']
    };
  }

  if (TEXT_ANALYSIS_RX.test(lower)) {
    return {
      category: 'text_analysis',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: false,
      preserveExactFormat,
      hasMathIntent: false,
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['llm_generator']
    };
  }

  if (EDUCATIONAL_RX.test(lower)) {
    return {
      category: 'educational_question',
      requiresKnowledgeRetrieval: true,
      isConversationalDirect: false,
      preserveExactFormat,
      hasMathIntent,
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['knowledge_base', 'live_search', 'llm_generator']
    };
  }

  if (FACTUAL_RX.test(lower) || /\?$/.test(clean)) {
    return {
      category: 'factual_question',
      requiresKnowledgeRetrieval: true,
      isConversationalDirect: false,
      preserveExactFormat,
      hasMathIntent,
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['knowledge_base', 'live_search', 'llm_generator']
    };
  }

  const wordCount = clean.split(/\s+/).filter(Boolean).length;
  if (
    wordCount <= 5 &&
    !/\d{4}|\b(photosynthesis|gravity|quantum|dna|atom|cell|earth|history|physics|chemistry|biology|math)\b/i.test(
      lower
    )
  ) {
    return {
      category: 'general_conversation',
      requiresKnowledgeRetrieval: false,
      isConversationalDirect: true,
      preserveExactFormat,
      hasMathIntent: false,
      hasTranslationIntent: false,
      hasCodingIntent: false,
      hasResearchIntent: false,
      hasMultimodalAttachment: false,
      isCompoundRequest: false,
      recommendedTools: ['conversation_memory', 'llm_generator']
    };
  }

  return {
    category: 'educational_question',
    requiresKnowledgeRetrieval: true,
    isConversationalDirect: false,
    preserveExactFormat,
    hasMathIntent,
    hasTranslationIntent: false,
    hasCodingIntent: false,
    hasResearchIntent: false,
    hasMultimodalAttachment: false,
    isCompoundRequest: false,
    recommendedTools: ['knowledge_base', 'live_search', 'llm_generator']
  };
}
