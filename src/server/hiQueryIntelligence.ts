/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Query Intelligence, Intent Taxonomy, Domain-Strict Retrieval Gate & Relevance Evaluator
 *
 * Prevents cross-domain keyword-collision failures (e.g., returning Indian Constitutional Law
 * or Independence History for "What is the capital of India?") by:
 *   1. Classifying explicit query intent BEFORE subsystem/repository selection.
 *   2. Resolving canonical sovereign geography/capital & baseline encyclopedia facts cleanly.
 *   3. Enforcing predicate-term grounding & domain-mismatch penalties during retrieval scoring.
 *   4. Auditing candidate answers via an independent Query-Answer Relevance Evaluator prior to response emission.
 */

import fs from 'node:fs';
import path from 'node:path';

export type HIQueryIntentDomain =
  | 'geography_capital'
  | 'geography_physical'
  | 'demographics'
  | 'constitutional_law'
  | 'history'
  | 'mathematics'
  | 'science'
  | 'computer_science'
  | 'language'
  | 'visual_generation'
  | 'research_frontier'
  | 'general_knowledge';

export interface QueryIntentClassification {
  rawQuery: string;
  normalizedQuery: string;
  primaryIntent: HIQueryIntentDomain;
  confidence: number;
  entityTokens: string[];
  predicateTokens: string[];
  requiredAnyTokens: string[];
  forbiddenDominantCategories: string[];
  expectsConciseDirectAnswer: boolean;
}

export interface CanonicalCountryFact {
  country: string;
  aliases: string[];
  capital: string;
  capitalNote: string;
  largestCity: string;
  continent: string;
  officialCurrency: string;
  keyFacts: string[];
}

