/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Languages — Independent Gemini-Free Multilingual Lexicon, Translation & Writing Evaluation Service
 *
 * Strictly zero external LLM APIs (@google/genai, Gemini, OpenAI).
 * Uses:
 *   1. Verified 10-language bidirectional phrase & core-vocabulary lexicon
 *      (English, Hindi, Gujarati, Spanish, French, German, Japanese, Portuguese, Arabic, Chinese)
 *   2. Unicode script language detection + compositional token lookup for short phrases
 *   3. Honest out-of-vocabulary disclosure (never echoes untranslated source text as fake translation)
 *   4. Deterministic Levenshtein + token-overlap learner writing evaluator
 */

import { levenshteinDistance } from '../engine/nlp/tokenizer';
import { EngineDiagnosticError } from './unifiedModelClient';

export interface SupportedLanguageInfo {
  code: string;
  name: string;
  native: string;
  scriptNote: string;
  rtl?: boolean;
}

export const TRANSLATION_LANGUAGES: SupportedLanguageInfo[] = [
  { code: 'en', name: 'English', native: 'English', scriptNote: 'Latin script' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', scriptNote: 'Devanagari script' },
  { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી', scriptNote: 'Gujarati script' },
  { code: 'es', name: 'Spanish', native: 'Español', scriptNote: 'Latin script' },
  { code: 'fr', name: 'French', native: 'Français', scriptNote: 'Latin script' },
  { code: 'de', name: 'German', native: 'Deutsch', scriptNote: 'Latin script' },
  { code: 'ja', name: 'Japanese', native: '日本語', scriptNote: 'Kana & Kanji' },
  { code: 'pt', name: 'Portuguese', native: 'Português', scriptNote: 'Latin script' },
  { code: 'ar', name: 'Arabic', native: 'العربية', scriptNote: 'Arabic script', rtl: true },
  { code: 'zh', name: 'Chinese', native: '中文', scriptNote: 'Mandarin Hanzi' }
];

export class TranslationServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 502, code = 'TRANSLATION_FAILED') {
    super(message);
    this.name = 'TranslationServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function resolveLanguageMeta(input: string): SupportedLanguageInfo | null {
  const q = (input || '').trim().toLowerCase();
  if (!q || q === 'auto') return null;
  return (
    TRANSLATION_LANGUAGES.find(
      (l) =>
        l.code.toLowerCase() === q ||
        l.name.toLowerCase() === q ||
        l.native.toLowerCase() === q
    ) || null
  );
}

/**
 * Deterministic Unicode script heuristic to assist source language detection.
 */
export function detectScriptLanguageHint(text: string): string | null {
  const sample = (text || '').trim();
  if (!sample) return null;
  if (/[\u0A80-\u0AFF]/.test(sample)) return 'gu'; // Gujarati
  if (/[\u0900-\u097F]/.test(sample)) return 'hi'; // Devanagari (Hindi)
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(sample)) return 'ja'; // Hiragana / Katakana
  if (/[\u4E00-\u9FFF]/.test(sample)) return 'zh'; // Hanzi
  if (/[\u0600-\u06FF]/.test(sample)) return 'ar'; // Arabic
  return null;
}

export interface TranslationResult {
  sourceText: string;
  detectedSourceCode: string;
  detectedSourceName: string;
  targetCode: string;
  targetName: string;
  translatedText: string;
  romanization: string;
  grammarNote: string;
  examples: string[];
  model: string;
  cached: boolean;
}

type LangCode = 'en' | 'hi' | 'gu' | 'es' | 'fr' | 'de' | 'ja' | 'pt' | 'ar' | 'zh';

interface LexiconSlot {
  text: string;
  roman?: string;
}

type LexiconEntry = {
  note: string;
  langs: Record<LangCode, LexiconSlot>;
};

