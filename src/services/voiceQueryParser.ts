/**
 * Pure Voice Query Normalization, Hindi/Hinglish/Devanagari Quantity & Fraction Parser,
 * Multi-Item Splitter, and Pack-Size Compatibility Scorer.
 *
 * Kept free of React Native / Expo runtime imports so it can run in both app & Node tests.
 */

export type BaseMeasureUnit = 'g' | 'ml' | 'pc' | 'pkt';
export type ComparisonUnitLabel = 'kg' | 'L' | 'pc' | 'pkt';

export interface ParsedPackSize {
  rawUnit: string;
  amount: number;
  unit: string;
  baseAmount: number;
  baseUnit: BaseMeasureUnit | null;
  comparisonUnitLabel: ComparisonUnitLabel;
  /** Divisor to convert pack price into per-comparison-unit price (e.g. 0.5 for 500g -> ₹/kg) */
  comparisonDivisor: number;
}

export interface ExtractedQuery {
  rawQuery: string;
  cleanedQuery: string;
  tokens: string[];
  quantityValue?: number;
  quantityUnit?: string;
  quantityStr?: string;
  requestedBaseAmount?: number;
  requestedBaseUnit?: BaseMeasureUnit;
  canonicalConcepts: string[];
}

export interface PackCompatibilityResult {
  scoreDelta: number;
  recommendedPackCount: number;
  isExactMatch: boolean;
  isOversized: boolean;
}

/**
 * Universal Multilingual Pan-India Synonym Map.
 * Maps diverse regional dialects (Hindi, Hinglish, Devanagari, Marathi, Gujarati, English)
 * to canonical searchable concepts.
 */