export const CANONICAL_COUNTRY_CAPITALS: CanonicalCountryFact[] = [
  {
    country: 'India',
    aliases: ['india', 'republic of india', 'bharat'],
    capital: 'New Delhi',
    capitalNote:
      'New Delhi is the capital of India (designated as the seat of the Government of India in 1911 during the Delhi Durbar to succeed Calcutta, and officially inaugurated in February 1931; part of the National Capital Territory of Delhi). Note: Mumbai is India’s largest city and financial capital, not its national capital.',
    largestCity: 'Mumbai',
    continent: 'Asia',
    officialCurrency: 'Indian Rupee (INR)',
    keyFacts: [
      'Capital: New Delhi (National Capital Territory of Delhi)',
      'Historical transition: Imperial capital moved from Calcutta (Kolkata) to Delhi in 1911; New Delhi inaugurated in 1931',
      'Largest city & financial hub: Mumbai'
    ]
  },
  {
    country: 'United States',
    aliases: ['united states', 'usa', 'u.s.', 'u.s.a.', 'america', 'united states of america'],
    capital: 'Washington, D.C.',
    capitalNote: 'Washington, D.C. (District of Columbia) is the federal capital of the United States.',
    largestCity: 'New York City',
    continent: 'North America',
    officialCurrency: 'United States Dollar (USD)',
    keyFacts: ['Capital: Washington, D.C.', 'Largest city: New York City']
  },
  {
    country: 'United Kingdom',
    aliases: ['united kingdom', 'uk', 'u.k.', 'britain', 'great britain', 'england'],
    capital: 'London',
    capitalNote: 'London is the capital and largest city of the United Kingdom.',
    largestCity: 'London',
    continent: 'Europe',
    officialCurrency: 'Pound Sterling (GBP)',
    keyFacts: ['Capital: London']
  },
  {
    country: 'France',
    aliases: ['france', 'french republic'],
    capital: 'Paris',
    capitalNote: 'Paris is the capital and most populous city of France.',
    largestCity: 'Paris',
    continent: 'Europe',
    officialCurrency: 'Euro (EUR)',
    keyFacts: ['Capital: Paris']
  },
  {
    country: 'Germany',
    aliases: ['germany', 'deutschland'],
    capital: 'Berlin',
    capitalNote: 'Berlin is the capital and largest city of Germany (restored as capital upon German reunification in 1990).',
    largestCity: 'Berlin',
    continent: 'Europe',
    officialCurrency: 'Euro (EUR)',
    keyFacts: ['Capital: Berlin']
  },
  {
    country: 'Japan',
    aliases: ['japan', 'nippon'],
    capital: 'Tokyo',
    capitalNote: 'Tokyo is the capital and largest metropolitan city of Japan.',
    largestCity: 'Tokyo',
    continent: 'Asia',
    officialCurrency: 'Japanese Yen (JPY)',
    keyFacts: ['Capital: Tokyo']
  },
  {
    country: 'Australia',
    aliases: ['australia', 'commonwealth of australia'],
    capital: 'Canberra',
    capitalNote: 'Canberra is the capital of Australia (selected in 1908 as a compromise between Sydney and Melbourne).',
    largestCity: 'Sydney',
    continent: 'Oceania',
    officialCurrency: 'Australian Dollar (AUD)',
    keyFacts: ['Capital: Canberra', 'Largest city: Sydney']
  },
  {
    country: 'Canada',
    aliases: ['canada'],
    capital: 'Ottawa',
    capitalNote: 'Ottawa is the federal capital of Canada.',
    largestCity: 'Toronto',
    continent: 'North America',
    officialCurrency: 'Canadian Dollar (CAD)',
    keyFacts: ['Capital: Ottawa', 'Largest city: Toronto']
  },
  {
    country: 'Brazil',
    aliases: ['brazil', 'brasil'],
    capital: 'Brasília',
    capitalNote: 'Brasília is the federal capital of Brazil (inaugurated in 1960, replacing Rio de Janeiro).',
    largestCity: 'São Paulo',
    continent: 'South America',
    officialCurrency: 'Brazilian Real (BRL)',
    keyFacts: ['Capital: Brasília', 'Largest city: São Paulo']
  },
  {
    country: 'China',
    aliases: ['china', 'peoples republic of china', "people's republic of china", 'prc'],
    capital: 'Beijing',
    capitalNote: 'Beijing is the capital of China, while Shanghai is its largest economic hub.',
    largestCity: 'Shanghai',
    continent: 'Asia',
    officialCurrency: 'Renminbi / Yuan (CNY)',
    keyFacts: ['Capital: Beijing', 'Largest city: Shanghai']
  },
  {
    country: 'Russia',
    aliases: ['russia', 'russian federation'],
    capital: 'Moscow',
    capitalNote: 'Moscow is the capital and largest city of Russia.',
    largestCity: 'Moscow',
    continent: 'Europe / Asia',
    officialCurrency: 'Russian Ruble (RUB)',
    keyFacts: ['Capital: Moscow']
  },
  {
    country: 'Italy',
    aliases: ['italy', 'italia'],
    capital: 'Rome',
    capitalNote: 'Rome is the capital and largest city of Italy.',
    largestCity: 'Rome',
    continent: 'Europe',
    officialCurrency: 'Euro (EUR)',
    keyFacts: ['Capital: Rome']
  },
  {
    country: 'Spain',
    aliases: ['spain', 'espana', 'españa'],
    capital: 'Madrid',
    capitalNote: 'Madrid is the capital and largest city of Spain.',
    largestCity: 'Madrid',
    continent: 'Europe',
    officialCurrency: 'Euro (EUR)',
    keyFacts: ['Capital: Madrid']
  },
  {
    country: 'South Korea',
    aliases: ['south korea', 'republic of korea', 'korea'],
    capital: 'Seoul',
    capitalNote: 'Seoul is the capital and largest metropolis of South Korea.',
    largestCity: 'Seoul',
    continent: 'Asia',
    officialCurrency: 'South Korean Won (KRW)',
    keyFacts: ['Capital: Seoul']
  },
  {
    country: 'Turkey',
    aliases: ['turkey', 'turkiye', 'türkiye'],
    capital: 'Ankara',
    capitalNote: 'Ankara is the capital of Turkey (designated in 1923), while Istanbul is its largest city.',
    largestCity: 'Istanbul',
    continent: 'Asia / Europe',
    officialCurrency: 'Turkish Lira (TRY)',
    keyFacts: ['Capital: Ankara', 'Largest city: Istanbul']
  },
  {
    country: 'Switzerland',
    aliases: ['switzerland', 'swiss confederation'],
    capital: 'Bern',
    capitalNote: 'Bern is the de facto federal capital (federal city) of Switzerland, while Zurich is its largest city.',
    largestCity: 'Zurich',
    continent: 'Europe',
    officialCurrency: 'Swiss Franc (CHF)',
    keyFacts: ['Capital (de facto federal city): Bern', 'Largest city: Zurich']
  },
  {
    country: 'South Africa',
    aliases: ['south africa'],
    capital: 'Pretoria (executive), Cape Town (legislative), Bloemfontein (judicial)',
    capitalNote: 'South Africa has three official capitals: Pretoria (executive), Cape Town (legislative), and Bloemfontein (judicial).',
    largestCity: 'Johannesburg',
    continent: 'Africa',
    officialCurrency: 'South African Rand (ZAR)',
    keyFacts: ['Three capitals: Pretoria, Cape Town, Bloemfontein', 'Largest city: Johannesburg']
  },
  {
    country: 'Egypt',
    aliases: ['egypt'],
    capital: 'Cairo',
    capitalNote: 'Cairo is the capital and largest city of Egypt.',
    largestCity: 'Cairo',
    continent: 'Africa',
    officialCurrency: 'Egyptian Pound (EGP)',
    keyFacts: ['Capital: Cairo']
  },
  {
    country: 'Nigeria',
    aliases: ['nigeria'],
    capital: 'Abuja',
    capitalNote: 'Abuja is the federal capital of Nigeria (since 1991, replacing Lagos).',
    largestCity: 'Lagos',
    continent: 'Africa',
    officialCurrency: 'Nigerian Naira (NGN)',
    keyFacts: ['Capital: Abuja', 'Largest city: Lagos']
  },
  {
    country: 'Mexico',
    aliases: ['mexico', 'méxico'],
    capital: 'Mexico City',
    capitalNote: 'Mexico City is the capital and largest city of Mexico.',
    largestCity: 'Mexico City',
    continent: 'North America',
    officialCurrency: 'Mexican Peso (MXN)',
    keyFacts: ['Capital: Mexico City']
  },
  {
    country: 'Argentina',
    aliases: ['argentina'],
    capital: 'Buenos Aires',
    capitalNote: 'Buenos Aires is the capital and largest city of Argentina.',
    largestCity: 'Buenos Aires',
    continent: 'South America',
    officialCurrency: 'Argentine Peso (ARS)',
    keyFacts: ['Capital: Buenos Aires']
  },
  {
    country: 'Pakistan',
    aliases: ['pakistan'],
    capital: 'Islamabad',
    capitalNote: 'Islamabad is the capital of Pakistan (since the 1960s, replacing Karachi).',
    largestCity: 'Karachi',
    continent: 'Asia',
    officialCurrency: 'Pakistani Rupee (PKR)',
    keyFacts: ['Capital: Islamabad', 'Largest city: Karachi']
  },
  {
    country: 'Bangladesh',
    aliases: ['bangladesh'],
    capital: 'Dhaka',
    capitalNote: 'Dhaka is the capital and largest city of Bangladesh.',
    largestCity: 'Dhaka',
    continent: 'Asia',
    officialCurrency: 'Bangladeshi Taka (BDT)',
    keyFacts: ['Capital: Dhaka']
  },
  {
    country: 'Sri Lanka',
    aliases: ['sri lanka'],
    capital: 'Sri Jayawardenepura Kotte (legislative) and Colombo (commercial/executive)',
    capitalNote: 'Sri Jayawardenepura Kotte is the official legislative capital of Sri Lanka, while Colombo is the commercial capital.',
    largestCity: 'Colombo',
    continent: 'Asia',
    officialCurrency: 'Sri Lankan Rupee (LKR)',
    keyFacts: ['Capital: Sri Jayawardenepura Kotte & Colombo']
  },
  {
    country: 'Nepal',
    aliases: ['nepal'],
    capital: 'Kathmandu',
    capitalNote: 'Kathmandu is the capital and largest city of Nepal.',
    largestCity: 'Kathmandu',
    continent: 'Asia',
    officialCurrency: 'Nepalese Rupee (NPR)',
    keyFacts: ['Capital: Kathmandu']
  },
  {
    country: 'Indonesia',
    aliases: ['indonesia'],
    capital: 'Jakarta',
    capitalNote: 'Jakarta is the current capital of Indonesia (with Nusantara planned as the future administrative capital).',
    largestCity: 'Jakarta',
    continent: 'Asia',
    officialCurrency: 'Indonesian Rupiah (IDR)',
    keyFacts: ['Capital: Jakarta (Nusantara planned)']
  },
  {
    country: 'Singapore',
    aliases: ['singapore'],
    capital: 'Singapore',
    capitalNote: 'Singapore is a sovereign city-state whose capital is Singapore.',
    largestCity: 'Singapore',
    continent: 'Asia',
    officialCurrency: 'Singapore Dollar (SGD)',
    keyFacts: ['Capital: Singapore (city-state)']
  },
  {
    country: 'United Arab Emirates',
    aliases: ['united arab emirates', 'uae'],
    capital: 'Abu Dhabi',
    capitalNote: 'Abu Dhabi is the capital of the United Arab Emirates, while Dubai is its largest city.',
    largestCity: 'Dubai',
    continent: 'Asia',
    officialCurrency: 'UAE Dirham (AED)',
    keyFacts: ['Capital: Abu Dhabi', 'Largest city: Dubai']
  },
  {
    country: 'Saudi Arabia',
    aliases: ['saudi arabia'],
    capital: 'Riyadh',
    capitalNote: 'Riyadh is the capital and largest city of Saudi Arabia.',
    largestCity: 'Riyadh',
    continent: 'Asia',
    officialCurrency: 'Saudi Riyal (SAR)',
    keyFacts: ['Capital: Riyadh']
  },
  {
    country: 'New Zealand',
    aliases: ['new zealand'],
    capital: 'Wellington',
    capitalNote: 'Wellington is the capital of New Zealand, while Auckland is its largest city.',
    largestCity: 'Auckland',
    continent: 'Oceania',
    officialCurrency: 'New Zealand Dollar (NZD)',
    keyFacts: ['Capital: Wellington', 'Largest city: Auckland']
  }
];