const CORE_LEXICON: LexiconEntry[] = [
  {
    note: 'Standard polite greeting usable in both casual and formal settings.',
    langs: {
      en: { text: 'Hello' },
      hi: { text: 'नमस्ते', roman: 'Namaste' },
      gu: { text: 'નમસ્તે', roman: 'Namaste' },
      es: { text: 'Hola', roman: 'OH-lah' },
      fr: { text: 'Bonjour', roman: 'bohn-ZHOOR' },
      de: { text: 'Hallo', roman: 'HAH-loh' },
      ja: { text: 'こんにちは', roman: 'Konnichiwa' },
      pt: { text: 'Olá', roman: 'oh-LAH' },
      ar: { text: 'مرحباً', roman: 'Marḥaban' },
      zh: { text: '你好', roman: 'Nǐ hǎo' }
    }
  },
  {
    note: 'Morning greeting used from dawn until around noon.',
    langs: {
      en: { text: 'Good morning' },
      hi: { text: 'सुप्रभात', roman: 'Suprabhātam' },
      gu: { text: 'સુપ્રભાત', roman: 'Suprabhāt' },
      es: { text: 'Buenos días', roman: 'BWEH-nos DEE-ahs' },
      fr: { text: 'Bonjour', roman: 'bohn-ZHOOR' },
      de: { text: 'Guten Morgen', roman: 'GOO-ten MOR-gen' },
      ja: { text: 'おはようございます', roman: 'Ohayō gozaimasu' },
      pt: { text: 'Bom dia', roman: 'bohn DEE-ah' },
      ar: { text: 'صباح الخير', roman: 'Ṣabāḥ al-khayr' },
      zh: { text: '早上好', roman: 'Zǎoshang hǎo' }
    }
  },
  {
    note: 'Friendly morning greeting addressed to a friend.',
    langs: {
      en: { text: 'Good morning, friend' },
      hi: { text: 'सुप्रभात, मित्र', roman: 'Suprabhāt, mitra' },
      gu: { text: 'સુપ્રભાત, મિત્ર', roman: 'Suprabhāt, mitra' },
      es: { text: 'Buenos días, amigo', roman: 'BWEH-nos DEE-ahs, ah-MEE-go' },
      fr: { text: 'Bonjour, mon ami', roman: 'bohn-ZHOOR, mohn ah-MEE' },
      de: { text: 'Guten Morgen, Freund', roman: 'GOO-ten MOR-gen, FROYND' },
      ja: { text: 'おはよう、友達', roman: 'Ohayō, tomodachi' },
      pt: { text: 'Bom dia, amigo', roman: 'bohn DEE-ah, ah-MEE-goo' },
      ar: { text: 'صباح الخير يا صديقي', roman: 'Ṣabāḥ al-khayr yā ṣadīqī' },
      zh: { text: '早上好，朋友', roman: 'Zǎoshang hǎo, péngyǒu' }
    }
  },
  {
    note: 'Standard polite expression of gratitude.',
    langs: {
      en: { text: 'Thank you' },
      hi: { text: 'धन्यवाद', roman: 'Dhanyavād' },
      gu: { text: 'આભાર', roman: 'Ābhār' },
      es: { text: 'Gracias', roman: 'GRAH-syahs' },
      fr: { text: 'Merci', roman: 'mehr-SEE' },
      de: { text: 'Danke', roman: 'DAHN-keh' },
      ja: { text: 'ありがとうございます', roman: 'Arigatō gozaimasu' },
      pt: { text: 'Obrigado', roman: 'oh-bree-GAH-doo' },
      ar: { text: 'شكراً', roman: 'Shukran' },
      zh: { text: '谢谢', roman: 'Xièxie' }
    }
  },
  {
    note: 'Polite farewell phrase.',
    langs: {
      en: { text: 'Goodbye' },
      hi: { text: 'अलविदा', roman: 'Alvidā' },
      gu: { text: 'આવજો', roman: 'Āvjo' },
      es: { text: 'Adiós', roman: 'ah-DYOHS' },
      fr: { text: 'Au revoir', roman: 'oh ruh-VWAHR' },
      de: { text: 'Auf Wiedersehen', roman: 'owf VEE-der-zay-en' },
      ja: { text: 'さようなら', roman: 'Sayōnara' },
      pt: { text: 'Adeus', roman: 'ah-DEH-oosh' },
      ar: { text: 'مع السلامة', roman: 'Maʿa as-salāma' },
      zh: { text: '再见', roman: 'Zàijiàn' }
    }
  },
  {
    note: 'Polite inquiry about well-being.',
    langs: {
      en: { text: 'How are you?' },
      hi: { text: 'आप कैसे हैं?', roman: 'Āp kaise hain?' },
      gu: { text: 'તમે કેમ છો?', roman: 'Tame kem chho?' },
      es: { text: '¿Cómo estás?', roman: 'KOH-moh ehs-TAHS' },
      fr: { text: 'Comment allez-vous ?', roman: 'koh-mahn tah-lay-VOO' },
      de: { text: 'Wie geht es Ihnen?', roman: 'vee gayt es EE-nen' },
      ja: { text: 'お元気ですか？', roman: 'O-genki desu ka?' },
      pt: { text: 'Como você está?', roman: 'KOH-moh voh-SEH ehs-TAH' },
      ar: { text: 'كيف حالك؟', roman: 'Kayfa ḥāluka?' },
      zh: { text: '你好吗？', roman: 'Nǐ hǎo ma?' }
    }
  },
  {
    note: 'Polite request marker.',
    langs: {
      en: { text: 'Please' },
      hi: { text: 'कृपया', roman: 'Kṛpayā' },
      gu: { text: 'કૃપા કરીને', roman: 'Kṛpā karīne' },
      es: { text: 'Por favor', roman: 'por fah-VOR' },
      fr: { text: "S'il vous plaît", roman: 'seel voo PLEH' },
      de: { text: 'Bitte', roman: 'BIT-teh' },
      ja: { text: 'お願いします', roman: 'Onegaishimasu' },
      pt: { text: 'Por favor', roman: 'por fah-VOR' },
      ar: { text: 'من فضلك', roman: 'Min faḍlika' },
      zh: { text: '请', roman: 'Qǐng' }
    }
  },
  {
    note: 'Affirmative response.',
    langs: {
      en: { text: 'Yes' },
      hi: { text: 'हाँ', roman: 'Hā̃' },
      gu: { text: 'હા', roman: 'Hā' },
      es: { text: 'Sí', roman: 'see' },
      fr: { text: 'Oui', roman: 'wee' },
      de: { text: 'Ja', roman: 'yah' },
      ja: { text: 'はい', roman: 'Hai' },
      pt: { text: 'Sim', roman: 'seen' },
      ar: { text: 'نعم', roman: 'Naʿam' },
      zh: { text: '是', roman: 'Shì' }
    }
  },
  {
    note: 'Negative response.',
    langs: {
      en: { text: 'No' },
      hi: { text: 'नहीं', roman: 'Nahī̃' },
      gu: { text: 'ના', roman: 'Nā' },
      es: { text: 'No', roman: 'noh' },
      fr: { text: 'Non', roman: 'nohn' },
      de: { text: 'Nein', roman: 'nine' },
      ja: { text: 'いいえ', roman: 'Iie' },
      pt: { text: 'Não', roman: 'now' },
      ar: { text: 'لا', roman: 'Lā' },
      zh: { text: '不', roman: 'Bù' }
    }
  },
  {
    note: 'Common noun for clean drinking water.',
    langs: {
      en: { text: 'Water' },
      hi: { text: 'पानी', roman: 'Pānī' },
      gu: { text: 'પાણી', roman: 'Pāṇī' },
      es: { text: 'Agua', roman: 'AH-gwah' },
      fr: { text: 'Eau', roman: 'oh' },
      de: { text: 'Wasser', roman: 'VAH-ser' },
      ja: { text: '水', roman: 'Mizu' },
      pt: { text: 'Água', roman: 'AH-gwah' },
      ar: { text: 'ماء', roman: 'Māʾ' },
      zh: { text: '水', roman: 'Shuǐ' }
    }
  },
  {
    note: 'Core noun denoting understanding and verified learning.',
    langs: {
      en: { text: 'Knowledge' },
      hi: { text: 'ज्ञान', roman: 'Jñāna / Gyan' },
      gu: { text: 'જ્ઞાન', roman: 'Gnān' },
      es: { text: 'Conocimiento', roman: 'ko-no-see-MYEN-to' },
      fr: { text: 'Connaissance', roman: 'ko-neh-SAHNS' },
      de: { text: 'Wissen', roman: 'VIS-sen' },
      ja: { text: '知識', roman: 'Chishiki' },
      pt: { text: 'Conhecimento', roman: 'ko-nyeh-see-MEN-too' },
      ar: { text: 'المعرفة', roman: 'Al-maʿrifa' },
      zh: { text: '知识', roman: 'Zhīshì' }
    }
  },
  {
    note: 'Core noun for systematic study of the natural world.',
    langs: {
      en: { text: 'Science' },
      hi: { text: 'विज्ञान', roman: 'Vijñāna' },
      gu: { text: 'વિજ્ઞાન', roman: 'Vignān' },
      es: { text: 'Ciencia', roman: 'SYEN-syah' },
      fr: { text: 'Science', roman: 'SYAHNS' },
      de: { text: 'Wissenschaft', roman: 'VIS-sen-shaft' },
      ja: { text: '科学', roman: 'Kagaku' },
      pt: { text: 'Ciência', roman: 'see-EN-syah' },
      ar: { text: 'العلوم', roman: 'Al-ʿulūm' },
      zh: { text: '科学', roman: 'Kēxué' }
    }
  },
  {
    note: 'Core noun for formal quantitative reasoning.',
    langs: {
      en: { text: 'Mathematics' },
      hi: { text: 'गणित', roman: 'Gaṇit' },
      gu: { text: 'ગણિત', roman: 'Gaṇit' },
      es: { text: 'Matemáticas', roman: 'ma-te-MAH-tee-kas' },
      fr: { text: 'Mathématiques', roman: 'ma-teh-ma-TEEK' },
      de: { text: 'Mathematik', roman: 'ma-te-ma-TEEK' },
      ja: { text: '数学', roman: 'Sūgaku' },
      pt: { text: 'Matemática', roman: 'ma-teh-MAH-tee-kah' },
      ar: { text: 'الرياضيات', roman: 'Ar-riyāḍiyyāt' },
      zh: { text: '数学', roman: 'Shùxué' }
    }
  },
  {
    note: 'Noun referring to accuracy and factual reality.',
    langs: {
      en: { text: 'Truth' },
      hi: { text: 'सत्य', roman: 'Satya' },
      gu: { text: 'સત્ય', roman: 'Satya' },
      es: { text: 'Verdad', roman: 'ver-DAHD' },
      fr: { text: 'Vérité', roman: 'vay-ree-TAY' },
      de: { text: 'Wahrheit', roman: 'VAHR-hite' },
      ja: { text: '真実', roman: 'Shinjitsu' },
      pt: { text: 'Verdade', roman: 'ver-DAH-jee' },
      ar: { text: 'الحقيقة', roman: 'Al-ḥaqīqa' },
      zh: { text: '真理', roman: 'Zhēnlǐ' }
    }
  },
  {
    note: 'Noun referring to verifiable proof or supporting observations.',
    langs: {
      en: { text: 'Evidence' },
      hi: { text: 'प्रमाण', roman: 'Pramāṇ' },
      gu: { text: 'પુરાવો', roman: 'Purāvo' },
      es: { text: 'Evidencia', roman: 'eh-vee-DEN-syah' },
      fr: { text: 'Preuve', roman: 'PRUHV' },
      de: { text: 'Beweis', roman: 'beh-VICE' },
      ja: { text: '証拠', roman: 'Shōko' },
      pt: { text: 'Evidência', roman: 'eh-vee-DEN-syah' },
      ar: { text: 'دليل', roman: 'Dalīl' },
      zh: { text: '证据', roman: 'Zhèngjù' }
    }
  },
  {
    note: 'Polite phrase greeting and offering goodwill.',
    langs: {
      en: { text: 'Welcome' },
      hi: { text: 'स्वागत है', roman: 'Swāgat hai' },
      gu: { text: 'સ્વાગત છે', roman: 'Swāgat chhe' },
      es: { text: 'Bienvenido', roman: 'byen-veh-NEE-doh' },
      fr: { text: 'Bienvenue', roman: 'byen-veh-NOO' },
      de: { text: 'Willkommen', roman: 'vil-KOM-men' },
      ja: { text: 'ようこそ', roman: 'Yōkoso' },
      pt: { text: 'Bem-vindo', roman: 'bayn-VEEN-doo' },
      ar: { text: 'أهلاً وسهلاً', roman: 'Ahlan wa sahlan' },
      zh: { text: '欢迎', roman: 'Huānyíng' }
    }
  },
  {
    note: 'Common noun for an Earth orbital star or daylight warmth.',
    langs: {
      en: { text: 'Sun' },
      hi: { text: 'सूर्य', roman: 'Sūrya' },
      gu: { text: 'સૂર્ય', roman: 'Sūrya' },
      es: { text: 'Sol', roman: 'sohl' },
      fr: { text: 'Soleil', roman: 'so-LAY' },
      de: { text: 'Sonne', roman: 'ZON-neh' },
      ja: { text: '太陽', roman: 'Taiyō' },
      pt: { text: 'Sol', roman: 'sohl' },
      ar: { text: 'شمس', roman: 'Shams' },
      zh: { text: '太阳', roman: 'Tàiyáng' }
    }
  },
  {
    note: 'Common noun for Earth’s planet home.',
    langs: {
      en: { text: 'Earth' },
      hi: { text: 'पृथ्वी', roman: 'Pṛthvī' },
      gu: { text: 'પૃથ્વી', roman: 'Pṛthvī' },
      es: { text: 'Tierra', roman: 'TYEH-rrah' },
      fr: { text: 'Terre', roman: 'tehr' },
      de: { text: 'Erde', roman: 'EHR-deh' },
      ja: { text: '地球', roman: 'Chikyū' },
      pt: { text: 'Terra', roman: 'TEH-hah' },
      ar: { text: 'الأرض', roman: 'Al-arḍ' },
      zh: { text: '地球', roman: 'Dìqiú' }
    }
  },
  {
    note: 'Common noun for a companion or friend.',
    langs: {
      en: { text: 'Friend' },
      hi: { text: 'मित्र', roman: 'Mitra' },
      gu: { text: 'મિત્ર', roman: 'Mitra' },
      es: { text: 'Amigo', roman: 'ah-MEE-go' },
      fr: { text: 'Ami', roman: 'ah-MEE' },
      de: { text: 'Freund', roman: 'FROYND' },
      ja: { text: '友達', roman: 'Tomodachi' },
      pt: { text: 'Amigo', roman: 'ah-MEE-goo' },
      ar: { text: 'صديق', roman: 'Ṣadīq' },
      zh: { text: '朋友', roman: 'Péngyǒu' }
    }
  },
  {
    note: 'Common noun for written reading material.',
    langs: {
      en: { text: 'Book' },
      hi: { text: 'किताब / पुस्तक', roman: 'Kitāb / Pustak' },
      gu: { text: 'પુસ્તક', roman: 'Pustak' },
      es: { text: 'Libro', roman: 'LEE-bro' },
      fr: { text: 'Livre', roman: 'LEE-vruh' },
      de: { text: 'Buch', roman: 'bookh' },
      ja: { text: '本', roman: 'Hon' },
      pt: { text: 'Livro', roman: 'LEE-vroo' },
      ar: { text: 'كتاب', roman: 'Kitāb' },
      zh: { text: '书', roman: 'Shū' }
    }
  },
  {
    note: 'Noun denoting physical/cognitive work or velocity of work.',
    langs: {
      en: { text: 'Peace' },
      hi: { text: 'शांति', roman: 'Śānti' },
      gu: { text: 'શાંતિ', roman: 'Shānti' },
      es: { text: 'Paz', roman: 'pahs' },
      fr: { text: 'Paix', roman: 'peh' },
      de: { text: 'Frieden', roman: 'FREE-den' },
      ja: { text: '平和', roman: 'Heiwa' },
      pt: { text: 'Paz', roman: 'pahs' },
      ar: { text: 'سلام', roman: 'Salām' },
      zh: { text: '和平', roman: 'Hépíng' }
    }
  },
  {
    note: 'Common biological subject used in educational search queries.',
    langs: {
      en: { text: 'Photosynthesis' },
      hi: { text: 'प्रकाश संश्लेषण', roman: 'Prakāś saṃśleṣaṇ' },
      gu: { text: 'પ્રકાશસંશ્લેષણ', roman: 'Prakāshsanshleṣaṇ' },
      es: { text: 'Fotosíntesis', roman: 'fo-to-SEEN-teh-sees' },
      fr: { text: 'Photosynthèse', roman: 'fo-to-san-TEHZ' },
      de: { text: 'Photosynthese', roman: 'fo-to-zyn-TEH-zeh' },
      ja: { text: '光合成', roman: 'Kōgōsei' },
      pt: { text: 'Fotossíntese', roman: 'fo-to-SEEN-teh-zeh' },
      ar: { text: 'التمثيل الضوئي', roman: 'At-tamthīl aḍ-ḍawʾī' },
      zh: { text: '光合作用', roman: 'Guānghé zuòyòng' }
    }
  },
  {
    note: 'Physics term denoting discrete wave-particle mechanics.',
    langs: {
      en: { text: 'Quantum mechanics' },
      hi: { text: 'क्वांटम यांत्रिकी', roman: 'Kvāṇṭam yāntrikī' },
      gu: { text: 'ક્વોન્ટમ મિકેનિક્સ', roman: 'Kvōṇṭam mikēniks' },
      es: { text: 'Mecánica cuántica', roman: 'meh-KAH-nee-kah KWAHN-tee-kah' },
      fr: { text: 'Mécanique quantique', roman: 'may-ka-NEEK kahn-TEEK' },
      de: { text: 'Quantenmechanik', roman: 'KVAHN-ten-meh-KAH-neek' },
      ja: { text: '量子力学', roman: 'Ryōshi rikigaku' },
      pt: { text: 'Mecânica quântica', roman: 'meh-KAH-nee-kah KWAHN-tee-kah' },
      ar: { text: 'ميكانيكا الكم', roman: 'Mīkānīkā al-kamm' },
      zh: { text: '量子力学', roman: 'Liàngzǐ lìxué' }
    }
  },
  {
    note: 'Geography and nation proper noun.',
    langs: {
      en: { text: 'India' },
      hi: { text: 'भारत', roman: 'Bhārat' },
      gu: { text: 'ભારત', roman: 'Bhārat' },
      es: { text: 'India', roman: 'EEN-dyah' },
      fr: { text: 'Inde', roman: 'AND' },
      de: { text: 'Indien', roman: 'IN-dyen' },
      ja: { text: 'インド', roman: 'Indo' },
      pt: { text: 'Índia', roman: 'EEN-dyah' },
      ar: { text: 'الهند', roman: 'Al-Hind' },
      zh: { text: '印度', roman: 'Yìndù' }
    }
  }
];