export const MULTILINGUAL_SYNONYMS: Record<string, string[]> = {
  tomato: ['tamatar', 'tamaatar', 'tameta', 'tamate', 'tomato', 'tamator', 'tmatar', 'टमाटर', 'टोमॅटो', 'ટમેટા'],
  potato: ['aalu', 'aloo', 'aaloo', 'batata', 'potato', 'alu', 'indore potato', 'आलू', 'बटाटा', 'બટાટા'],
  onion: ['pyaaz', 'pyaz', 'pyaj', 'kanda', 'dungli', 'onion', 'piaz', 'प्याज', 'प्याज़', 'कांदा', 'ડુંગળી'],
  flour: ['atta', 'aata', 'chakki atta', 'flour', 'wheat flour', 'gahu pith', 'aashirvaad', 'sharbati', 'आटा', 'गहू पीठ', 'ઘઉંનો લોટ'],
  milk: ['doodh', 'dudh', 'milk', 'paal', 'dudha', 'taaza', 'amul taaza', 'amul gold', 'toned milk', 'full cream milk', 'दूध', 'દૂધ'],
  oil: ['tel', 'oil', 'refined oil', 'sarson tel', 'mustard oil', 'sunflower oil', 'mitha tel', 'fortune oil', 'तेल', 'તેલ'],
  sugar: ['cheeni', 'chini', 'shakkar', 'sakhar', 'sugar', 'khand', 'चीनी', 'शक्कर', 'साखर', 'ખાંડ'],
  ghee: ['ghee', 'desi ghee', 'tup', 'amul ghee', 'cow ghee', 'घी', 'तूप', 'ઘી'],
  paneer: ['paneer', 'panir', 'malai paneer', 'cottage cheese', 'पनीर', 'પનીર'],
  curd: ['dahi', 'curd', 'yogurt', 'dahi cup', 'दही'],
  rice: ['chawal', 'rice', 'tandool', 'chokha', 'basmati', 'kolam', 'चावल', 'तांदूळ', 'ચોખા'],
  dal: ['dal', 'daal', 'toor dal', 'tuvar dal', 'arhar dal', 'moong dal', 'chana dal', 'urad dal', 'masoor dal', 'दाल', 'દાળ'],
  ginger: ['adrak', 'adarak', 'ginger', 'ale', 'aadu', 'अदरक', 'आले', 'આદુ'],
  garlic: ['lahsun', 'lehsun', 'lasan', 'garlic', 'लहसुन', 'लसूण', 'લસણ'],
  lemon: ['nimbu', 'neembu', 'limbu', 'lemon', 'नींबू', 'लिंबू', 'લીંબુ'],
  chilli: ['mirchi', 'mirch', 'hari mirch', 'chilli', 'chili', 'green chilli', 'lal mirch', 'मिर्ची', 'हरी मिर्च', 'મરચાં'],
  coriander: ['dhaniya', 'dhania', 'hara dhaniya', 'dhaniya patta', 'coriander', 'cilantro', 'kothimbir', 'kothmir', 'धनिया', 'कोथिंबीर', 'કોથમીર'],
  spinach: ['palak', 'spinach', 'saag', 'पालक'],
  salt: ['namak', 'tata salt', 'salt', 'mith', 'मीठ', 'नमक', 'મીઠું'],
  tea: ['chai', 'chai patti', 'tea', 'chay', 'patti', 'चाय', 'ચા'],
  coffee: ['coffee', 'nescafe', 'bru', 'कॉफी'],
  bread: ['bread', 'pav', 'paav', 'ladi pav', 'burger bun', 'ब्रेड', 'पाव'],
  butter: ['butter', 'makhan', 'maska', 'makkhan', 'amul butter', 'मक्खन', 'માખણ'],
  biscuit: ['biscuit', 'biscuits', 'cookies', 'parle', 'good day', 'बिस्कुट'],
  soap: ['sabun', 'soap', 'bathing soap', 'dettol', 'lifebuoy', 'साबुन', 'સાબુ'],
  detergent: ['surf', 'surf excel', 'detergent', 'washing powder', 'tide', 'ariel', 'सर्फ'],
  egg: ['anda', 'ande', 'egg', 'eggs', 'अंडा', 'अंडे', 'ઈંડા'],
  // Popular vegetables
  bhindi: ['bhindi', 'bhendi', 'lady finger', 'okra', 'भिंडी'],
  cauliflower: ['cauliflower', 'gobhi', 'phool gobhi', 'gobi', 'गोभी', 'फूलगोभी'],
  cabbage: ['cabbage', 'patta gobhi', 'band gobhi', 'पत्ता गोभी'],
  brinjal: ['brinjal', 'baingan', 'began', 'eggplant', 'बैंगन'],
  lauki: ['lauki', 'bottle gourd', 'dudhi', 'ghiya', 'लौकी'],
  peas: ['peas', 'green peas', 'matar', 'हरे मटर', 'मटर'],
  carrot: ['carrot', 'gajar', 'गाजर'],
  capsicum: ['capsicum', 'shimla mirch', 'bell pepper', 'शिमला मिर्च'],
  cucumber: ['cucumber', 'kheera', 'kakdi', 'खीरा', 'ककड़ी'],
  karela: ['karela', 'bitter gourd', 'करेला'],
  pumpkin: ['pumpkin', 'kaddu', 'kashiphal', 'कद्दू'],
  radish: ['radish', 'mooli', 'muli', 'मूली'],
  sweet_potato: ['sweet potato', 'shakarkand', 'शकरकंद'],
  // Fruits
  banana: ['banana', 'kela', 'kele', 'केला', 'केले'],
  apple: ['apple', 'seb', 'sev', 'सेब'],
  mango: ['mango', 'aam', 'alphonso', 'kesar mango', 'आम'],
  orange: ['orange', 'santra', 'mosambi', 'संतरा', 'मौसंबी'],
  pomegranate: ['pomegranate', 'anar', 'anaar', 'अनार'],
  grapes: ['grapes', 'angoor', 'angur', 'अंगूर'],
  papaya: ['papaya', 'papita', 'पपीता'],
  watermelon: ['watermelon', 'tarbooz', 'tarbuj', 'तरबूज'],
  guava: ['guava', 'amrud', 'amrood', 'अमरूद'],
  pineapple: ['pineapple', 'ananas', 'अनानास'],
  chikoo: ['chikoo', 'sapota', 'cheeku', 'चीकू'],
  coconut: ['coconut', 'nariyal', 'tender coconut', 'नारियल'],
  // Staples, spices & pantry additions
  turmeric: ['haldi', 'turmeric', 'haldi powder', 'हल्दी'],
  cumin: ['jeera', 'jira', 'cumin', 'cumin seeds', 'जीरा'],
  besan: ['besan', 'gram flour', 'chana besan', 'बेसन'],
  poha: ['poha', 'chivda', 'flattened rice', 'पोहा'],
  suji: ['suji', 'sooji', 'rava', 'semolina', 'सूजी', 'रवा'],
  maida: ['maida', 'refined flour', 'all purpose flour', 'मैदा'],
  rajma: ['rajma', 'kidney beans', 'राजमा'],
  chana: ['chana', 'chole', 'kabuli chana', 'kala chana', 'chickpeas', 'चना', 'छोले'],
  cheese: ['cheese', 'amul cheese', 'cheese slice', 'cheese cube', 'mozzarella', 'चीज'],
  noodles: ['maggi', 'maggie', 'noodles', 'yippee', 'मैगी', 'नूडल्स'],
  mustard_seeds: ['rai', 'sarson', 'mustard seeds', 'राई', 'सरसों'],
  fenugreek: ['methi', 'kasuri methi', 'fenugreek', 'मेथी'],
  mint: ['pudina', 'mint', 'mint leaves', 'पुदीना'],
  // Chicken, mutton & seafood
  chicken: ['chicken', 'murga', 'chicken curry cut', 'boneless chicken', 'drumstick', 'keema', 'चिकन'],
  mutton: ['mutton', 'bakra', 'gosht', 'goat meat', 'mutton chops', 'mutton keema', 'मटन'],
  fish: ['fish', 'machli', 'rohu', 'katla', 'pomfret', 'surmai', 'मछली'],
  prawns: ['prawns', 'jhinga', 'shrimp', 'झींगा'],
};