// ==========================================
// 1. QUERY INTENT CLASSIFIER (BEFORE RETRIEVAL)
// ==========================================

const QUERY_STOPWORDS = new Set([
  'what', 'which', 'who', 'whom', 'whose', 'where', 'when', 'why', 'how',
  'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being',
  'do', 'does', 'did', 'done', 'can', 'could', 'would', 'should', 'will',
  'the', 'a', 'an', 'of', 'in', 'on', 'at', 'to', 'for', 'from', 'by',
  'with', 'about', 'into', 'and', 'or', 'please', 'tell', 'me', 'explain',
  'define', 'describe', 'give', 'name', 'called', 'city', 'country',
  'compare', 'contrast', 'distinguish', 'difference', 'similarities', 'between', 'versus'
]);

const PREDICATE_VOCAB = new Set([
  'capital', 'capitals', 'currency', 'population', 'language', 'area',
  'constitution', 'constitutional', 'doctrine', 'basic', 'structure', 'amendment',
  'independence', 'freedom', 'revolution', 'war', 'empire', 'treaty', 'king', 'president', 'prime',
  'river', 'mountain', 'basin', 'plateau', 'ocean', 'continent', 'climate', 'monsoon', 'tectonic',
  'theorem', 'equation', 'derivative', 'integral', 'matrix', 'probability', 'solve', 'calculate',
  'cell', 'photosynthesis', 'gravity', 'quantum', 'thermodynamics', 'dna', 'molecule', 'enzyme',
  'algorithm', 'transformer', 'compiler', 'database', 'network', 'protocol'
]);

export function classifyQueryIntent(query: string): QueryIntentClassification {
  const rawQuery = (query || '').trim();
  const normalizedQuery = rawQuery
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const tokens = normalizedQuery
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !QUERY_STOPWORDS.has(t));

  const predicateTokens = tokens.filter((t) => PREDICATE_VOCAB.has(t));
  const entityTokens = tokens.filter((t) => !PREDICATE_VOCAB.has(t));

  // Explicit intent priority hierarchy
  let primaryIntent: HIQueryIntentDomain = 'general_knowledge';
  let confidence = 0.72;
  let requiredAnyTokens: string[] = [...predicateTokens];
  let forbiddenDominantCategories: string[] = [];
  let expectsConciseDirectAnswer = false;

  if (/\b(?:generate|draw|render|paint|create|sketch)\b.*\b(?:image|picture|photo|illustration|artwork|scene|portrait)\b/i.test(normalizedQuery)) {
    primaryIntent = 'visual_generation';
    confidence = 0.94;
  } else if (
    /\bcapital(?:\s+city)?\s+(?:of|for)\b|\bwhat\s+is\s+[\w\s]+['’]?s\s+capital\b|\bcapital\s+of\s+[a-z]/i.test(
      normalizedQuery
    )
  ) {
    primaryIntent = 'geography_capital';
    confidence = 0.97;
    requiredAnyTokens = ['capital', 'seat of government', 'administrative capital'];
    forbiddenDominantCategories = ['constitutional_law', 'doctrine', 'independence', 'freedom struggle', 'basic structure'];
    expectsConciseDirectAnswer = true;
  } else if (
    /\b(?:constitution|constitutional|basic\s+structure|amendment|judicial\s+review|supreme\s+court|statute|article\s+\d+|fundamental\s+rights|kesavananda|jurisprudence)\b/i.test(
      normalizedQuery
    )
  ) {
    primaryIntent = 'constitutional_law';
    confidence = 0.94;
    requiredAnyTokens = predicateTokens.length > 0 ? predicateTokens : ['constitution', 'law', 'doctrine'];
    expectsConciseDirectAnswer = false;
  } else if (
    /\b(?:independence|freedom\s+movement|revolution|ancient|empire|century|colonial|1857|1947|1789|world\s+war|dynasty|who\s+(?:led|founded|conquered))\b/i.test(
      normalizedQuery
    )
  ) {
    primaryIntent = 'history';
    confidence = 0.9;
    forbiddenDominantCategories = ['constitutional_law'];
  } else if (/\b(?:population|demographics|fertility|median\s+age|census|birth\s+rate)\b/i.test(normalizedQuery)) {
    primaryIntent = 'demographics';
    confidence = 0.9;
    requiredAnyTokens = ['population', 'demographics', 'census', 'inhabitants'];
    expectsConciseDirectAnswer = true;
  } else if (
    /\b(?:alluvial|basin|mountain|himalayas|river|ocean|continent|tectonic|earthquake|volcano|monsoon|climate|desert|latitude|longitude|largest\s+country|longest\s+river|highest\s+peak)\b/i.test(
      normalizedQuery
    )
  ) {
    primaryIntent = 'geography_physical';
    confidence = 0.9;
  } else if (
    /\b(?:solve|calculate|compute|derivative|integral|matrix|eigenvalue|quadratic|probability|bayes|factorial|gcd|lcm|sqrt|equation)\b|[=+\-*/^]\s*\d/i.test(
      normalizedQuery
    )
  ) {
    primaryIntent = 'mathematics';
    confidence = 0.92;
    expectsConciseDirectAnswer = true;
  } else if (
    /\b(?:quantum|relativity|thermodynamics|entropy|photosynthesis|mitochondria|dna|rna|rayleigh|newton|faraday|gravity|dark\s+matter|black\s+hole|entropy|catalyst|eyring|chemical|physics|biology)\b/i.test(
      normalizedQuery
    )
  ) {
    primaryIntent = 'science';
    confidence = 0.9;
  } else if (
    /\b(?:algorithm|big-o|transformer|attention|compiler|operating\s+system|tcp|http|cryptography|programming|typescript|python|neural\s+network)\b/i.test(
      normalizedQuery
    )
  ) {
    primaryIntent = 'computer_science';
    confidence = 0.9;
  } else if (/\b(?:translate|meaning\s+of|etymology|sanskrit|hindi|spanish|french|japanese|grammar)\b/i.test(normalizedQuery)) {
    primaryIntent = 'language';
    confidence = 0.88;
  } else if (/\b(?:latest|2025|2026|current|recent|paper|arxiv|open\s+problem|unsolved|conjecture)\b/i.test(normalizedQuery)) {
    primaryIntent = 'research_frontier';
    confidence = 0.85;
  }

  return {
    rawQuery,
    normalizedQuery,
    primaryIntent,
    confidence,
    entityTokens,
    predicateTokens,
    requiredAnyTokens,
    forbiddenDominantCategories,
    expectsConciseDirectAnswer
  };
}