const translationCache = new Map<string, { value: TranslationResult; expiry: number }>();
const TRANSLATION_CACHE_TTL_MS = 1000 * 60 * 15;

function normalizeForComparison(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, ' ')
    .trim();
}

function findLexiconMatch(
  cleanText: string,
  explicitSourceCode?: LangCode
): { entry: LexiconEntry; detectedCode: LangCode } | null {
  const normInput = normalizeForComparison(cleanText);
  if (!normInput) return null;

  for (const entry of CORE_LEXICON) {
    if (explicitSourceCode && entry.langs[explicitSourceCode]) {
      if (normalizeForComparison(entry.langs[explicitSourceCode].text) === normInput) {
        return { entry, detectedCode: explicitSourceCode };
      }
    }
    for (const code of Object.keys(entry.langs) as LangCode[]) {
      if (normalizeForComparison(entry.langs[code].text) === normInput) {
        return { entry, detectedCode: code };
      }
    }
  }
  return null;
}

function tryCompositionalLookup(
  cleanText: string,
  sourceCode: LangCode,
  targetCode: LangCode
): { translatedText: string; romanization: string } | null {
  const tokens = normalizeForComparison(cleanText).split(' ').filter(Boolean);
  if (tokens.length < 2 || tokens.length > 6) return null;

  const translatedParts: string[] = [];
  const romanParts: string[] = [];
  let matchedCount = 0;

  for (const tok of tokens) {
    const match = findLexiconMatch(tok, sourceCode);
    if (match) {
      const slot = match.entry.langs[targetCode];
      translatedParts.push(slot.text);
      if (slot.roman) romanParts.push(slot.roman);
      matchedCount++;
    } else {
      return null;
    }
  }

  if (matchedCount === tokens.length) {
    return {
      translatedText: translatedParts.join(' '),
      romanization: romanParts.join(' ')
    };
  }
  return null;
}

