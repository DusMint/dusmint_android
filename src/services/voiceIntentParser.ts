import {
  type BaseMeasureUnit,
  type ExtractedQuery,
  normalizeUtteranceText,
  parseSingleVoiceClause,
  parseVoiceQuery,
} from './voiceQueryParser';

export type VoiceIntentType =
  | 'SHOW_CART'
  | 'CLEAR_CART'
  | 'UNDO'
  | 'REMOVE'
  | 'UPDATE_QTY'
  | 'ADD'
  | 'SEARCH';

export interface ParsedVoiceIntent {
  type: VoiceIntentType;
  rawTranscript: string;
  normalizedTranscript: string;
  parsedItems: ExtractedQuery[];
  targetItemQuery?: string;
  targetParsedQuery?: ExtractedQuery;
  usesPronoun: boolean;
  quantityDelta?: number;
  targetQuantity?: number;
  targetUnit?: string;
  targetRequestedBaseAmount?: number;
  targetRequestedBaseUnit?: BaseMeasureUnit;
  isNoiseOrEmpty: boolean;
}

const DEVANAGARI_INTENT_REPLACEMENTS: Array<[RegExp, string]> = [
  [/कार्ट/g, ' cart '],
  [/दिखाओ|दिखाइए|दिखाना/g, ' dikhao '],
  [/खोलो|खोलिए/g, ' kholo '],
  [/खाली/g, ' khali '],
  [/साफ़|साफ/g, ' saaf '],
  [/करो|करिए/g, ' karo '],
  [/कर\b|कर(?= )/g, ' kar '],
  [/हटाओ|हटा/g, ' hata '],
  [/निकालो|निकाल/g, ' nikal '],
  [/वापस/g, ' wapas '],
  [/इसको/g, ' isko '],
  [/इसे/g, ' ise '],
  [/यह|ये/g, ' ye '],
  [/डालो|डाल/g, ' daalo '],
  [/भी/g, ' bhi '],
  [/सब/g, ' sab '],
  [/मेरा/g, ' mera '],
  [/से/g, ' se '],
  [/को/g, ' ko '],
];

const PRONOUN_TOKENS = new Set(['isko', 'ise', 'isse', 'is', 'ye', 'yeh', 'isme', 'it', 'this']);
const PURE_NOISE_TOKENS = new Set(['uh', 'uhh', 'um', 'umm', 'hm', 'hmm', 'err', 'er', 'ah', 'ahh', 'oh']);

/**
 * Extends Phase 1 normalization with Devanagari conversational command verbs/pronouns
 * so regex intent rules operate identically across Devanagari, Hinglish, and English.
 */
export function normalizeIntentTranscript(rawInput: string): string {
  let text = (rawInput || '').trim();
  for (const [pattern, replacement] of DEVANAGARI_INTENT_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }
  return normalizeUtteranceText(text);
}

function isPureNoiseTranscript(raw: string, normalized: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 2 || !normalized) {
    return true;
  }

  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  const nonNoiseTokens = tokens.filter((t) => !PURE_NOISE_TOKENS.has(t));
  if (nonNoiseTokens.length === 0) return true;

  const hasMeaningfulWord = nonNoiseTokens.some(
    (t) => /[\p{L}\u0900-\u097F\u0A80-\u0AFF]{2,}/u.test(t) || /^\d+$/.test(t)
  );
  return !hasMeaningfulWord;
}

function extractQuantitySpec(fragment: string): {
  quantityValue?: number;
  quantityUnit?: string;
  requestedBaseAmount?: number;
  requestedBaseUnit?: BaseMeasureUnit;
  remainderText: string;
} {
  const parsed = parseSingleVoiceClause(fragment);
  return {
    quantityValue: parsed.quantityValue,
    quantityUnit: parsed.quantityUnit,
    requestedBaseAmount: parsed.requestedBaseAmount,
    requestedBaseUnit: parsed.requestedBaseUnit,
    remainderText: parsed.cleanedQuery,
  };
}

/**
 * Deterministic rule-based intent parser (zero LLM) supporting Hinglish, Hindi Devanagari,
 * and English follow-up shopping commands.
 */