/**
 * Filler stop words in Hinglish/Hindi.
 * NOTE: 'ek', 'do', 'teen' are intentionally NOT here so they parse as quantities;
 * trailing imperative verb 'do' ("tamatar de do" / "bhej do") is handled contextually.
 */
const FILLER_STOP_WORDS = new Set([
  'chahiye', 'dedo', 'bhejo', 'lao', 'mangwana', 'mangwa', 'de',
  'karo', 'mujhe', 'humko', 'kya', 'rate', 'bhav', 'price', 'sasta',
  'sabse', 'kamm', 'kam', 'low', 'best', 'store', 'dukan', 'dukaan',
  'give', 'me', 'please', 'want', 'need', 'send', 'dikhao', 'show',
  'hai', 'ki', 'ka', 'ke', 'se', 'with', 'bhar', 'wala', 'wali', 'wale',
  'dena', 'kar', 'doji', 'bhaiya', 'dijiye',
]);

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

const DEVANAGARI_WORD_REPLACEMENTS: Array<[RegExp, string]> = [
  [/किलोग्राम|किलो/g, ' kg '],
  [/ग्राम/g, ' g '],
  [/मिलीलीटर|मिली/g, ' ml '],
  [/लीटर|लिटर/g, ' litre '],
  [/पैकेट|पैकिट/g, ' packet '],
  [/पीस|नग/g, ' pc '],
  [/दर्जन/g, ' darjan '],
  [/आधा|आधी/g, ' aadha '],
  [/पाव|पांव/g, ' paav '],
  [/डेढ़|डेढ/g, ' dedh '],
  [/ढाई|अढ़ाई/g, ' dhai '],
  [/सवा/g, ' sava '],
  [/पौने/g, ' paune '],
  [/साढ़े|साढे/g, ' sadhe '],
  [/एक/g, ' ek '],
  [/दो/g, ' do '],
  [/तीन/g, ' teen '],
  [/चार/g, ' char '],
  [/पांच|पाँच/g, ' paanch '],
  [/छह|छे/g, ' chhe '],
  [/सात/g, ' saat '],
  [/आठ/g, ' aath '],
  [/नौ/g, ' nau '],
  [/दस/g, ' das '],
  [/और|तथा/g, ' aur '],
  [/चाहिए/g, ' chahiye '],
  [/दे दो|देदो/g, ' de do '],
];

const WHOLE_NUMBER_WORDS: Record<string, number> = {
  ek: 1,
  one: 1,
  do: 2,
  two: 2,
  teen: 3,
  three: 3,
  char: 4,
  chaar: 4,
  four: 4,
  paanch: 5,
  panch: 5,
  five: 5,
  chhe: 6,
  che: 6,
  six: 6,
  saat: 7,
  seven: 7,
  aath: 8,
  eight: 8,
  nau: 9,
  nine: 9,
  das: 10,
  ten: 10,
  gyarah: 11,
  barah: 12,
};

const FRACTION_WORDS: Record<string, number> = {
  aadha: 0.5,
  adha: 0.5,
  half: 0.5,
  dedh: 1.5,
  dhai: 2.5,
  dhaai: 2.5,
  sava: 1.25,
  sawa: 1.25,
  paune: 0.75,
};