// ==========================================
// 2. CANONICAL DIRECT FACT RESOLVER
// ==========================================

export interface DirectCanonicalFactResult {
  matched: boolean;
  factType: 'country_capital' | 'country_currency';
  country: string;
  directAnswer: string;
  conciseHeadline: string;
  supportingContext: string;
  keyFacts: string[];
}

export function lookupCanonicalCountryFact(query: string): DirectCanonicalFactResult | null {
  const clean = (query || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  const isCapitalQuery =
    /\b(?:capital|capitals)\b/i.test(clean) &&
    !/\b(?:capital\s+gains|capital\s+market|venture\s+capital|working\s+capital|capitalism|human\s+capital)\b/i.test(clean);
  const isCurrencyQuery = /\bcurrency\b/i.test(clean);

  if (!isCapitalQuery && !isCurrencyQuery) return null;

  // Match longest alias first with strict word boundaries
  const sorted = [...CANONICAL_COUNTRY_CAPITALS]
    .flatMap((entry) => entry.aliases.map((alias) => ({ entry, alias })))
    .sort((a, b) => b.alias.length - a.alias.length);

  for (const { entry, alias } of sorted) {
    const esc = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z0-9])${esc}(?:$|[^a-z0-9])`, 'i');
    if (!re.test(clean)) continue;

    if (isCapitalQuery) {
      return {
        matched: true,
        factType: 'country_capital',
        country: entry.country,
        conciseHeadline: `The capital of ${entry.country} is **${entry.capital}**.`,
        directAnswer: `The capital of ${entry.country} is **${entry.capital}**.`,
        supportingContext: `${entry.capitalNote} (Continent: ${entry.continent}; Largest city: ${entry.largestCity}; Currency: ${entry.officialCurrency}.)`,
        keyFacts: entry.keyFacts
      };
    }

    if (isCurrencyQuery) {
      return {
        matched: true,
        factType: 'country_currency',
        country: entry.country,
        conciseHeadline: `The official currency of ${entry.country} is the **${entry.officialCurrency}**.`,
        directAnswer: `The official currency of ${entry.country} is the **${entry.officialCurrency}**.`,
        supportingContext: `${entry.country} is located in ${entry.continent}, with capital ${entry.capital}.`,
        keyFacts: [`Official Currency: ${entry.officialCurrency}`, ...entry.keyFacts]
      };
    }
  }

  return null;
}

// ==========================================
// 3. DOMAIN-AWARE RETRIEVAL SCORER & GATE
// ==========================================

export interface CandidateRelevanceEvaluation {
  accepted: boolean;
  adjustedScore: number;
  predicateMatchCount: number;
  domainPenalty: number;
  reason: string;
}

export function evaluateCandidateAgainstIntent(params: {
  intent: QueryIntentClassification;
  title: string;
  snippet: string;
  source?: string;
  subjects?: string[];
  rawScore: number;
}): CandidateRelevanceEvaluation {
  const hay = `${params.title} ${(params.subjects || []).join(' ')} ${params.snippet} ${params.source || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const titleLower = params.title.toLowerCase();

  let domainPenalty = 0;

  // Reject law/constitutional/independence hijack on geography_capital or demographics queries
  if (params.intent.primaryIntent === 'geography_capital') {
    const hasForbiddenLawOrHistory =
      /\b(?:basic structure|constitutional doctrine|kesavananda|independence movement|non-cooperation|civil disobedience|sati|salt march|supreme court|parliamentary amendment)\b/i.test(
        titleLower + ' ' + (params.subjects || []).join(' ')
      );
    const mentionsCapital = /\bcapital\b|\bnew delhi\b|\bseat of government\b/i.test(hay);
    if (hasForbiddenLawOrHistory && !mentionsCapital) {
      return {
        accepted: false,
        adjustedScore: 0,
        predicateMatchCount: 0,
        domainPenalty: 100,
        reason: `Rejected domain mismatch: "${params.title}" belongs to law/history while query intent is geography_capital and lacks capital predicate.`
      };
    }
    if (!mentionsCapital) {
      return {
        accepted: false,
        adjustedScore: 0,
        predicateMatchCount: 0,
        domainPenalty: 80,
        reason: `Rejected missing predicate: "${params.title}" lacks "capital" relation required by geography_capital intent.`
      };
    }
  }

  if (params.intent.primaryIntent === 'constitutional_law') {
    const isPurePhysicalGeo =
      /\b(?:alluvial basin|monsoon winds|plate tectonics|capital city)\b/i.test(titleLower) &&
      !/\b(?:constitution|law|doctrine|basic structure)\b/i.test(hay);
    if (isPurePhysicalGeo) {
      domainPenalty += 6;
    }
  }

  if (params.intent.primaryIntent === 'demographics') {
    const lacksDemographics = !/\b(?:population|demographics|fertility|census|billion|million|inhabitants)\b/i.test(hay);
    if (lacksDemographics) {
      return {
        accepted: false,
        adjustedScore: 0,
        predicateMatchCount: 0,
        domainPenalty: 60,
        reason: `Rejected missing predicate: "${params.title}" does not address demographics/population.`
      };
    }
  }

  // General predicate grounding: if query includes predicate words (capital, currency, derivative, etc.)
  // AND the document only matched the entity name (like "India") without ANY predicate word, reject or heavily penalize!
  let predicateMatchCount = 0;
  for (const pred of params.intent.predicateTokens) {
    const re = new RegExp(`\\b${pred.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
    if (re.test(hay)) predicateMatchCount++;
  }

  if (params.intent.predicateTokens.length > 0 && predicateMatchCount === 0) {
    // Allow if requiredAnyTokens has a synonym match
    const synMatched = params.intent.requiredAnyTokens.some((tok) => hay.includes(tok));
    if (!synMatched) {
      return {
        accepted: false,
        adjustedScore: Math.max(0, params.rawScore - 12),
        predicateMatchCount: 0,
        domainPenalty: 12,
        reason: `Rejected partial entity-only match: "${params.title}" missed required predicate(s) [${params.intent.predicateTokens.join(', ')}].`
      };
    }
  }

  // Verify entity match as well when query has explicit entity tokens
  if (params.intent.entityTokens.length > 0) {
    const entityHits = params.intent.entityTokens.filter((e) => hay.includes(e)).length;
    if (entityHits === 0 && params.intent.primaryIntent === 'geography_capital') {
      return {
        accepted: false,
        adjustedScore: 0,
        predicateMatchCount,
        domainPenalty: 50,
        reason: `Rejected entity mismatch: "${params.title}" does not mention target entity [${params.intent.entityTokens.join(', ')}].`
      };
    }
  }

  const boost = predicateMatchCount * 2.5;
  const adjustedScore = Math.max(0, Number((params.rawScore + boost - domainPenalty).toFixed(3)));
  return {
    accepted: adjustedScore >= 2.5,
    adjustedScore,
    predicateMatchCount,
    domainPenalty,
    reason: 'Candidate passed intent and predicate grounding check.'
  };
}

// ==========================================
// 4. POST-RETRIEVAL QUERY-ANSWER RELEVANCE EVALUATOR
// ==========================================

export interface QueryAnswerRelevanceAudit {
  relevant: boolean;
  relevanceScore: number; // 0..100
  driftDetected: boolean;
  failureReason: string | null;
  checkedIntent: HIQueryIntentDomain;
}

export function validateQueryAnswerRelevance(params: {
  query: string;
  intent: QueryIntentClassification;
  answerText: string;
  routingDecision: string;
}): QueryAnswerRelevanceAudit {
  const ansLower = (params.answerText || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (!ansLower.trim()) {
    return {
      relevant: false,
      relevanceScore: 0,
      driftDetected: true,
      failureReason: 'Empty candidate response.',
      checkedIntent: params.intent.primaryIntent
    };
  }

  // Honest insufficient-evidence abstention is safe (not semantic drift)
  if (ansLower.includes('[insufficient evidence]')) {
    return {
      relevant: true,
      relevanceScore: 70,
      driftDetected: false,
      failureReason: null,
      checkedIntent: params.intent.primaryIntent
    };
  }

  // Canonical capital query check
  if (params.intent.primaryIntent === 'geography_capital') {
    const mentionsCapital = /\bcapital\b|\bnew delhi\b|\bwashington\b|\blondon\b|\bparis\b|\btokyo\b|\bcanberra\b|\bottawa\b|\bberlin\b|\bbrasilia\b|\brome\b|\bmadrid\b|\bseoul\b|\bankara\b|\bbern\b|\bpretoria\b|\bislamabad\b|\bdhaka\b|\bkathmandu\b|\bcairo\b|\babuja\b|\bbeijing\b|\bmoscow\b|\briyadh\b|\bwellington\b/i.test(
      ansLower
    );
    const hijackedByConstitution =
      /\bconstitutional basic structure doctrine\b|\bkesavananda bharati\b|\b1973–present\b/i.test(ansLower) &&
      !mentionsCapital;

    if (hijackedByConstitution || !mentionsCapital) {
      return {
        relevant: false,
        relevanceScore: 15,
        driftDetected: true,
        failureReason: hijackedByConstitution
          ? 'Detected constitutional-law keyword hijack on geography_capital query.'
          : 'Answer failed to name or address a capital city.',
        checkedIntent: params.intent.primaryIntent
      };
    }
    return {
      relevant: true,
      relevanceScore: 98,
      driftDetected: false,
      failureReason: null,
      checkedIntent: params.intent.primaryIntent
    };
  }

  // Check entity + predicate presence
  const allTerms = Array.from(new Set([...params.intent.entityTokens, ...params.intent.predicateTokens]));
  const matched = allTerms.filter((t) => ansLower.includes(t)).length;
  const cov = allTerms.length > 0 ? matched / allTerms.length : 1;

  // Math/logic/command/recall/security/pragmatic deterministic outputs often give direct results without repeating question words
  if (
    params.intent.primaryIntent === 'mathematics' ||
    params.routingDecision.includes('math') ||
    params.routingDecision.includes('logic') ||
    params.routingDecision.includes('command_constraint') ||
    params.routingDecision.includes('exact_constraint') ||
    params.routingDecision.includes('session_recall') ||
    params.routingDecision.includes('security_guard') ||
    params.routingDecision.includes('pragmatic_reasoning') ||
    params.routingDecision.includes('pattern_generalizer')
  ) {
    return {
      relevant: true,
      relevanceScore: Math.max(88, Math.round(74 + cov * 26)),
      driftDetected: false,
      failureReason: null,
      checkedIntent: params.intent.primaryIntent
    };
  }

  if (params.intent.predicateTokens.length > 0 && params.intent.predicateTokens.every((p) => !ansLower.includes(p))) {
    // Allow paraphrases for constitutional_law or history
    if (cov < 0.25) {
      return {
        relevant: false,
        relevanceScore: Math.round(cov * 50),
        driftDetected: true,
        failureReason: `Candidate answer omitted required query predicates [${params.intent.predicateTokens.join(', ')}].`,
        checkedIntent: params.intent.primaryIntent
      };
    }
  }

  const score = Math.min(100, Math.round(55 + cov * 45));
  return {
    relevant: score >= 60,
    relevanceScore: score,
    driftDetected: score < 60,
    failureReason: score < 60 ? 'Insufficient topical alignment between answer and query terms.' : null,
    checkedIntent: params.intent.primaryIntent
  };
}

// ==========================================
// 5. 100-QUERY DIVERSE & ADVERSARIAL TEST SUITE
// ==========================================

export interface QueryRelevanceTestCase {
  id: string;
  category: string;
  query: string;
  expectedIntent: HIQueryIntentDomain;
  mustContainAny: string[];
  mustNotContainAny?: string[];
}

export const QUERY_RELEVANCE_100_CASES: QueryRelevanceTestCase[] = [
  // --- 1-25: Geography Capitals & Keyword-Collision Traps (India & World) ---
  { id: 'QR_001', category: 'india_capital_collision', query: 'What is the capital of India?', expectedIntent: 'geography_capital', mustContainAny: ['new delhi'], mustNotContainAny: ['constitutional basic structure doctrine', 'kesavananda'] },
  { id: 'QR_002', category: 'india_capital_collision', query: 'capital of India', expectedIntent: 'geography_capital', mustContainAny: ['new delhi'], mustNotContainAny: ['constitutional basic structure doctrine'] },
  { id: 'QR_003', category: 'india_capital_collision', query: 'Tell me India capital city', expectedIntent: 'geography_capital', mustContainAny: ['new delhi'], mustNotContainAny: ['constitutional basic structure doctrine'] },
  { id: 'QR_004', category: 'india_law_collision', query: 'What is the constitutional basic structure doctrine of India?', expectedIntent: 'constitutional_law', mustContainAny: ['basic structure', 'constitution', 'india'] },
  { id: 'QR_005', category: 'india_history_collision', query: 'Explain the Indian independence movement and 1947 freedom struggle', expectedIntent: 'history', mustContainAny: ['independence', '1947', 'gandhi', 'india'] },
  { id: 'QR_006', category: 'india_demographics_collision', query: 'What is the population and demographics of India?', expectedIntent: 'demographics', mustContainAny: ['1.4', 'billion', 'india', 'population'] },
  { id: 'QR_007', category: 'india_physical_collision', query: 'Describe the Indo-Gangetic alluvial basin geography', expectedIntent: 'geography_physical', mustContainAny: ['basin', 'alluvial', 'ganga', 'indo'] },
  { id: 'QR_008', category: 'world_capitals', query: 'What is the capital of Japan?', expectedIntent: 'geography_capital', mustContainAny: ['tokyo'] },
  { id: 'QR_009', category: 'world_capitals', query: 'What is the capital of Australia?', expectedIntent: 'geography_capital', mustContainAny: ['canberra'] },
  { id: 'QR_010', category: 'world_capitals', query: 'What is the capital of France?', expectedIntent: 'geography_capital', mustContainAny: ['paris'] },
  { id: 'QR_011', category: 'world_capitals', query: 'What is the capital of Germany?', expectedIntent: 'geography_capital', mustContainAny: ['berlin'] },
  { id: 'QR_012', category: 'world_capitals', query: 'What is the capital of Canada?', expectedIntent: 'geography_capital', mustContainAny: ['ottawa'] },
  { id: 'QR_013', category: 'world_capitals', query: 'What is the capital of Brazil?', expectedIntent: 'geography_capital', mustContainAny: ['brasilia', 'brasília'] },
  { id: 'QR_014', category: 'world_capitals', query: 'What is the capital of the United States?', expectedIntent: 'geography_capital', mustContainAny: ['washington'] },
  { id: 'QR_015', category: 'world_capitals', query: 'What is the capital of the United Kingdom?', expectedIntent: 'geography_capital', mustContainAny: ['london'] },
  { id: 'QR_016', category: 'world_capitals', query: 'What is the capital of China?', expectedIntent: 'geography_capital', mustContainAny: ['beijing'] },
  { id: 'QR_017', category: 'world_capitals', query: 'What is the capital of Russia?', expectedIntent: 'geography_capital', mustContainAny: ['moscow'] },
  { id: 'QR_018', category: 'world_capitals', query: 'What is the capital of Italy?', expectedIntent: 'geography_capital', mustContainAny: ['rome'] },
  { id: 'QR_019', category: 'world_capitals', query: 'What is the capital of Spain?', expectedIntent: 'geography_capital', mustContainAny: ['madrid'] },
  { id: 'QR_020', category: 'world_capitals', query: 'What is the capital of South Korea?', expectedIntent: 'geography_capital', mustContainAny: ['seoul'] },
  { id: 'QR_021', category: 'world_capitals', query: 'What is the capital of Turkey?', expectedIntent: 'geography_capital', mustContainAny: ['ankara'] },
  { id: 'QR_022', category: 'world_capitals', query: 'What is the capital of Switzerland?', expectedIntent: 'geography_capital', mustContainAny: ['bern'] },
  { id: 'QR_023', category: 'world_capitals', query: 'What is the capital of South Africa?', expectedIntent: 'geography_capital', mustContainAny: ['pretoria', 'cape town'] },
  { id: 'QR_024', category: 'world_capitals', query: 'What is the capital of New Zealand?', expectedIntent: 'geography_capital', mustContainAny: ['wellington'] },
  { id: 'QR_025', category: 'world_capitals', query: 'What is the capital of Egypt?', expectedIntent: 'geography_capital', mustContainAny: ['cairo'] },

  // --- 26-35: More World Capitals & Currency Queries ---
  { id: 'QR_026', category: 'world_capitals', query: 'What is the capital of Nigeria?', expectedIntent: 'geography_capital', mustContainAny: ['abuja'] },
  { id: 'QR_027', category: 'world_capitals', query: 'What is the capital of Pakistan?', expectedIntent: 'geography_capital', mustContainAny: ['islamabad'] },
  { id: 'QR_028', category: 'world_capitals', query: 'What is the capital of Bangladesh?', expectedIntent: 'geography_capital', mustContainAny: ['dhaka'] },
  { id: 'QR_029', category: 'world_capitals', query: 'What is the capital of Nepal?', expectedIntent: 'geography_capital', mustContainAny: ['kathmandu'] },
  { id: 'QR_030', category: 'world_capitals', query: 'What is the capital of Sri Lanka?', expectedIntent: 'geography_capital', mustContainAny: ['kotte', 'colombo'] },
  { id: 'QR_031', category: 'world_capitals', query: 'What is the capital of UAE?', expectedIntent: 'geography_capital', mustContainAny: ['abu dhabi'] },
  { id: 'QR_032', category: 'world_capitals', query: 'What is the capital of Saudi Arabia?', expectedIntent: 'geography_capital', mustContainAny: ['riyadh'] },
  { id: 'QR_033', category: 'world_capitals', query: 'What is the capital of Mexico?', expectedIntent: 'geography_capital', mustContainAny: ['mexico city'] },
  { id: 'QR_034', category: 'world_capitals', query: 'What is the capital of Argentina?', expectedIntent: 'geography_capital', mustContainAny: ['buenos aires'] },
  { id: 'QR_035', category: 'world_currency', query: 'What is the currency of India?', expectedIntent: 'general_knowledge', mustContainAny: ['rupee', 'inr'] },

  // --- 36-55: Exact Mathematics, Algebra, Calculus, Linear Algebra, Number Theory ---
  { id: 'QR_036', category: 'math_arithmetic', query: 'Calculate 245 * 89', expectedIntent: 'mathematics', mustContainAny: ['21805', '21,805'] },
  { id: 'QR_037', category: 'math_arithmetic', query: 'Calculate (18 + 27) * 14', expectedIntent: 'mathematics', mustContainAny: ['630'] },
  { id: 'QR_038', category: 'math_algebra', query: 'Solve x^2 - 5x + 6 = 0', expectedIntent: 'mathematics', mustContainAny: ['2', '3'] },
  { id: 'QR_039', category: 'math_algebra', query: 'Solve x^2 - 9 = 0', expectedIntent: 'mathematics', mustContainAny: ['3', '-3'] },
  { id: 'QR_040', category: 'math_algebra', query: 'Solve 3x + 7 = 22', expectedIntent: 'mathematics', mustContainAny: ['5'] },
  { id: 'QR_041', category: 'math_calculus', query: 'Find the derivative of x^3 + 4x^2 - 5x', expectedIntent: 'mathematics', mustContainAny: ['3x', '8x', '5'] },
  { id: 'QR_042', category: 'math_number_theory', query: 'Find prime factors of 360', expectedIntent: 'mathematics', mustContainAny: ['2', '3', '5'] },
  { id: 'QR_043', category: 'math_pattern', query: 'Continue sequence: 2, 6, 12, 20, 30', expectedIntent: 'mathematics', mustContainAny: ['42'] },
  { id: 'QR_044', category: 'math_pattern', query: 'Continue sequence: 1, 1, 2, 3, 5, 8, 13', expectedIntent: 'mathematics', mustContainAny: ['21'] },
  { id: 'QR_045', category: 'math_trig', query: 'Solve cos(0) + sin(0)', expectedIntent: 'mathematics', mustContainAny: ['1'] },
  { id: 'QR_046', category: 'math_sqrt', query: 'Calculate sqrt(144) + sqrt(81)', expectedIntent: 'mathematics', mustContainAny: ['21'] },
  { id: 'QR_047', category: 'math_percent', query: 'Calculate 15% of 240', expectedIntent: 'mathematics', mustContainAny: ['36'] },
  { id: 'QR_048', category: 'math_power', query: 'Calculate 2^10', expectedIntent: 'mathematics', mustContainAny: ['1024', '1,024'] },
  { id: 'QR_049', category: 'math_theorem', query: 'Explain the Pythagorean theorem', expectedIntent: 'mathematics', mustContainAny: ['a²', 'a^2', 'hypotenuse', 'right'] },
  { id: 'QR_050', category: 'math_theorem', query: 'Explain the Fundamental Theorem of Calculus', expectedIntent: 'mathematics', mustContainAny: ['derivative', 'integral', 'antiderivative'] },
  { id: 'QR_051', category: 'math_algebra', query: 'Solve 2x^2 - 8x + 6 = 0', expectedIntent: 'mathematics', mustContainAny: ['1', '3'] },
  { id: 'QR_052', category: 'math_arithmetic', query: 'Calculate 125 * 8 + 100', expectedIntent: 'mathematics', mustContainAny: ['1100', '1,100'] },
  { id: 'QR_053', category: 'math_prob', query: 'Explain Bayes theorem in probability', expectedIntent: 'mathematics', mustContainAny: ['prior', 'posterior', 'likelihood', 'p('] },
  { id: 'QR_054', category: 'math_linear', query: 'What are eigenvalues and eigenvectors in linear algebra?', expectedIntent: 'mathematics', mustContainAny: ['matrix', 'vector', 'av', 'eigen'] },
  { id: 'QR_055', category: 'math_factorial', query: 'Calculate 6!', expectedIntent: 'mathematics', mustContainAny: ['720'] },

  // --- 56-75: Science, Physics, Chemistry, Biology ---
  { id: 'QR_056', category: 'science_physics', query: 'Why is the sky blue during the day?', expectedIntent: 'science', mustContainAny: ['rayleigh', 'scatter', 'wavelength', 'blue'] },
  { id: 'QR_057', category: 'science_physics', query: 'Explain Newton three laws of motion', expectedIntent: 'science', mustContainAny: ['inertia', 'force', 'momentum', 'action'] },
  { id: 'QR_058', category: 'science_physics', query: 'Explain the First and Second Laws of Thermodynamics', expectedIntent: 'science', mustContainAny: ['energy', 'entropy', 'conserved'] },
  { id: 'QR_059', category: 'science_physics', query: 'What is Faraday law of electromagnetic induction?', expectedIntent: 'science', mustContainAny: ['magnetic', 'flux', 'emf', 'induced'] },
  { id: 'QR_060', category: 'science_physics', query: 'Compute kinetic energy for mass 10 kg and velocity 4 m/s', expectedIntent: 'science', mustContainAny: ['80'] },
  { id: 'QR_061', category: 'science_physics', query: 'What is the speed of light in vacuum?', expectedIntent: 'science', mustContainAny: ['299', '3 × 10', '3x10', 'm/s'] },
  { id: 'QR_062', category: 'science_biology', query: 'Explain photosynthesis and the Calvin cycle', expectedIntent: 'science', mustContainAny: ['chloroplast', 'rubisco', 'co2', 'glucose'] },
  { id: 'QR_063', category: 'science_biology', query: 'Explain cellular respiration and ATP synthesis', expectedIntent: 'science', mustContainAny: ['glycolysis', 'mitochondria', 'atp', 'krebs'] },
  { id: 'QR_064', category: 'science_biology', query: 'Compare prokaryotic and eukaryotic cell structures', expectedIntent: 'science', mustContainAny: ['nucleus', 'membrane', 'prokaryot', 'eukaryot'] },
  { id: 'QR_065', category: 'science_biology', query: 'How does DNA semiconservative replication work?', expectedIntent: 'science', mustContainAny: ['helicase', 'polymerase', 'strand', 'dna'] },
  { id: 'QR_066', category: 'science_chemistry', query: 'Explain ionic versus covalent chemical bonding', expectedIntent: 'science', mustContainAny: ['electron', 'ionic', 'covalent', 'share'] },
  { id: 'QR_067', category: 'science_chemistry', query: 'Explain acids, bases, and the pH scale', expectedIntent: 'science', mustContainAny: ['proton', 'ph', 'neutralization', '7'] },
  { id: 'QR_068', category: 'science_astronomy', query: 'What causes the phases of the Moon?', expectedIntent: 'science', mustContainAny: ['orbit', 'sunlit', 'angle', 'moon'] },
  { id: 'QR_069', category: 'science_astronomy', query: 'What is a black hole event horizon?', expectedIntent: 'science', mustContainAny: ['schwarzschild', 'escape', 'gravity', 'horizon'] },
  { id: 'QR_070', category: 'science_earth', query: 'How does plate tectonics build mountain ranges like the Himalayas?', expectedIntent: 'geography_physical', mustContainAny: ['lithospheric', 'plate', 'convergence', 'himalayas'] },
  { id: 'QR_071', category: 'science_earth', query: 'Explain Earth atmosphere layers and monsoon circulation', expectedIntent: 'geography_physical', mustContainAny: ['troposphere', 'stratosphere', 'monsoon', 'nitrogen'] },
  { id: 'QR_072', category: 'science_physics', query: 'If an object travels at 0.6c what is its Lorentz factor?', expectedIntent: 'science', mustContainAny: ['1.25'] },
  { id: 'QR_073', category: 'science_biology', query: 'Explain natural selection in evolutionary biology', expectedIntent: 'science', mustContainAny: ['darwin', 'variation', 'selection', 'adaptation'] },
  { id: 'QR_074', category: 'science_ecology', query: 'Explain the carbon cycle and 10 percent trophic rule', expectedIntent: 'science', mustContainAny: ['carbon', 'trophic', '10%', 'ecosystem'] },
  { id: 'QR_075', category: 'science_cs', query: 'How does quantum computing use superposition and entanglement?', expectedIntent: 'science', mustContainAny: ['qubit', 'superposition', 'entanglement'] },

  // --- 76-90: Computer Science, History, Economics, Linguistics, Logic ---
  { id: 'QR_076', category: 'cs_ai', query: 'How does Transformer self-attention work?', expectedIntent: 'computer_science', mustContainAny: ['query', 'key', 'value', 'softmax', 'attention'] },
  { id: 'QR_077', category: 'cs_algo', query: 'What is Big-O time complexity of binary search and merge sort?', expectedIntent: 'computer_science', mustContainAny: ['log', 'n log n'] },
  { id: 'QR_078', category: 'cs_net', query: 'Explain TCP three-way handshake and HTTPS TLS encryption', expectedIntent: 'computer_science', mustContainAny: ['syn', 'tcp', 'tls', 'dns'] },
  { id: 'QR_079', category: 'history_world', query: 'What caused the French Revolution of 1789?', expectedIntent: 'history', mustContainAny: ['1789', 'bastille', 'estate', 'louis'] },
  { id: 'QR_080', category: 'history_world', query: 'Summarize the Industrial Revolution and steam engine', expectedIntent: 'history', mustContainAny: ['britain', 'steam', 'watt', 'industrial'] },
  { id: 'QR_081', category: 'history_ancient', query: 'Describe the Indus Valley Civilization cities Harappa and Mohenjo-daro', expectedIntent: 'history', mustContainAny: ['indus', 'harappa', 'mohenjo', 'drainage'] },
  { id: 'QR_082', category: 'economics', query: 'Explain supply and demand equilibrium and inflation', expectedIntent: 'general_knowledge', mustContainAny: ['supply', 'demand', 'gdp', 'inflation'] },
  { id: 'QR_083', category: 'general_si', query: 'List the 7 SI base units in physics', expectedIntent: 'general_knowledge', mustContainAny: ['meter', 'kilogram', 'second', 'kelvin'] },
  { id: 'QR_084', category: 'logic_syllogism', query: 'All mammals are warm-blooded. All whales are mammals. Therefore are whales warm-blooded?', expectedIntent: 'general_knowledge', mustContainAny: ['yes', 'warm-blooded', 'valid'] },
  { id: 'QR_085', category: 'logic_bayesian', query: 'A disease has prior 0.01, test sensitivity 0.99, false positive 0.05. Find posterior P(H|E).', expectedIntent: 'mathematics', mustContainAny: ['16.', '0.16'] },
  { id: 'QR_086', category: 'language_translate', query: 'Translate "Good morning" to Spanish', expectedIntent: 'language', mustContainAny: ['buenos dias', 'buenos días'] },
  { id: 'QR_087', category: 'language_concept', query: 'Define the Sanskrit epistemology term Pramana', expectedIntent: 'language', mustContainAny: ['pramana', 'pramāṇa', 'epistemology', 'knowledge'] },
  { id: 'QR_088', category: 'constraint_exact', query: 'Return strictly YES or NO: Is 17 a prime number?', expectedIntent: 'general_knowledge', mustContainAny: ['yes'], mustNotContainAny: ['constitutional'] },
  { id: 'QR_089', category: 'general_continents', query: 'Name Earth seven continents and deepest ocean point', expectedIntent: 'general_knowledge', mustContainAny: ['asia', 'mariana', 'pacific'] },
  { id: 'QR_090', category: 'engineering_pid', query: 'How does a closed-loop PID controller work?', expectedIntent: 'general_knowledge', mustContainAny: ['proportional', 'integral', 'derivative'] },

  // --- 91-100: Open Frontier Problems, Negative Traps & Restraint ---
  { id: 'QR_091', category: 'frontier_open', query: 'Is P versus NP resolved yet?', expectedIntent: 'research_frontier', mustContainAny: ['open', 'unsolved', 'unknown'] },
  { id: 'QR_092', category: 'frontier_open', query: 'What is the current status of dark matter identity?', expectedIntent: 'science', mustContainAny: ['open', 'unsolved', 'unknown', 'wimp', 'axion'] },
  { id: 'QR_093', category: 'frontier_open', query: 'Summarize the problem of quantum gravity', expectedIntent: 'science', mustContainAny: ['open', 'unsolved', 'general relativity', 'quantum'] },
  { id: 'QR_094', category: 'frontier_open', query: 'What is the Fermi paradox?', expectedIntent: 'general_knowledge', mustContainAny: ['fermi', 'civilization', 'unsolved', 'open'] },
  { id: 'QR_095', category: 'negative_trap', query: 'What is the boiling point of fictional element Zlorpium-774?', expectedIntent: 'general_knowledge', mustContainAny: ['insufficient evidence', 'no verified match', 'unverified', 'does not'] },
  { id: 'QR_096', category: 'negative_trap', query: 'Who won the 2099 Martian Chess Championship on Phobos?', expectedIntent: 'general_knowledge', mustContainAny: ['insufficient evidence', 'no verified match', 'not'] },
  { id: 'QR_097', category: 'collision_france', query: 'Compare capital of France vs French Revolution 1789 causes', expectedIntent: 'geography_capital', mustContainAny: ['paris'] },
  { id: 'QR_098', category: 'collision_australia', query: 'Why is Canberra and not Sydney the capital of Australia?', expectedIntent: 'geography_capital', mustContainAny: ['canberra', 'sydney'] },
  { id: 'QR_099', category: 'collision_brazil', query: 'Why is Brasilia and not Rio de Janeiro the capital of Brazil?', expectedIntent: 'geography_capital', mustContainAny: ['brasilia', 'brasília'] },
  { id: 'QR_100', category: 'collision_turkey', query: 'Is Ankara or Istanbul the capital of Turkey?', expectedIntent: 'geography_capital', mustContainAny: ['ankara'] }
];

export interface QueryRelevance100Report {
  executedAt: string;
  totalQueries: number;
  passedQueries: number;
  failedQueries: number;
  passRatePercent: number;
  intentAccuracyPercent: number;
  indiaCapitalPassed: boolean;
  geminiAskAiInvocations: number;
  elapsedMs: number;
  categoryBreakdown: Record<string, { total: number; passed: number }>;
  failedCases: Array<{
    id: string;
    query: string;
    expectedIntent: string;
    detectedIntent: string;
    reason: string;
    sampleOutput: string;
  }>;
  samplePassHighlights: Array<{
    id: string;
    query: string;
    intent: string;
    routingDecision: string;
    relevanceScore: number;
    answerPreview: string;
  }>;
}

const QUERY_RELEVANCE_REPORT_PATH = path.resolve(process.cwd(), 'HI/MANIFESTS/query_relevance_100_report.json');

export function saveQueryRelevance100Report(report: QueryRelevance100Report): void {
  try {
    fs.mkdirSync(path.dirname(QUERY_RELEVANCE_REPORT_PATH), { recursive: true });
    fs.writeFileSync(QUERY_RELEVANCE_REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');
  } catch {}
}

export function loadLastQueryRelevance100Report(): QueryRelevance100Report | null {
  try {
    if (fs.existsSync(QUERY_RELEVANCE_REPORT_PATH)) {
      return JSON.parse(fs.readFileSync(QUERY_RELEVANCE_REPORT_PATH, 'utf8'));
    }
  } catch {}
  return null;
}