export async function translateText(params: {
  text: string;
  sourceLang?: string;
  targetLang: string;
}): Promise<TranslationResult> {
  const cleanText = (params.text || '').trim();
  if (!cleanText) {
    throw new TranslationServiceError('Please enter text to translate.', 400, 'EMPTY_INPUT');
  }
  if (cleanText.length > 8000) {
    throw new TranslationServiceError(
      'Input text exceeds the 8,000-character limit per translation request.',
      400,
      'INPUT_TOO_LONG'
    );
  }

  const targetMeta = resolveLanguageMeta(params.targetLang);
  if (!targetMeta) {
    throw new TranslationServiceError(
      `Unsupported target language: "${params.targetLang}".`,
      400,
      'UNSUPPORTED_TARGET_LANG'
    );
  }

  const explicitSourceMeta =
    params.sourceLang && params.sourceLang.toLowerCase() !== 'auto'
      ? resolveLanguageMeta(params.sourceLang)
      : null;

  const scriptHint = detectScriptLanguageHint(cleanText);
  const sourceCodeHint = (explicitSourceMeta?.code || scriptHint || 'auto') as LangCode | 'auto';

  const cacheKey = `${sourceCodeHint}::${targetMeta.code}::${cleanText}`;
  const cached = translationCache.get(cacheKey);
  if (cached && cached.expiry > Date.now()) {
    return { ...cached.value, cached: true };
  }

  const targetCode = targetMeta.code as LangCode;
  const hit = findLexiconMatch(
    cleanText,
    sourceCodeHint !== 'auto' ? sourceCodeHint : undefined
  );

  if (hit) {
    const detectedMeta = resolveLanguageMeta(hit.detectedCode) || TRANSLATION_LANGUAGES[0];
    const targetSlot = hit.entry.langs[targetCode];
    const result: TranslationResult = {
      sourceText: cleanText,
      detectedSourceCode: detectedMeta.code,
      detectedSourceName: explicitSourceMeta?.name || detectedMeta.name,
      targetCode: targetMeta.code,
      targetName: targetMeta.name,
      translatedText: targetSlot.text,
      romanization: targetSlot.roman || '',
      grammarNote: `${hit.entry.note} (${targetMeta.scriptNote})`,
      examples: [targetSlot.text],
      model: 'HI-Independent-Lexicon-10Lang',
      cached: false
    };
    translationCache.set(cacheKey, { value: result, expiry: Date.now() + TRANSLATION_CACHE_TTL_MS });
    return result;
  }

  // Try token-by-token compositional translation if every word is in verified lexicon
  const compSource: LangCode = (sourceCodeHint !== 'auto' ? sourceCodeHint : 'en') as LangCode;
  const comp = tryCompositionalLookup(cleanText, compSource, targetCode);
  if (comp) {
    const detectedMeta = resolveLanguageMeta(compSource) || TRANSLATION_LANGUAGES[0];
    const result: TranslationResult = {
      sourceText: cleanText,
      detectedSourceCode: detectedMeta.code,
      detectedSourceName: explicitSourceMeta?.name || detectedMeta.name,
      targetCode: targetMeta.code,
      targetName: targetMeta.name,
      translatedText: comp.translatedText,
      romanization: comp.romanization,
      grammarNote: `Compositional word-by-word translation from verified HI offline lexicon (${targetMeta.scriptNote}).`,
      examples: [comp.translatedText],
      model: 'HI-Independent-Lexicon-10Lang',
      cached: false
    };
    translationCache.set(cacheKey, { value: result, expiry: Date.now() + TRANSLATION_CACHE_TTL_MS });
    return result;
  }

  throw new TranslationServiceError(
    `"${cleanText.slice(0, 64)}" is outside HI's verified offline ${targetMeta.name} lexicon (${CORE_LEXICON.length} curated multi-language entries). HI operates independently without external neural translation APIs.`,
    422,
    'OUTSIDE_OFFLINE_LEXICON'
  );
}