const UNIT_ALIASES: Record<string, { canonical: string; baseUnit: BaseMeasureUnit; multiplier: number }> = {
  kg: { canonical: 'kg', baseUnit: 'g', multiplier: 1000 },
  kilo: { canonical: 'kg', baseUnit: 'g', multiplier: 1000 },
  kilos: { canonical: 'kg', baseUnit: 'g', multiplier: 1000 },
  kilogram: { canonical: 'kg', baseUnit: 'g', multiplier: 1000 },
  kilograms: { canonical: 'kg', baseUnit: 'g', multiplier: 1000 },
  g: { canonical: 'g', baseUnit: 'g', multiplier: 1 },
  gm: { canonical: 'g', baseUnit: 'g', multiplier: 1 },
  gms: { canonical: 'g', baseUnit: 'g', multiplier: 1 },
  gram: { canonical: 'g', baseUnit: 'g', multiplier: 1 },
  grams: { canonical: 'g', baseUnit: 'g', multiplier: 1 },
  l: { canonical: 'l', baseUnit: 'ml', multiplier: 1000 },
  ltr: { canonical: 'l', baseUnit: 'ml', multiplier: 1000 },
  ltrs: { canonical: 'l', baseUnit: 'ml', multiplier: 1000 },
  litre: { canonical: 'l', baseUnit: 'ml', multiplier: 1000 },
  litres: { canonical: 'l', baseUnit: 'ml', multiplier: 1000 },
  liter: { canonical: 'l', baseUnit: 'ml', multiplier: 1000 },
  liters: { canonical: 'l', baseUnit: 'ml', multiplier: 1000 },
  ml: { canonical: 'ml', baseUnit: 'ml', multiplier: 1 },
  packet: { canonical: 'pkt', baseUnit: 'pkt', multiplier: 1 },
  packets: { canonical: 'pkt', baseUnit: 'pkt', multiplier: 1 },
  pkt: { canonical: 'pkt', baseUnit: 'pkt', multiplier: 1 },
  pkts: { canonical: 'pkt', baseUnit: 'pkt', multiplier: 1 },
  pc: { canonical: 'pc', baseUnit: 'pc', multiplier: 1 },
  pcs: { canonical: 'pc', baseUnit: 'pc', multiplier: 1 },
  piece: { canonical: 'pc', baseUnit: 'pc', multiplier: 1 },
  pieces: { canonical: 'pc', baseUnit: 'pc', multiplier: 1 },
  dozen: { canonical: 'dozen', baseUnit: 'pc', multiplier: 12 },
  darjan: { canonical: 'dozen', baseUnit: 'pc', multiplier: 12 },
  darzan: { canonical: 'dozen', baseUnit: 'pc', multiplier: 12 },
};

const BREAD_CONTEXT_WORDS = new Set(['bread', 'laadi', 'ladi', 'bun', 'bhaji', 'vada', 'butter', 'misal']);
const VERB_BEFORE_DO = new Set(['de', 'bhej', 'la', 'kar', 'send', 'give', 'rakh', 'dal', 'daal']);

const DEVANAGARI_ROMAN_WORDS: Record<string, string> = {
  किलोग्राम: 'kg',
  किलो: 'kg',
  ग्राम: 'g',
  मिलीलीटर: 'ml',
  मिली: 'ml',
  लीटर: 'litre',
  लिटर: 'litre',
  पैकेट: 'packet',
  पैकिट: 'packet',
  पीस: 'pc',
  नग: 'pc',
  दर्जन: 'dozen',
  आधा: 'aadha',
  आधी: 'aadha',
  पाव: 'paav',
  पांव: 'paav',
  डेढ़: 'dedh',
  डेढ: 'dedh',
  ढाई: 'dhai',
  अढ़ाई: 'dhai',
  सवा: 'sava',
  पौने: 'paune',
  साढ़े: 'sadhe',
  साढे: 'sadhe',
  एक: 'ek',
  दो: 'do',
  तीन: 'teen',
  चार: 'char',
  पांच: 'paanch',
  पाँच: 'paanch',
  छह: 'chhe',
  छे: 'chhe',
  सात: 'saat',
  आठ: 'aath',
  नौ: 'nau',
  दस: 'das',
  और: 'aur',
  तथा: 'aur',
  चाहिए: 'chahiye',
  देदो: 'de do',
  दे: 'de',
  कार्ट: 'cart',
  दिखाओ: 'dikhao',
  दिखाइए: 'dikhao',
  खोलो: 'kholo',
  खोलिए: 'kholo',
  खाली: 'khali',
  साफ़: 'saaf',
  साफ: 'saaf',
  करो: 'karo',
  करिए: 'karo',
  कर: 'kar',
  हटाओ: 'hatao',
  हटा: 'hata',
  निकालो: 'nikalo',
  निकाल: 'nikal',
  वापस: 'wapas',
  इसको: 'isko',
  इसे: 'ise',
  यह: 'ye',
  ये: 'ye',
  डालो: 'daalo',
  डाल: 'dal',
  भी: 'bhi',
  सब: 'sab',
  मेरा: 'mera',
  से: 'se',
  को: 'ko',
  आलू: 'aloo',
};

const DEVANAGARI_SYNONYM_MAP: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const [concept, variants] of Object.entries(MULTILINGUAL_SYNONYMS)) {
    const romanLabel = variants.find((v) => /^[a-z0-9\s-]+$/i.test(v)) || concept;
    for (const variant of variants) {
      if (/[\u0900-\u097F]/.test(variant) && !variant.includes(' ')) {
        map[variant] = romanLabel;
      }
    }
  }
  return map;
})();

const DEVA_INDEP_VOWELS: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ऋ: 'ri',
  ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au',
};

const DEVA_MATRAS: Record<string, string> = {
  'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri',
};

const DEVA_CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v',
  श: 'sh', ष: 'sh', स: 's', ह: 'h',
  क़: 'q', ख़: 'kh', ग़: 'gh', ज़: 'z', ड़: 'r', ढ़: 'rh', फ़: 'f', य़: 'y',
  ळ: 'l',
};

