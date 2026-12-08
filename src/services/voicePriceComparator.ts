import { parseVoiceQuery } from './voiceQueryParser';
import {
  type MatchedCatalogItem,
  matchCatalogItems,
  matchCatalogItemsForParsedQuery,
} from './voiceCatalogMatcher';
import {
  buildPriceComparisonFromMatches,
  type PriceComparisonResult,
  type UtteranceComparisonResult,
} from './voicePriceRanking';

export { buildPriceComparisonFromMatches } from './voicePriceRanking';
export type {
  PriceComparisonResult,
  StorePriceOption,
  UtteranceComparisonResult,
} from './voicePriceRanking';

/**
 * Compares prices across nearby open stores for a single-item query.
 */
export async function comparePricesForQuery(query: string): Promise<PriceComparisonResult | null> {
  const parsed = parseVoiceQuery(query)[0];
  const matches: MatchedCatalogItem[] = await matchCatalogItems(query);
  return buildPriceComparisonFromMatches(query, matches, parsed?.quantityStr);
}

/**
 * Splits multi-item spoken utterances ("1kg tamatar, aadha kilo pyaaz aur 2 packet doodh")
 * and evaluates price comparisons concurrently per item.
 */
export async function comparePricesForUtterance(
  utterance: string
): Promise<UtteranceComparisonResult> {
  const parsedItems = parseVoiceQuery(utterance);
  if (parsedItems.length === 0) {
    const trimmed = utterance.trim();
    return {
      results: [],
      unmatchedQueries: trimmed ? [trimmed] : [],
    };
  }

  const settled = await Promise.all(
    parsedItems.map(async (parsed) => {
      const matches = await matchCatalogItemsForParsedQuery(parsed);
      const comparison = buildPriceComparisonFromMatches(
        parsed.rawQuery,
        matches,
        parsed.quantityStr
      );
      return { rawQuery: parsed.rawQuery, comparison };
    })
  );

  const results: PriceComparisonResult[] = [];
  const unmatchedQueries: string[] = [];

  for (const entry of settled) {
    if (entry.comparison) {
      results.push(entry.comparison);
    } else {
      unmatchedQueries.push(entry.rawQuery);
    }
  }

  return { results, unmatchedQueries };
}
