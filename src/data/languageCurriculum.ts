/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI Languages — Structured Multilingual Curriculum, Tutor Copy & Learner Feedback
 */

export type LanguageCode = 'en' | 'hi' | 'es' | 'fr' | 'de' | 'ja' | 'ar' | 'pt' | 'zh';

export interface LanguageMeta {
  code: LanguageCode;
  name: string;
  native: string;
  scriptNote: string;
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  { code: 'en', name: 'English', native: 'English', scriptNote: 'Latin script' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', scriptNote: 'Devanagari script' },
  { code: 'es', name: 'Spanish', native: 'Español', scriptNote: 'Latin script' },
  { code: 'fr', name: 'French', native: 'Français', scriptNote: 'Latin script' },
  { code: 'de', name: 'German', native: 'Deutsch', scriptNote: 'Latin script' },
  { code: 'ja', name: 'Japanese', native: '日本語', scriptNote: 'Kana & Kanji' },
  { code: 'ar', name: 'Arabic', native: 'العربية', scriptNote: 'Arabic script' },
  { code: 'pt', name: 'Portuguese', native: 'Português', scriptNote: 'Latin script' },
  { code: 'zh', name: 'Chinese', native: '中文', scriptNote: 'Mandarin Hanzi' }
];

export interface LocalizedTutorFeedback {
  welcome: (langName: string) => string;
  lessonIntro: (unitTitle: string) => string;
  thinking: string;
  correctMessages: string[];
  incorrectMessages: string[];
  completedTitle: string;
  completedMessage: (xp: number, accuracy: number) => string;
  tryAgainLabel: string;
  continueLabel: string;
  checkLabel: string;
  correctAnswerHeading: string;
  whyHeading: string;
  meaningLabel: string;
}

export const TUTOR_FEEDBACK: Record<LanguageCode, LocalizedTutorFeedback> = {
  en: {
    welcome: (langName) => `Welcome back! Pick a unit below and let's practice ${langName} together.`,
    lessonIntro: (unitTitle) => `Let's begin "${unitTitle}". Take your time and tap the best match.`,
    thinking: 'Thinking along with you…',
    correctMessages: ['Excellent!', 'Amazing!', "You're getting better!", 'Spot on! Keep going.'],
    incorrectMessages: ['Close, but not quite!', 'Good try!', "Let's learn this together."],
    completedTitle: 'Unit Complete!',
    completedMessage: (xp, acc) => `Wonderful work! You earned +${xp} XP with ${acc}% accuracy.`,
    tryAgainLabel: 'Try Again',
    continueLabel: 'Continue',
    checkLabel: 'Check Answer',
    correctAnswerHeading: 'Correct Answer',
    whyHeading: 'Explanation',
    meaningLabel: 'Meaning'
  },
  hi: {
    welcome: (langName) => `वापसी पर स्वागत है! नीचे से एक यूनिट चुनें और आइए साथ मिलकर ${langName} का अभ्यास करें।`,
    lessonIntro: (unitTitle) => `आइए "${unitTitle}" शुरू करें। आराम से सोचें और सही उत्तर चुनें।`,
    thinking: 'आपके साथ सोच रहा हूँ…',
    correctMessages: ['बहुत बढ़िया!', 'शाबाश!', 'आप लगातार बेहतर हो रहे हैं!', 'बिल्कुल सही!'],
    incorrectMessages: ['करीब थे, पर थोड़ा सा चूक गए!', 'अच्छी कोशिश!', 'आइए इसे साथ में सीखें।'],
    completedTitle: 'यूनिट पूरी हुई!',
    completedMessage: (xp, acc) => `शानदार प्रयास! आपने ${acc}% सटीकता के साथ +${xp} XP अर्जित किए।`,
    tryAgainLabel: 'फिर से कोशिश करें',
    continueLabel: 'आगे बढ़ें',
    checkLabel: 'उत्तर जाँचें',
    correctAnswerHeading: 'सही उत्तर',
    whyHeading: 'समझाइश',
    meaningLabel: 'अर्थ'
  },
  es: {
    welcome: (langName) => `¡Bienvenido de nuevo! Elige una unidad abajo y practiquemos ${langName} juntos.`,
    lessonIntro: (unitTitle) => `Comencemos "${unitTitle}". Tómate tu tiempo y elige la mejor opción.`,
    thinking: 'Pensando contigo…',
    correctMessages: ['¡Excelente!', '¡Increíble!', '¡Cada vez mejoras más!', '¡Exacto! Sigue así.'],
    incorrectMessages: ['¡Casi, pero aún no!', '¡Buen intento!', 'Aprendamos esto juntos.'],
    completedTitle: '¡Unidad completada!',
    completedMessage: (xp, acc) => `¡Gran trabajo! Ganaste +${xp} XP con un ${acc}% de precisión.`,
    tryAgainLabel: 'Intentar de nuevo',
    continueLabel: 'Continuar',
    checkLabel: 'Comprobar',
    correctAnswerHeading: 'Respuesta correcta',
    whyHeading: 'Explicación',
    meaningLabel: 'Significado'
  },
  fr: {
    welcome: (langName) => `Bon retour ! Choisissez une unité ci-dessous pour pratiquer ${langName} ensemble.`,
    lessonIntro: (unitTitle) => `Commençons « ${unitTitle} ». Prenez votre temps et choisissez la bonne réponse.`,
    thinking: 'Je réfléchis avec vous…',
    correctMessages: ['Excellent !', 'Formidable !', 'Vous progressez vite !', 'Tout à fait juste !'],
    incorrectMessages: ['Presque ! Encore un petit effort.', 'Bel essai !', 'Apprenons cela ensemble.'],
    completedTitle: 'Unité terminée !',
    completedMessage: (xp, acc) => `Bravo ! Vous avez gagné +${xp} XP avec ${acc}% de précision.`,
    tryAgainLabel: 'Réessayer',
    continueLabel: 'Continuer',
    checkLabel: 'Vérifier',
    correctAnswerHeading: 'Bonne réponse',
    whyHeading: 'Explication',
    meaningLabel: 'Sens'
  },
  de: {
    welcome: (langName) => `Willkommen zurück! Wähle unten eine Einheit aus und lass uns zusammen ${langName} üben.`,
    lessonIntro: (unitTitle) => `Starten wir mit „${unitTitle}“. Nimm dir Zeit und wähle die beste Antwort.`,
    thinking: 'Ich denke mit dir nach…',
    correctMessages: ['Ausgezeichnet!', 'Großartig!', 'Du wirst immer besser!', 'Genau richtig!'],
    incorrectMessages: ['Knapp daneben!', 'Guter Versuch!', 'Lass uns das gemeinsam lernen.'],
    completedTitle: 'Einheit abgeschlossen!',
    completedMessage: (xp, acc) => `Wunderbare Arbeit! Du hast +${xp} XP mit ${acc}% Genauigkeit gesammelt.`,
    tryAgainLabel: 'Nochmal versuchen',
    continueLabel: 'Weiter',
    checkLabel: 'Antwort prüfen',
    correctAnswerHeading: 'Richtige Antwort',
    whyHeading: 'Erklärung',
    meaningLabel: 'Bedeutung'
  },
  ja: {
    welcome: (langName) => `おかえりなさい！下のユニットを選んで、一緒に${langName}を練習しましょう。`,
    lessonIntro: (unitTitle) => `「${unitTitle}」を始めましょう。落ち着いて最適な答えを選んでください。`,
    thinking: '一緒に考えています…',
    correctMessages: ['すばらしい！', '完璧です！', 'どんどん上達していますね！', 'その調子です！'],
    incorrectMessages: ['おしい、あと少し！', 'いい挑戦です！', '一緒に確認しましょう。'],
    completedTitle: 'ユニット完了！',
    completedMessage: (xp, acc) => `よくできました！正答率 ${acc}% で +${xp} XP を獲得しました。`,
    tryAgainLabel: 'もう一度試す',
    continueLabel: '次へ',
    checkLabel: '答えを確認',
    correctAnswerHeading: '正解',
    whyHeading: '解説',
    meaningLabel: '意味'
  },
  ar: {
    welcome: (langName) => `مرحبًا بعودتك! اختر وحدة أدناه ولنتدرّب على ${langName} معًا.`,
    lessonIntro: (unitTitle) => `لنبدأ "${unitTitle}". خذ وقتك واختر الإجابة الأنسب.`,
    thinking: 'أفكّر معك…',
    correctMessages: ['ممتاز!', 'رائع جدًا!', 'أداؤك يتحسن باستمرار!', 'إجابة دقيقة!'],
    incorrectMessages: ['قريب جدًا، لكن ليس تمامًا!', 'محاولة جيدة!', 'دعنا نتعلّم هذا معًا.'],
    completedTitle: 'اكتملت الوحدة!',
    completedMessage: (xp, acc) => `عمل رائع! حصلت على +${xp} نقطة خبرة بدقة ${acc}%.`,
    tryAgainLabel: 'حاول مرة أخرى',
    continueLabel: 'متابعة',
    checkLabel: 'تحقق من الإجابة',
    correctAnswerHeading: 'الإجابة الصحيحة',
    whyHeading: 'الشرح',
    meaningLabel: 'المعنى'
  },
  pt: {
    welcome: (langName) => `Bem-vindo de volta! Escolha uma unidade abaixo e vamos praticar ${langName} juntos.`,
    lessonIntro: (unitTitle) => `Vamos começar "${unitTitle}". Vá com calma e escolha a melhor resposta.`,
    thinking: 'Pensando com você…',
    correctMessages: ['Excelente!', 'Incrível!', 'Você está melhorando!', 'Na mosca! Continue assim.'],
    incorrectMessages: ['Quase lá!', 'Boa tentativa!', 'Vamos aprender isso juntos.'],
    completedTitle: 'Unidade concluída!',
    completedMessage: (xp, acc) => `Ótimo trabalho! Você ganhou +${xp} XP com ${acc}% de precisão.`,
    tryAgainLabel: 'Tentar novamente',
    continueLabel: 'Continuar',
    checkLabel: 'Verificar',
    correctAnswerHeading: 'Resposta correta',
    whyHeading: 'Explicação',
    meaningLabel: 'Significado'
  },
  zh: {
    welcome: (langName) => `欢迎回来！选择下方单元，让我们一起练习${langName}。`,
    lessonIntro: (unitTitle) => `让我们开始「${unitTitle}」。慢慢思考，选出最合适的答案。`,
    thinking: '正在陪你一起思考…',
    correctMessages: ['太棒了！', '非常出色！', '你越来越熟练了！', '完全正确！'],
    incorrectMessages: ['很接近了，再差一点！', '不错的尝试！', '我们一起来学这个知识点。'],
    completedTitle: '单元完成！',
    completedMessage: (xp, acc) => `做得很好！你以 ${acc}% 的准确率获得了 +${xp} XP。`,
    tryAgainLabel: '再试一次',
    continueLabel: '继续',
    checkLabel: '检查答案',
    correctAnswerHeading: '正确答案',
    whyHeading: '解析',
    meaningLabel: '含义'
  }
};

export type ExerciseKind = 'multiple_choice' | 'fill_blank' | 'sentence_builder';

export interface LessonExercise {
  id: string;
  kind: ExerciseKind;
  promptEn: string;
  targetPhrase?: string;
  romanization?: string;
  options: string[];
  correctAnswer: string;
  grammarTip: string;
}

export interface LanguageUnit {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  xpReward: number;
  exercises: LessonExercise[];
}

interface PhraseSeed {
  phrase: string;
  romanization?: string;
  english: string;
  distractors: [string, string, string];
  sentenceTokens: string[];
  blankPrompt: string;
  blankAnswer: string;
  blankDistractors: [string, string];
  tip: string;
}

const LANGUAGE_UNIT_DATA: Record<LanguageCode, [PhraseSeed, PhraseSeed, PhraseSeed]> = {
  hi: [
    {
      phrase: 'नमस्ते, आप कैसे हैं?',
      romanization: 'Namaste, aap kaise hain?',
      english: 'Hello, how are you?',
      distractors: ['Good night, see you tomorrow', 'Where is the train station?', 'Thank you for the water'],
      sentenceTokens: ['नमस्ते,', 'आप', 'कैसे', 'हैं?'],
      blankPrompt: 'नमस्ते, आप ___ हैं?',
      blankAnswer: 'कैसे',
      blankDistractors: ['कहाँ', 'धन्यवाद'],
      tip: '"नमस्ते" (Namaste) works as a respectful greeting at any hour, while "आप कैसे हैं?" politely asks "How are you?"'
    },
    {
      phrase: 'कृपया मुझे पानी दीजिए',
      romanization: 'Kripaya mujhe paani dijiye',
      english: 'Please give me water',
      distractors: ['I am going home now', 'This book is interesting', 'Nice to meet your friend'],
      sentenceTokens: ['कृपया', 'मुझे', 'पानी', 'दीजिए'],
      blankPrompt: '___ मुझे पानी दीजिए',
      blankAnswer: 'कृपया',
      blankDistractors: ['सुबह', 'कल'],
      tip: '"कृपया" (Kripaya) means "please", and ending requests with "दीजिए" (dijiye) keeps the tone polite.'
    },
    {
      phrase: 'आज मौसम बहुत अच्छा है',
      romanization: 'Aaj mausam bahut accha hai',
      english: 'The weather is very nice today',
      distractors: ['The train arrives at five', 'My brother reads daily', 'We speak three languages'],
      sentenceTokens: ['आज', 'मौसम', 'बहुत', 'अच्छा है'],
      blankPrompt: 'आज मौसम बहुत ___ है',
      blankAnswer: 'अच्छा',
      blankDistractors: ['पानी', 'किताब'],
      tip: '"आज" (aaj) means today, "मौसम" (mausam) means weather, and "बहुत अच्छा" emphasizes "very good/nice".'
    }
  ],
  es: [
    {
      phrase: 'Buenos días, ¿cómo estás?',
      romanization: 'BWEH-nos DEE-as, KOH-moh es-TAS',
      english: 'Good morning, how are you?',
      distractors: ['Good night, thank you', 'Where is the library?', 'I would like coffee please'],
      sentenceTokens: ['Buenos', 'días,', '¿cómo', 'estás?'],
      blankPrompt: 'Buenos días, ¿___ estás?',
      blankAnswer: 'cómo',
      blankDistractors: ['dónde', 'quién'],
      tip: 'Use "Buenos días" before noon and inverted question marks (¿...?) at the start and end of Spanish questions.'
    },
    {
      phrase: 'Muchas gracias por tu ayuda',
      romanization: 'MOO-chas GRAH-syas por too ah-YOO-dah',
      english: 'Thank you very much for your help',
      distractors: ['See you tomorrow afternoon', 'What time is dinner?', 'I live near the park'],
      sentenceTokens: ['Muchas', 'gracias', 'por', 'tu ayuda'],
      blankPrompt: 'Muchas ___ por tu ayuda',
      blankAnswer: 'gracias',
      blankDistractors: ['buenas', 'tarde'],
      tip: '"Muchas gracias" expresses warm gratitude, and "por" introduces the reason ("for your help").'
    },
    {
      phrase: 'Quiero aprender un idioma nuevo',
      romanization: 'KYEH-roh ah-pren-DER oon ee-DYOH-mah NWEH-voh',
      english: 'I want to learn a new language',
      distractors: ['We walk along the river', 'She writes letters carefully', 'The museum opens early'],
      sentenceTokens: ['Quiero', 'aprender', 'un idioma', 'nuevo'],
      blankPrompt: 'Quiero ___ un idioma nuevo',
      blankAnswer: 'aprender',
      blankDistractors: ['dormir', 'cerrar'],
      tip: '"Quiero" (from querer) combines directly with an infinitive verb like "aprender" ("to learn").'
    }
  ],
  fr: [
    {
      phrase: 'Bonjour, comment allez-vous ?',
      romanization: 'bohn-ZHOOR, koh-mahn tah-lay-VOO',
      english: 'Hello, how are you?',
      distractors: ['See you later tonight', 'Excuse me, where is the exit?', 'This café serves fresh bread'],
      sentenceTokens: ['Bonjour,', 'comment', 'allez-vous', '?'],
      blankPrompt: 'Bonjour, ___ allez-vous ?',
      blankAnswer: 'comment',
      blankDistractors: ['pourquoi', 'merci'],
      tip: '"Comment allez-vous ?" uses the polite "vous" form, ideal for everyday courtesy and meeting someone new.'
    },
    {
      phrase: 'Je voudrais un café, s’il vous plaît',
      romanization: 'zhuh voo-DREH uhn kah-FAY seel voo PLEH',
      english: 'I would like a coffee, please',
      distractors: ['The train leaves at noon', 'We are studying history', 'My friend speaks French'],
      sentenceTokens: ['Je voudrais', 'un café,', 's’il vous', 'plaît'],
      blankPrompt: 'Je voudrais un café, ___ plaît',
      blankAnswer: 's’il vous',
      blankDistractors: ['bonjour', 'toujours'],
      tip: '"Je voudrais" ("I would like") softens requests politely compared with direct "Je veux".'
    },
    {
      phrase: 'Il fait beau aujourd’hui',
      romanization: 'eel feh BOH oh-zhoor-DWEE',
      english: 'The weather is lovely today',
      distractors: ['The bookshop is closed now', 'They arrive on Monday', 'Please repeat that sentence'],
      sentenceTokens: ['Il', 'fait beau', 'aujourd’hui'],
      blankPrompt: 'Il fait ___ aujourd’hui',
      blankAnswer: 'beau',
      blankDistractors: ['chaise', 'train'],
      tip: 'French weather expressions commonly start with impersonal "Il fait..." ("Il fait beau" = it is nice out).'
    }
  ],
  de: [
    {
      phrase: 'Guten Morgen, wie geht es Ihnen?',
      romanization: 'GOO-ten MOR-gen, vee gayt es EE-nen',
      english: 'Good morning, how are you?',
      distractors: ['Good evening, sleep well', 'Where is the airport?', 'I like reading science books'],
      sentenceTokens: ['Guten', 'Morgen,', 'wie geht', 'es Ihnen?'],
      blankPrompt: 'Guten Morgen, wie ___ es Ihnen?',
      blankAnswer: 'geht',
      blankDistractors: ['isst', 'schläft'],
      tip: '"Wie geht es Ihnen?" literally asks "How does it go for you?" using formal "Ihnen".'
    },
    {
      phrase: 'Vielen Dank für Ihre Hilfe',
      romanization: 'FEE-len DANK fyoor EE-reh HIL-feh',
      english: 'Thank you very much for your help',
      distractors: ['The bus stops here', 'We travel every summer', 'Please open the window'],
      sentenceTokens: ['Vielen', 'Dank', 'für Ihre', 'Hilfe'],
      blankPrompt: 'Vielen Dank ___ Ihre Hilfe',
      blankAnswer: 'für',
      blankDistractors: ['ohne', 'zwischen'],
      tip: '"Vielen Dank" means "Many thanks", and the preposition "für" always takes the accusative case.'
    },
    {
      phrase: 'Ich lerne jeden Tag ein bisschen Deutsch',
      romanization: 'ikh LER-neh YAY-den tahk ayn BIS-khen doych',
      english: 'I learn a little German every day',
      distractors: ['The train station is nearby', 'She drinks green tea', 'Today is Wednesday morning'],
      sentenceTokens: ['Ich lerne', 'jeden Tag', 'ein bisschen', 'Deutsch'],
      blankPrompt: 'Ich ___ jeden Tag Deutsch',
      blankAnswer: 'lerne',
      blankDistractors: ['trinke', 'kaufe'],
      tip: 'In standard German statements, the conjugated verb ("lerne") stays in the second position.'
    }
  ],
  ja: [
    {
      phrase: 'おはようございます',
      romanization: 'Ohayō gozaimasu',
      english: 'Good morning (polite)',
      distractors: ['Good night, see you soon', 'Excuse me, where is Tokyo Station?', 'Thank you for the meal'],
      sentenceTokens: ['おはよう', 'ございます'],
      blankPrompt: 'おはよう ___',
      blankAnswer: 'ございます',
      blankDistractors: ['すみません', 'さようなら'],
      tip: 'Adding "ございます" (gozaimasu) turns casual "Ohayō" into a polite morning greeting.'
    },
    {
      phrase: 'お水をください',
      romanization: 'O-mizu o kudasai',
      english: 'Water, please',
      distractors: ['This book is mine', 'Today is quite sunny', 'I study every morning'],
      sentenceTokens: ['お水を', 'ください'],
      blankPrompt: 'お水を ___',
      blankAnswer: 'ください',
      blankDistractors: ['あした', 'きのう'],
      tip: 'The particle "を" (o) marks the object being requested, and "ください" (kudasai) politely asks for it.'
    },
    {
      phrase: '日本語を勉強しています',
      romanization: 'Nihongo o benkyō shite imasu',
      english: 'I am studying Japanese',
      distractors: ['Where is the bookstore?', 'The train arrives on time', 'Nice to meet your teacher'],
      sentenceTokens: ['日本語を', '勉強', 'しています'],
      blankPrompt: '日本語を ___ しています',
      blankAnswer: '勉強',
      blankDistractors: ['時計', 'りんご'],
      tip: '"勉強しています" (benkyō shite imasu) expresses an ongoing action ("am studying") politely.'
    }
  ],
  ar: [
    {
      phrase: 'مرحبًا، كيف حالك؟',
      romanization: 'Marhaban, kayfa haluk?',
      english: 'Hello, how are you?',
      distractors: ['Goodbye until next week', 'Where is the main market?', 'I enjoy reading poetry'],
      sentenceTokens: ['مرحبًا،', 'كيف', 'حالك؟'],
      blankPrompt: 'مرحبًا، ___ حالك؟',
      blankAnswer: 'كيف',
      blankDistractors: ['أين', 'شكرًا'],
      tip: '"مرحبًا" (Marhaban) is a warm universal greeting, and "كيف حالك؟" asks "How are you?".'
    },
    {
      phrase: 'شكرًا جزيلاً على مساعدتك',
      romanization: 'Shukran jazilan ala musaadatik',
      english: 'Thank you very much for your help',
      distractors: ['What time does class begin?', 'Please turn left here', 'The weather is calm today'],
      sentenceTokens: ['شكرًا', 'جزيلاً', 'على مساعدتك'],
      blankPrompt: '___ جزيلاً على مساعدتك',
      blankAnswer: 'شكرًا',
      blankDistractors: ['صباح', 'نعم'],
      tip: '"شكرًا جزيلاً" emphasizes deep thanks, paired with "على" ("for") before the noun.'
    },
    {
      phrase: 'أحب تعلم لغات جديدة',
      romanization: 'Uhibbu taallum lughat jadidah',
      english: 'I love learning new languages',
      distractors: ['The museum is downtown', 'He arrived this evening', 'Bring two cups of tea'],
      sentenceTokens: ['أحب', 'تعلم', 'لغات', 'جديدة'],
      blankPrompt: 'أحب ___ لغات جديدة',
      blankAnswer: 'تعلم',
      blankDistractors: ['كتاب', 'باب'],
      tip: 'In Arabic, adjectives like "جديدة" (new) follow the noun they describe ("لغات جديدة").'
    }
  ],
  pt: [
    {
      phrase: 'Bom dia, tudo bem com você?',
      romanization: 'bohn JEE-ah, TOO-doo beng kohn voh-SAY',
      english: 'Good morning, is everything well with you?',
      distractors: ['Good night and sweet dreams', 'Where is the nearest bus stop?', 'I work at a design studio'],
      sentenceTokens: ['Bom dia,', 'tudo bem', 'com', 'você?'],
      blankPrompt: 'Bom dia, ___ bem com você?',
      blankAnswer: 'tudo',
      blankDistractors: ['nada', 'sempre'],
      tip: '"Tudo bem?" ("All good?") is the friendliest everyday check-in in Portuguese.'
    },
    {
      phrase: 'Muito obrigado pela sua ajuda',
      romanization: 'MWEE-too oh-bree-GAH-doo PEH-lah SOO-ah ah-ZHOO-dah',
      english: 'Thank you very much for your help',
      distractors: ['The library closes at eight', 'We study physics together', 'She speaks Portuguese fluently'],
      sentenceTokens: ['Muito', 'obrigado', 'pela sua', 'ajuda'],
      blankPrompt: 'Muito ___ pela sua ajuda',
      blankAnswer: 'obrigado',
      blankDistractors: ['amanhã', 'agora'],
      tip: '"Pela" contracts "por + a" ("for the"), matching the feminine noun "ajuda" (help).'
    },
    {
      phrase: 'Estou praticando português todos os dias',
      romanization: 'es-TOH prah-tee-KAHN-doo por-too-GAYS TOH-doos oos JEE-ahs',
      english: 'I am practicing Portuguese every day',
      distractors: ['The coffee shop opens early', 'Please write your name here', 'My sister lives in Lisbon'],
      sentenceTokens: ['Estou', 'praticando', 'português', 'todos os dias'],
      blankPrompt: 'Estou ___ português todos os dias',
      blankAnswer: 'praticando',
      blankDistractors: ['janela', 'ontem'],
      tip: '"Estou + gerúndio" ("Estou praticando") describes an ongoing habit happening right now.'
    }
  ],
  zh: [
    {
      phrase: '你好，你今天好吗？',
      romanization: 'Nǐ hǎo, nǐ jīntiān hǎo ma?',
      english: 'Hello, how are you today?',
      distractors: ['Goodbye, have a safe trip', 'Where is the subway station?', 'Please open your notebook'],
      sentenceTokens: ['你好，', '你今天', '好吗？'],
      blankPrompt: '你好，你今天好 ___？',
      blankAnswer: '吗',
      blankDistractors: ['书', '水'],
      tip: 'Adding the particle "吗" (ma) at the end of a statement cleanly turns it into a yes/no question.'
    },
    {
      phrase: '非常感谢你的帮助',
      romanization: 'Fēicháng gǎnxiè nǐ de bāngzhù',
      english: 'Thank you very much for your help',
      distractors: ['I drink warm tea daily', 'The train leaves soon', 'Today is Friday morning'],
      sentenceTokens: ['非常', '感谢', '你的帮助'],
      blankPrompt: '非常 ___ 你的帮助',
      blankAnswer: '感谢',
      blankDistractors: ['明天', '苹果'],
      tip: '"非常" (fēicháng) strengthens the feeling ("very much"), and "的" (de) links "you" to "help" ("your help").'
    },
    {
      phrase: '我喜欢学习新的语言',
      romanization: 'Wǒ xǐhuan xuéxí xīn de yǔyán',
      english: 'I like learning new languages',
      distractors: ['She walks to the park', 'We are eating lunch now', 'The weather is cool today'],
      sentenceTokens: ['我喜欢', '学习', '新的', '语言'],
      blankPrompt: '我喜欢 ___ 新的语言',
      blankAnswer: '学习',
      blankDistractors: ['天气', '桌子'],
      tip: '"喜欢" (like) comes directly before the action verb "学习" (study/learn) with no conjugation changes.'
    }
  ],
  en: [
    {
      phrase: 'Could you please explain that again?',
      romanization: 'Polite clarity request',
      english: 'Polite request asking someone to repeat an explanation',
      distractors: ['Command telling someone to leave now', 'Greeting used only at midnight', 'Statement about yesterday weather'],
      sentenceTokens: ['Could you', 'please explain', 'that', 'again?'],
      blankPrompt: 'Could you ___ explain that again?',
      blankAnswer: 'please',
      blankDistractors: ['yesterday', 'quickly'],
      tip: 'Starting with "Could you please..." frames questions politely in academic and everyday English.'
    },
    {
      phrase: 'Consistency builds fluency over time',
      romanization: 'Present simple habit statement',
      english: 'Regular daily practice steadily improves language skill',
      distractors: ['Skipping lessons finishes faster', 'Silence is the only way to speak', 'Dictionaries never contain verbs'],
      sentenceTokens: ['Consistency', 'builds fluency', 'over', 'time'],
      blankPrompt: 'Consistency ___ fluency over time',
      blankAnswer: 'builds',
      blankDistractors: ['building', 'built'],
      tip: 'Singular uncountable subject "Consistency" pairs with the third-person singular verb "builds".'
    },
    {
      phrase: 'Let us review our notes before continuing',
      romanization: 'Collaborative transition phrase',
      english: 'Suggesting a quick check of study notes together',
      distractors: ['Refusing to answer any questions', 'Forgetting everything after class', 'Closing the book permanently'],
      sentenceTokens: ['Let us', 'review', 'our notes', 'before continuing'],
      blankPrompt: 'Let us ___ our notes before continuing',
      blankAnswer: 'review',
      blankDistractors: ['table', 'blue'],
      tip: '"Let us" (Let\'s) is always followed by the base infinitive form of the verb ("review").'
    }
  ]
};

const MISTAKE_EXPLANATION_PREFIX: Record<LanguageCode, string> = {
  en: 'Key takeaway:',
  hi: 'मुख्य बात:',
  es: 'Punto clave:',
  fr: 'Point clé :',
  de: 'Wichtiger Hinweis:',
  ja: 'ポイント：',
  ar: 'الفكرة الأساسية:',
  pt: 'Ponto-chave:',
  zh: '要点提示：'
};

export function getExplanationInLearnerLang(
  tipEn: string,
  correctAnswer: string,
  learnerLang: LanguageCode
): string {
  const prefix = MISTAKE_EXPLANATION_PREFIX[learnerLang] || MISTAKE_EXPLANATION_PREFIX.en;
  if (learnerLang === 'en') return tipEn;

  const langHintByCode: Record<Exclude<LanguageCode, 'en'>, string> = {
    hi: `सही उत्तर "${correctAnswer}" है। ${prefix} ${tipEn}`,
    es: `La respuesta correcta es "${correctAnswer}". ${prefix} ${tipEn}`,
    fr: `La bonne réponse est « ${correctAnswer} ». ${prefix} ${tipEn}`,
    de: `Die richtige Antwort lautet „${correctAnswer}“. ${prefix} ${tipEn}`,
    ja: `正解は「${correctAnswer}」です。${prefix} ${tipEn}`,
    ar: `الإجابة الصحيحة هي "${correctAnswer}". ${prefix} ${tipEn}`,
    pt: `A resposta correta é "${correctAnswer}". ${prefix} ${tipEn}`,
    zh: `正确答案是「${correctAnswer}」。${prefix} ${tipEn}`
  };
  return langHintByCode[learnerLang] || tipEn;
}

export function getUnitsForLanguage(targetCode: LanguageCode): LanguageUnit[] {
  const seeds = LANGUAGE_UNIT_DATA[targetCode] || LANGUAGE_UNIT_DATA.es;
  const unitMeta: Array<{ title: string; subtitle: string; xp: number }> = [
    { title: 'Unit 1: Greetings & Courtesy', subtitle: 'Warm introductions and everyday respect', xp: 45 },
    { title: 'Unit 2: Everyday Requests & Gratitude', subtitle: 'Ordering, asking politely & saying thanks', xp: 55 },
    { title: 'Unit 3: Daily Habits & Expression', subtitle: 'Weather, learning goals & sentence rhythm', xp: 65 }
  ];

  return seeds.map((seed, idx) => {
    const meta = unitMeta[idx];
    const rotate = <T,>(arr: T[]) => {
      const copy = [...arr];
      const shift = idx % copy.length;
      return [...copy.slice(shift), ...copy.slice(0, shift)];
    };
    const otherPhrases = seeds
      .filter((_, sIdx) => sIdx !== idx)
      .map((s) => s.phrase);

    const exercises: LessonExercise[] = [
      {
        id: `${targetCode}_u${idx + 1}_mc1`,
        kind: 'multiple_choice',
        promptEn: 'What does this phrase mean?',
        targetPhrase: seed.phrase,
        romanization: seed.romanization,
        options: rotate([seed.english, ...seed.distractors]),
        correctAnswer: seed.english,
        grammarTip: seed.tip
      },
      {
        id: `${targetCode}_u${idx + 1}_reverse`,
        kind: 'multiple_choice',
        promptEn: `How do you say "${seed.english}"?`,
        targetPhrase: seed.romanization,
        options: rotate([seed.phrase, ...otherPhrases]),
        correctAnswer: seed.phrase,
        grammarTip: seed.tip
      },
      {
        id: `${targetCode}_u${idx + 1}_blank`,
        kind: 'fill_blank',
        promptEn: `Complete the phrase (${seed.english}):`,
        targetPhrase: seed.blankPrompt,
        romanization: seed.romanization,
        options: rotate([seed.blankAnswer, ...seed.blankDistractors]),
        correctAnswer: seed.blankAnswer,
        grammarTip: seed.tip
      },
      {
        id: `${targetCode}_u${idx + 1}_build`,
        kind: 'sentence_builder',
        promptEn: `Arrange the words for: "${seed.english}"`,
        targetPhrase: seed.romanization,
        options: rotate(seed.sentenceTokens),
        correctAnswer: seed.sentenceTokens.join(' '),
        grammarTip: seed.tip
      }
    ];

    return {
      id: `${targetCode}_unit_${idx + 1}`,
      number: idx + 1,
      title: meta.title,
      subtitle: meta.subtitle,
      xpReward: meta.xp,
      exercises
    };
  });
}