function transliterateDevanagariWord(word: string): string {
  const chars = Array.from(word);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];

    if (next === '़') {
      const combined = `${ch}़`;
      if (DEVA_CONSONANTS[combined]) {
        const mapped = DEVA_CONSONANTS[combined];
        out += mapped;
        i += 1;
        const afterNukta = chars[i + 1];
        if (afterNukta && DEVA_MATRAS[afterNukta]) {
          out += DEVA_MATRAS[afterNukta];
          i += 1;
        } else if (afterNukta === '्') {
          i += 1;
        } else if (afterNukta && DEVA_CONSONANTS[afterNukta] && i + 1 < chars.length - 1) {
          out += 'a';
        }
        continue;
      }
    }

    if (DEVA_INDEP_VOWELS[ch]) {
      out += DEVA_INDEP_VOWELS[ch];
      continue;
    }
    if (DEVA_MATRAS[ch]) {
      out += DEVA_MATRAS[ch];
      continue;
    }
    if (ch === 'ं' || ch === 'ँ') {
      out += 'n';
      continue;
    }
    if (ch === 'ः') {
      out += 'h';
      continue;
    }
    if (ch === '्' || ch === '़') {
      continue;
    }
    if (DEVA_CONSONANTS[ch]) {
      out += DEVA_CONSONANTS[ch];
      if (next && DEVA_MATRAS[next]) {
        out += DEVA_MATRAS[next];
        i += 1;
      } else if (next === '्') {
        i += 1;
      } else if (next && (DEVA_CONSONANTS[next] || next === 'ं' || next === 'ँ')) {
        out += 'a';
      }
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * Formats transcripts containing Devanagari into readable Roman/English words for display
 * and keyboard-friendly word-pill editing, while keeping pure English/Roman text untouched.
 */
export function formatTranscriptToRomanDisplay(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed || !/[\u0900-\u097F]/.test(trimmed)) {
    return trimmed;
  }

  const withLatinDigits = trimmed.replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS[ch] ?? ch);
  return withLatinDigits
    .split(/\s+/)
    .filter(Boolean)
    .map((tok) => {
      if (!/[\u0900-\u097F]/.test(tok)) return tok;
      const stripped = tok.replace(/[.,!?]+$/g, '');
      const trailingPunct = tok.slice(stripped.length);
      const mapped =
        DEVANAGARI_ROMAN_WORDS[stripped] ||
        DEVANAGARI_SYNONYM_MAP[stripped] ||
        transliterateDevanagariWord(stripped);
      return `${mapped}${trailingPunct}`;
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes Devanagari digits/words into ASCII & Hinglish equivalents while keeping
 * Devanagari food names intact for direct name_hi matching.
 */
export function normalizeUtteranceText(input: string): string {
  let out = (input || '').trim().toLowerCase();

  // 1. Convert Devanagari numerals ०-९ to Latin 0-9
  out = out.replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS[ch] ?? ch);

  // 2. Replace common Devanagari unit/fraction/number words
  for (const [pattern, replacement] of DEVANAGARI_WORD_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }

  // 3. Separate joined number+unit tokens like "1kg", "500g", "1.5ltr", preserving decimal points
  out = out.replace(/(\d+(?:\.\d+)?)([a-zA-Z]+)/g, '$1 $2');

  // 4. Remove punctuation except decimal dots between digits, commas, '&', plus keep Devanagari/Gujarati
  out = out.replace(/(?<!\d)\.(?!\d)/g, ' ');
  out = out.replace(/[^\w\s.,&\u0900-\u097F\u0A80-\u0AFF]/g, ' ');

  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Splits a multi-item voice utterance on commas, '&', 'aur', 'and', 'tatha'.
 */
export function splitMultiItemUtterance(input: string): string[] {
  const normalized = normalizeUtteranceText(input);
  if (!normalized) return [];

  const clauses = normalized
    .split(/\s*(?:,|&|\baur\b|\band\b|\btatha\b)\s*/i)
    .map((c) => c.trim())
    .filter(Boolean);

  return clauses.length > 0 ? clauses : [normalized];
}

/**
 * Parses a product pack label like "500 g", "1 kg", "250ml", "1 L", "12 pcs", "1 pkt"
 * into comparable base measures.
 */
export function parsePackSize(unitStr?: string): ParsedPackSize {
  const rawUnit = (unitStr || '1 unit').trim();
  const normalized = normalizeUtteranceText(rawUnit);

  const match = normalized.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)/);
  if (match) {
    const amount = parseFloat(match[1]);
    const unitToken = match[2].toLowerCase();
    const info = UNIT_ALIASES[unitToken];
    if (info && Number.isFinite(amount) && amount > 0) {
      const baseAmount = amount * info.multiplier;
      if (info.baseUnit === 'g') {
        return {
          rawUnit,
          amount,
          unit: info.canonical,
          baseAmount,
          baseUnit: 'g',
          comparisonUnitLabel: 'kg',
          comparisonDivisor: baseAmount / 1000,
        };
      }
      if (info.baseUnit === 'ml') {
        return {
          rawUnit,
          amount,
          unit: info.canonical,
          baseAmount,
          baseUnit: 'ml',
          comparisonUnitLabel: 'L',
          comparisonDivisor: baseAmount / 1000,
        };
      }
      if (info.baseUnit === 'pc') {
        return {
          rawUnit,
          amount,
          unit: info.canonical,
          baseAmount,
          baseUnit: 'pc',
          comparisonUnitLabel: 'pc',
          comparisonDivisor: baseAmount,
        };
      }
      return {
        rawUnit,
        amount,
        unit: info.canonical,
        baseAmount,
        baseUnit: 'pkt',
        comparisonUnitLabel: 'pkt',
        comparisonDivisor: amount,
      };
    }
  }

  // Handle unit without leading numeric amount (e.g., "kg", "dozen")
  const bareInfo = UNIT_ALIASES[normalized.toLowerCase()];
  if (bareInfo) {
    const baseAmount = bareInfo.multiplier;
    const comparisonUnitLabel: ComparisonUnitLabel =
      bareInfo.baseUnit === 'g'
        ? 'kg'
        : bareInfo.baseUnit === 'ml'
        ? 'L'
        : bareInfo.baseUnit === 'pc'
        ? 'pc'
        : 'pkt';
    const comparisonDivisor =
      bareInfo.baseUnit === 'g' || bareInfo.baseUnit === 'ml' ? baseAmount / 1000 : baseAmount;
    return {
      rawUnit,
      amount: 1,
      unit: bareInfo.canonical,
      baseAmount,
      baseUnit: bareInfo.baseUnit,
      comparisonUnitLabel,
      comparisonDivisor,
    };
  }

  return {
    rawUnit,
    amount: 1,
    unit: rawUnit.toLowerCase(),
    baseAmount: 1,
    baseUnit: 'pkt',
    comparisonUnitLabel: 'pkt',
    comparisonDivisor: 1,
  };
}