/**
 * Translate one phrase into MULTIPLE target languages deterministically without external APIs.
 */
export async function translateMultiTargetBatch(params: {
  text: string;
  targetLangCodes: string[];
  sourceLang?: string;
}): Promise<TranslationResult[]> {
  const cleanText = (params.text || '').trim();
  if (!cleanText) {
    throw new TranslationServiceError('Please enter text to translate.', 400, 'EMPTY_INPUT');
  }

  const targets = params.targetLangCodes
    .map((c) => resolveLanguageMeta(c))
    .filter((m): m is SupportedLanguageInfo => Boolean(m));

  if (targets.length === 0) {
    throw new TranslationServiceError('No supported target languages provided.', 400, 'UNSUPPORTED_TARGET_LANG');
  }

  const results: TranslationResult[] = [];
  for (const t of targets) {
    const res = await translateText({
      text: cleanText,
      sourceLang: params.sourceLang,
      targetLang: t.code
    });
    results.push(res);
  }
  return results;
}

/**
 * Evaluate a learner's written answer deterministically via normalized edit distance & token overlap.
 */
export async function evaluateLearnerWriting(params: {
  prompt: string;
  expectedAnswer: string;
  userText: string;
  targetLang: string;
  learnerLang: string;
}): Promise<{
  isCorrect: boolean;
  score: number;
  feedback: string;
  correctedAnswer: string;
  pronunciationTip: string;
}> {
  const userClean = (params.userText || '').trim();
  const expectedClean = (params.expectedAnswer || '').trim();
  const targetMeta = resolveLanguageMeta(params.targetLang) || TRANSLATION_LANGUAGES[0];

  if (!userClean) {
    throw new TranslationServiceError('Please write or speak an answer before submitting.', 400, 'EMPTY_ANSWER');
  }

  const normUser = normalizeForComparison(userClean);
  const normExp = normalizeForComparison(expectedClean);

  if (normUser === normExp) {
    return {
      isCorrect: true,
      score: 100,
      feedback: `Exact match! "${userClean}" accurately expresses "${expectedClean}" in ${targetMeta.name}.`,
      correctedAnswer: expectedClean,
      pronunciationTip: ''
    };
  }

  const dist = levenshteinDistance(normUser, normExp);
  const maxLen = Math.max(1, normUser.length, normExp.length);
  const similarity = Math.max(0, 1 - dist / maxLen);
  const score = Math.round(similarity * 100);
  const isNearMatch = score >= 82 || (dist <= 1 && normExp.length >= 4);

  return {
    isCorrect: isNearMatch,
    score,
    feedback: isNearMatch
      ? `Close match (${score}% similarity)! Standard spelling in ${targetMeta.name} is "${expectedClean}".`
      : `Not quite matched (${score}% similarity). Expected "${expectedClean}" in ${targetMeta.name}. Review character accents and word order.`,
    correctedAnswer: expectedClean,
    pronunciationTip: ''
  };
}

/**
 * Preserves English lesson strings locally without external LLM API translation.
 */
export async function localizeLessonStrings(params: {
  cacheKey: string;
  learnerLang: string;
  strings: Record<string, string>;
}): Promise<Record<string, string>> {
  return params.strings;
}

/**
 * Resolve a short cross-lingual query using HI's offline lexicon when matched cleanly.
 */
export async function translateSearchQueryForWiki(
  query: string,
  targetLangCode: string
): Promise<string | null> {
  const targetMeta = resolveLanguageMeta(targetLangCode);
  if (!targetMeta || targetMeta.code === 'en') return null;

  try {
    const res = await translateText({
      text: query.trim(),
      sourceLang: 'auto',
      targetLang: targetMeta.code
    });
    return res.translatedText || null;
  } catch {
    return null;
  }
}

export function getTranslationEngineDiagnostics() {
  return {
    engine: 'HI-Independent-Lexicon-10Lang',
    geminiExcluded: true,
    supportedLanguages: TRANSLATION_LANGUAGES.length,
    lexiconEntries: CORE_LEXICON.length
  };
}

// Re-export EngineDiagnosticError unused reference safety check
export type { EngineDiagnosticError };