export function parseVoiceIntent(rawInput: string): ParsedVoiceIntent {
  const normalized = normalizeIntentTranscript(rawInput);

  if (isPureNoiseTranscript(rawInput, normalized)) {
    return {
      type: 'SEARCH',
      rawTranscript: rawInput,
      normalizedTranscript: normalized,
      parsedItems: [],
      usesPronoun: false,
      isNoiseOrEmpty: true,
    };
  }

  // 1. CLEAR_CART (check before REMOVE / SHOW_CART so "cart khali karo" & "sab hata do" match here)
  if (
    /\b(?:cart\s+(?:khali|saaf|clear|empty|delete)|(?:khali|saaf|clear|empty|delete)\s+(?:the\s+|my\s+)?cart|sab\s+(?:items?\s+)?hata\s*do(?:\s+cart\s+se)?|remove\s+all(?:\s+items)?(?:\s+from\s+cart)?)\b/i.test(
      normalized
    )
  ) {
    return {
      type: 'CLEAR_CART',
      rawTranscript: rawInput,
      normalizedTranscript: normalized,
      parsedItems: [],
      usesPronoun: false,
      isNoiseOrEmpty: false,
    };
  }

  // 2. SHOW_CART
  if (
    /\b(?:cart\s+(?:dikhao|dikha|kholo|khol|dekho|dekhna|batao)|(?:dikhao|kholo|show|open|view|check|go\s+to)\s+(?:the\s+|my\s+)?cart|mera\s+cart|my\s+cart)\b/i.test(
      normalized
    )
  ) {
    return {
      type: 'SHOW_CART',
      rawTranscript: rawInput,
      normalizedTranscript: normalized,
      parsedItems: [],
      usesPronoun: false,
      isNoiseOrEmpty: false,
    };
  }

  // 3. UNDO
  if (
    /\b(?:undo(?:\s+that|\s+last)?|wapas\s+(?:karo|kar\s*do|laao|lao|le\s*lo)|pehle\s+jaisa(?:\s+karo)?|revert(?:\s+that)?|galti\s+se\s+ho\s+gaya)\b/i.test(
      normalized
    )
  ) {
    return {
      type: 'UNDO',
      rawTranscript: rawInput,
      normalizedTranscript: normalized,
      parsedItems: [],
      usesPronoun: false,
      isNoiseOrEmpty: false,
    };
  }

  // 4. REMOVE ("pyaaz hata do", "remove onion", "tamatar nikal do", "cart se aloo cancel karo")
  const removeHindiMatch = normalized.match(
    /^(?:cart\s+se\s+)?(.+?)\s+(?:ko\s+)?(?:hata\s*do|hatao|hatana|nikal\s*do|nikalo|cancel\s*karo|cancel\s*kar\s*do|remove\s*karo|delete\s*karo)\s*$/i
  );
  const removeEngMatch = normalized.match(
    /^(?:please\s+)?(?:remove|delete|drop|cancel)\s+(?:from\s+cart\s+)?(.+?)(?:\s+from\s+(?:my\s+)?cart)?\s*$/i
  );
  const removeTargetRaw = (removeHindiMatch?.[1] || removeEngMatch?.[1] || '')
    .replace(/\b(?:cart|se|ko|mera|my|the|please)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (removeTargetRaw) {
    const usesPronoun = PRONOUN_TOKENS.has(removeTargetRaw);
    const targetParsedQuery = usesPronoun ? undefined : parseSingleVoiceClause(removeTargetRaw);
    return {
      type: 'REMOVE',
      rawTranscript: rawInput,
      normalizedTranscript: normalized,
      parsedItems: [],
      targetItemQuery: usesPronoun ? undefined : removeTargetRaw,
      targetParsedQuery,
      usesPronoun,
      isNoiseOrEmpty: false,
    };
  }

  // 5a. UPDATE_QTY Relative ("ek aur", "1 aur", "one more", "isko ek aur kar do", "aloo ek aur")
  const relativeMoreMatch = normalized.match(
    /^(?:(.*?)\s+)?(?:(?:ek|1|one)\s+(?:aur|more)|aur\s+(?:ek|1)|badha\s*do|increase(?:\s+quantity)?)(?:\s+(?:daalo|dal\s*do|kar\s*do|karo|bhi|please))?\s*$/i
  );
  if (relativeMoreMatch) {
    const prefix = (relativeMoreMatch[1] || '')
      .replace(/\b(?:ko|me|add|make|please)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const usesPronoun = !prefix || prefix.split(/\s+/).every((t) => PRONOUN_TOKENS.has(t));
    return {
      type: 'UPDATE_QTY',
      rawTranscript: rawInput,
      normalizedTranscript: normalized,
      parsedItems: [],
      targetItemQuery: usesPronoun ? undefined : prefix,
      targetParsedQuery: usesPronoun ? undefined : parseSingleVoiceClause(prefix),
      usesPronoun,
      quantityDelta: 1,
      isNoiseOrEmpty: false,
    };
  }

  // 5b. UPDATE_QTY Pronoun or Explicit item with update verb:
  // Examples: "isko 3 kar do", "isko 2 kilo kar do", "make it 2 kg", "change tomato to 3", "aloo 2 kilo kar do"
  const hindiUpdateMatch = normalized.match(
    /^(.+?)\s+(?:ko\s+)?(\d+(?:\.\d+)?|ek|one|do|two|teen|three|char|chaar|four|paanch|panch|five|chhe|che|six|saat|aath|nau|das|aadha|adha|half|dedh|dhai|dhaai|sava|paune|paav)\s*([a-z]+)?\s*(?:kar\s*do|karo|kar\s+de|banao|bana\s*do|set\s*karo)\s*$/i
  );
  const engUpdateMatch = normalized.match(
    /^(?:make|change|update|set)\s+(.+?)\s+(?:qty\s+|quantity\s+)?(?:to\s+)?(\d+(?:\.\d+)?|one|two|three|four|five|six|ek|do|teen|char|paanch|half)\s*([a-z]+)?\s*$/i
  );

  const updateMatch = hindiUpdateMatch || engUpdateMatch;
  if (updateMatch) {
    const rawTarget = updateMatch[1]
      .replace(/\b(?:ko|to|the|my|item)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const qtyFragment = [updateMatch[2], updateMatch[3]].filter(Boolean).join(' ').trim();
    const qtySpec = extractQuantitySpec(qtyFragment);

    if (qtySpec.quantityValue !== undefined && qtySpec.quantityValue > 0) {
      const targetTokens = rawTarget.split(/\s+/).filter(Boolean);
      const usesPronoun =
        targetTokens.length === 0 || targetTokens.every((tok) => PRONOUN_TOKENS.has(tok));
      return {
        type: 'UPDATE_QTY',
        rawTranscript: rawInput,
        normalizedTranscript: normalized,
        parsedItems: [],
        targetItemQuery: usesPronoun ? undefined : rawTarget,
        targetParsedQuery: usesPronoun ? undefined : parseSingleVoiceClause(rawTarget),
        usesPronoun,
        targetQuantity: qtySpec.quantityValue,
        targetUnit: qtySpec.quantityUnit,
        targetRequestedBaseAmount: qtySpec.requestedBaseAmount,
        targetRequestedBaseUnit: qtySpec.requestedBaseUnit,
        isNoiseOrEmpty: false,
      };
    }
  }

  // 6. ADD intent ("aur 2 packet doodh", "aur doodh daalo", "ek bread bhi", "add 2 eggs")
  // Carefully avoids triggering on mid-list "aur" inside "1kg tamatar, aadha kilo pyaaz aur 2 packet doodh"
  const hasLeadingAddCue = /^(?:aur|add|plus|also)\b/i.test(normalized);
  const hasTrailingAddCue =
    /(?:\bbhi(?:\s+(?:daalo|dal\s*do|add\s*karo|chahiye|le\s*lo|rakh\s*lo))?|\bdaalo|\bdal\s*do|\badd\s*karo)\s*$/i.test(
      normalized
    );

  if (hasLeadingAddCue || hasTrailingAddCue) {
    const stripped = normalized
      .replace(/^(?:aur|add|plus|also)\s+/i, '')
      .replace(
        /\s+(?:bhi(?:\s+(?:daalo|dal\s*do|add\s*karo|chahiye|le\s*lo|rakh\s*lo))?|daalo|dal\s*do|add\s*karo)\s*$/i,
        ''
      )
      .trim();

    if (stripped) {
      const parsedItems = parseVoiceQuery(stripped);
      return {
        type: 'ADD',
        rawTranscript: rawInput,
        normalizedTranscript: normalized,
        parsedItems,
        usesPronoun: false,
        isNoiseOrEmpty: parsedItems.length === 0,
      };
    }
  }

  // 7. SEARCH fallback (single item or multi-item utterance)
  const parsedItems = parseVoiceQuery(normalized);
  return {
    type: 'SEARCH',
    rawTranscript: rawInput,
    normalizedTranscript: normalized,
    parsedItems,
    usesPronoun: false,
    isNoiseOrEmpty: parsedItems.length === 0,
  };
}