/**
 * Levenshtein Distance for fuzzy typo tolerance.
 */
export function calculateLevenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }

  return dp[m][n];
}

export function calculateSimilarity(s1: string, s2: string): number {
  const longer = s1.length > s2.length ? s1 : s2;
  const shorter = s1.length > s2.length ? s2 : s1;
  const longerLength = longer.length;
  if (longerLength === 0) return 1.0;

  return (longerLength - calculateLevenshteinDistance(longer, shorter)) / longerLength;
}

function resolveCanonicalConceptsFromTokens(tokens: string[]): string[] {
  const canonicalConcepts: string[] = [];

  for (const token of tokens) {
    for (const [concept, synonyms] of Object.entries(MULTILINGUAL_SYNONYMS)) {
      const exactOrClose =
        concept === token ||
        synonyms.some((s) => s === token || (token.length >= 3 && calculateSimilarity(s, token) >= 0.85));
      if (exactOrClose && !canonicalConcepts.includes(concept)) {
        canonicalConcepts.push(concept);
      }
    }
  }

  return canonicalConcepts;
}

/**
 * Parses a single clause (e.g., "aadha kilo pyaaz" or "paav dhaniya") into quantity, unit & concepts.
 */
export function parseSingleVoiceClause(clause: string): ExtractedQuery {
  const normalized = normalizeUtteranceText(clause);
  const rawTokens = normalized
    .replace(/,/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (rawTokens.length === 0) {
    return {
      rawQuery: clause.trim().toLowerCase(),
      cleanedQuery: '',
      tokens: [],
      canonicalConcepts: [],
    };
  }

  // Decide if "paav"/"pav" acts as 250g weight or bread item in this clause
  const hasExplicitBreadContext = rawTokens.some((t) => BREAD_CONTEXT_WORDS.has(t));
  const hasOtherFoodWord = rawTokens.some(
    (t) =>
      t !== 'pav' &&
      t !== 'paav' &&
      !FILLER_STOP_WORDS.has(t) &&
      !BREAD_CONTEXT_WORDS.has(t) &&
      !(t in UNIT_ALIASES) &&
      !(t in WHOLE_NUMBER_WORDS) &&
      !(t in FRACTION_WORDS) &&
      !(/^\d+(?:\.\d+)?$/.test(t))
  );
  const hasUnitAfterPaav = rawTokens.some(
    (t, idx) =>
      (t === 'pav' || t === 'paav') &&
      rawTokens[idx + 1] != null &&
      (rawTokens[idx + 1] in UNIT_ALIASES || rawTokens[idx + 1] === 'bhar')
  );
  const treatPaavAsQuarterKg =
    !hasExplicitBreadContext &&
    (rawTokens.includes('paav') || rawTokens.includes('pav')) &&
    (hasOtherFoodWord || hasUnitAfterPaav);

  const consumedIndices = new Set<number>();
  let quantityValue: number | undefined;
  let quantityUnit: string | undefined;
  let requestedBaseAmount: number | undefined;
  let requestedBaseUnit: BaseMeasureUnit | undefined;

  for (let i = 0; i < rawTokens.length; i++) {
    if (consumedIndices.has(i)) continue;
    const tok = rawTokens[i];
    const nextTok = rawTokens[i + 1];
    const prevTok = i > 0 ? rawTokens[i - 1] : undefined;

    // Context guard for Hindi verb "do" ("tamatar de do", "aalu do" at end with no unit)
    if (tok === 'do') {
      const precededByVerb = prevTok != null && VERB_BEFORE_DO.has(prevTok);
      const isTrailingBareVerb = i === rawTokens.length - 1 && i > 0;
      if (precededByVerb || isTrailingBareVerb) {
        consumedIndices.add(i);
        continue;
      }
    }

    // 1. Numeric token ("1", "1.5", "500")
    if (/^\d+(?:\.\d+)?$/.test(tok)) {
      const num = parseFloat(tok);
      if (Number.isFinite(num) && num > 0) {
        quantityValue = num;
        consumedIndices.add(i);
        if (nextTok && nextTok in UNIT_ALIASES) {
          const info = UNIT_ALIASES[nextTok];
          quantityUnit = info.canonical;
          requestedBaseAmount = num * info.multiplier;
          requestedBaseUnit = info.baseUnit;
          consumedIndices.add(i + 1);
        } else if (treatPaavAsQuarterKg && (nextTok === 'paav' || nextTok === 'pav')) {
          quantityValue = num * 0.25;
          quantityUnit = 'kg';
          requestedBaseAmount = num * 250;
          requestedBaseUnit = 'g';
          consumedIndices.add(i + 1);
        }
        continue;
      }
    }

    // 2. Compound modifiers: "sava <num>", "paune <num>", "sadhe <num>"
    if (tok === 'sava' || tok === 'sawa' || tok === 'paune' || tok === 'sadhe') {
      const nextWhole = nextTok ? WHOLE_NUMBER_WORDS[nextTok] : undefined;
      let val = tok === 'sadhe' ? 1.5 : FRACTION_WORDS[tok] ?? 1;
      consumedIndices.add(i);
      if (nextWhole !== undefined) {
        if (tok === 'sava' || tok === 'sawa') val = nextWhole + 0.25;
        else if (tok === 'paune') val = Math.max(0.25, nextWhole - 0.25);
        else val = nextWhole + 0.5;
        consumedIndices.add(i + 1);
      }
      quantityValue = val;
      const unitCandidateIdx = nextWhole !== undefined ? i + 2 : i + 1;
      const unitTok = rawTokens[unitCandidateIdx];
      if (unitTok && unitTok in UNIT_ALIASES) {
        const info = UNIT_ALIASES[unitTok];
        quantityUnit = info.canonical;
        requestedBaseAmount = val * info.multiplier;
        requestedBaseUnit = info.baseUnit;
        consumedIndices.add(unitCandidateIdx);
      }
      continue;
    }

    // 3. Single fraction word ("aadha", "dedh", "dhai")
    if (tok in FRACTION_WORDS) {
      const val = FRACTION_WORDS[tok];
      quantityValue = val;
      consumedIndices.add(i);
      if (nextTok && nextTok in UNIT_ALIASES) {
        const info = UNIT_ALIASES[nextTok];
        quantityUnit = info.canonical;
        requestedBaseAmount = val * info.multiplier;
        requestedBaseUnit = info.baseUnit;
        consumedIndices.add(i + 1);
      }
      continue;
    }

    // 4. Quarter kg weight ("paav dhaniya", "paav kilo pyaaz")
    if (treatPaavAsQuarterKg && (tok === 'paav' || tok === 'pav')) {
      quantityValue = 0.25;
      quantityUnit = 'kg';
      requestedBaseAmount = 250;
      requestedBaseUnit = 'g';
      consumedIndices.add(i);
      if (nextTok && (nextTok === 'kg' || nextTok === 'kilo' || nextTok === 'bhar')) {
        consumedIndices.add(i + 1);
      }
      continue;
    }

    // 5. Whole number words ("ek", "do", "teen", "char", "paanch", ...)
    if (tok in WHOLE_NUMBER_WORDS) {
      const val = WHOLE_NUMBER_WORDS[tok];
      consumedIndices.add(i);
      if (treatPaavAsQuarterKg && (nextTok === 'paav' || nextTok === 'pav')) {
        quantityValue = val * 0.25;
        quantityUnit = 'kg';
        requestedBaseAmount = val * 250;
        requestedBaseUnit = 'g';
        consumedIndices.add(i + 1);
      } else if (nextTok && nextTok in UNIT_ALIASES) {
        const info = UNIT_ALIASES[nextTok];
        quantityValue = val;
        quantityUnit = info.canonical;
        requestedBaseAmount = val * info.multiplier;
        requestedBaseUnit = info.baseUnit;
        consumedIndices.add(i + 1);
      } else {
        quantityValue = val;
      }
      continue;
    }

    // 6. Bare unit like "darjan kela" -> 12 pc
    if (tok in UNIT_ALIASES) {
      const info = UNIT_ALIASES[tok];
      if (info.canonical === 'dozen') {
        quantityValue = quantityValue ?? 1;
        quantityUnit = 'dozen';
        requestedBaseAmount = (quantityValue ?? 1) * 12;
        requestedBaseUnit = 'pc';
        quantityValue = requestedBaseAmount;
      } else if (!quantityUnit) {
        quantityUnit = info.canonical;
        requestedBaseAmount = (quantityValue ?? 1) * info.multiplier;
        requestedBaseUnit = info.baseUnit;
      }
      consumedIndices.add(i);
    }
  }

  // Format human-friendly quantityStr
  let quantityStr: string | undefined;
  if (quantityValue !== undefined || quantityUnit !== undefined) {
    if (quantityUnit === 'dozen' && requestedBaseAmount !== undefined) {
      quantityStr = `${requestedBaseAmount} pc`;
      quantityUnit = 'pc';
      quantityValue = requestedBaseAmount;
    } else if (quantityValue !== undefined && quantityUnit) {
      quantityStr = `${quantityValue} ${quantityUnit}`;
    } else if (quantityValue !== undefined) {
      quantityStr = `${quantityValue}`;
    } else if (quantityUnit) {
      quantityStr = quantityUnit;
    }
  }

  const remainingTokens = rawTokens.filter(
    (t, idx) => !consumedIndices.has(idx) && !FILLER_STOP_WORDS.has(t)
  );
  const searchTokens =
    remainingTokens.length > 0
      ? remainingTokens
      : rawTokens.filter((t, idx) => !consumedIndices.has(idx));

  const canonicalConcepts = resolveCanonicalConceptsFromTokens(searchTokens);

  return {
    rawQuery: clause.trim().toLowerCase(),
    cleanedQuery: searchTokens.join(' '),
    tokens: searchTokens,
    quantityValue,
    quantityUnit,
    quantityStr,
    requestedBaseAmount,
    requestedBaseUnit,
    canonicalConcepts,
  };
}

/**
 * Splits multi-item voice/text utterances ("1kg tamatar, aadha kilo pyaaz aur 2 packet doodh")
 * and returns an array of structured parsed item queries.
 */
export function parseVoiceQuery(input: string): ExtractedQuery[] {
  const clauses = splitMultiItemUtterance(input);
  if (clauses.length === 0) return [];

  return clauses
    .map(parseSingleVoiceClause)
    .filter((q) => q.cleanedQuery.length > 0 || q.canonicalConcepts.length > 0);
}

/**
 * Scores how well a catalog SKU's pack size satisfies the user's spoken quantity & unit.
 * Example: "aadha kilo pyaaz" (500g) prefers 500g or 2x250g over a 1kg pack.
 */
export function scorePackCompatibility(
  parsed: ExtractedQuery,
  itemUnitStr?: string
): PackCompatibilityResult {
  if (!parsed.requestedBaseAmount || !parsed.requestedBaseUnit) {
    return {
      scoreDelta: 0,
      recommendedPackCount: 1,
      isExactMatch: false,
      isOversized: false,
    };
  }

  const pack = parsePackSize(itemUnitStr);
  if (!pack.baseUnit || pack.baseUnit !== parsed.requestedBaseUnit) {
    return {
      scoreDelta: 0,
      recommendedPackCount: 1,
      isExactMatch: false,
      isOversized: false,
    };
  }

  const req = parsed.requestedBaseAmount;
  const itemBase = pack.baseAmount;
  const tolerance = 0.01;

  if (Math.abs(itemBase - req) <= tolerance) {
    return {
      scoreDelta: 6.0,
      recommendedPackCount: 1,
      isExactMatch: true,
      isOversized: false,
    };
  }

  if (itemBase < req) {
    const ratio = req / itemBase;
    const rounded = Math.round(ratio);
    if (Math.abs(ratio - rounded) <= 0.05 && rounded <= 6) {
      return {
        scoreDelta: 3.5,
        recommendedPackCount: rounded,
        isExactMatch: false,
        isOversized: false,
      };
    }
    return {
      scoreDelta: 1.0,
      recommendedPackCount: Math.max(1, Math.ceil(ratio)),
      isExactMatch: false,
      isOversized: false,
    };
  }

  // Pack is larger than what the user asked for (e.g. 1kg pack when user asked for 500g)
  return {
    scoreDelta: -2.0,
    recommendedPackCount: 1,
    isExactMatch: false,
    isOversized: true,
  };
}
