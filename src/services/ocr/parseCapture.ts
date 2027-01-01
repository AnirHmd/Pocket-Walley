import { createScopedLogger } from '../../utils/debug';
import { parseReceipt, type ParsedReceipt, type ParserOptions } from './parser';
import { parseWithTemplate, parseWithSpatialCorrelation } from './templateParser';
import { applyOrigin } from './origin';
import { detectCountry } from './countryDetector';
import {
  canadianAmountsReconcile,
  canadianSubtotalDifferenceCents,
  hasForeignCurrency,
  isCanadianReceipt,
  parseCanadianReceipt,
  readPrintedItemCount,
} from './canadianReceipt';
import { reconstructRows } from './rowReconstructor';
import receiptTotalModel from './receiptTotalModel.json';
import { confirmNativePayableTotal } from './receiptTotal';
import type { FiscalReceipt } from '../fiscal/types';
import type { StoreParsingTemplate } from '../../db/schema/storeParsingTemplates';
import type { OcrBlock } from './index';
import type { ZoneDefinition } from '../../types/zones';

const logger = createScopedLogger('ParseCapture');

function matchesPrintedCount(receipt: ParsedReceipt, count: number | null): boolean {
  return (
    count === null ||
    count === receipt.items.length ||
    count ===
      receipt.items.reduce((sum, item) => {
        return (
          sum +
          ((item.unit === 'each' || item.unit === null) && Number.isInteger(item.quantity)
            ? item.quantity
            : 1)
        );
      }, 0)
  );
}

function itemAssignments(receipt: ParsedReceipt): string {
  return JSON.stringify(
    receipt.items
      .map((item) =>
        [
          item.name
            .normalize('NFKD')
            .toUpperCase()
            .replace(/[^\p{L}\p{N}]/gu, ''),
          item.quantity,
          Math.round(item.totalPrice * 100),
        ].join(':')
      )
      .sort()
  );
}

/** Compare plausible alignments without letting the item reading replace the financial summary. */
function verifyCanadianItems(
  receipt: ParsedReceipt,
  count: number | null,
  alternativeRows: string[][]
): ParsedReceipt {
  const original = itemAssignments(receipt);
  const candidates = new Map<string, ParsedReceipt>();
  for (const rows of alternativeRows) {
    if (rows.join('\n') === receipt.rawText) continue;
    const alternative = parseCanadianReceipt(rows);
    if (
      alternative.total !== receipt.total ||
      alternative.subtotal !== receipt.subtotal ||
      alternative.tax !== receipt.tax ||
      !matchesPrintedCount(alternative, count) ||
      !canadianAmountsReconcile(alternative)
    )
      continue;
    const assignment = itemAssignments(alternative);
    if (assignment !== original) candidates.set(assignment, alternative);
  }

  const countMatches = matchesPrintedCount(receipt, count);
  const balances = canadianAmountsReconcile(receipt);
  const subtotalDifference = canadianSubtotalDifferenceCents(receipt);
  const summaryBalances =
    receipt.subtotal !== null &&
    receipt.total !== null &&
    Math.round(receipt.subtotal * 100) + Math.round((receipt.tax ?? 0) * 100) ===
      Math.round(receipt.total * 100);
  if (!countMatches || !balances) {
    // An independent printed item count constrains the recovery. A matching
    // sum alone could come from attaching the same prices to other products.
    if (count !== null && summaryBalances && candidates.size === 1) {
      const corrected = candidates.values().next().value!;
      return {
        ...receipt,
        items: corrected.items,
        itemReadingIssue: 'prices',
        confidence: Math.min(receipt.confidence, 65),
      };
    }
  }
  const issue = !countMatches
    ? 'count'
    : candidates.size > 0 ||
        (subtotalDifference !== null && subtotalDifference !== 0) ||
        (summaryBalances && !balances) ||
        receipt.items.some((item) => item.confidence === 0)
      ? 'prices'
      : undefined;
  return issue
    ? { ...receipt, itemReadingIssue: issue, confidence: Math.min(receipt.confidence, 65) }
    : receipt;
}

interface Dimensions {
  width: number;
  height: number;
}

export interface CaptureParseInput {
  lines: string[];
  blocks: OcrBlock[];
  ocrText: string;
  /** The space the blocks are positioned in. Zones are read in this space too. */
  dimensions: Dimensions;
  zones: ZoneDefinition[];
  template?: StoreParsingTemplate;
  /** The total the zone detector read straight off the receipt, if it found one. */
  detectedTotal: number | null;
  options?: ParserOptions;
  /** Default for a Canadian app capture with no regional evidence. */
  assumeCanadian?: boolean;
  itemPricesNeedReview?: boolean;
  /** A fiscal QR read from the same photo; it outranks OCR on total, date and country. */
  fiscal?: FiscalReceipt | null;
}

/**
 * A template the receipt is read through once, standing in for a stored one so
 * a set of zones can be used without first being saved against a store.
 */
function oneOffTemplate(zones: ZoneDefinition[], dimensions: Dimensions): StoreParsingTemplate {
  return {
    id: 0,
    storeId: 0,
    zones,
    parsingHints: null,
    sampleImagePath: null,
    templateImageDimensions: dimensions,
    fingerprint: null,
    confidence: 70,
    useCount: 0,
    successCount: 0,
    failureCount: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as StoreParsingTemplate;
}

/**
 * The total to store, given what the parse read and what the zone detector read.
 *
 * The detector reads the total off a single region, so it survives receipts
 * whose layout defeats the line parser. It only wins where the parsed figure
 * is missing, implausibly small, or further from the items than it is.
 */
function resolveTotal(parsed: ParsedReceipt, detectedTotal: number): number {
  const parsedTotal = parsed.total || 0;
  const itemsSum = parsed.items.reduce((sum, item) => sum + item.totalPrice, 0);

  const preferDetected =
    parsedTotal === 0 ||
    (parsedTotal < 10 && detectedTotal > 10) ||
    (itemsSum > 0 && Math.abs(detectedTotal - itemsSum) < Math.abs(parsedTotal - itemsSum));

  if (preferDetected) {
    logger.log('Overriding total with the detected value:', { parsedTotal, detectedTotal });
    return detectedTotal;
  }

  return parsedTotal;
}

/**
 * Reads a receipt out of a processed capture, through the most informed route
 * the capture supports: its zones, else the geometry of its blocks, else its
 * lines alone.
 */
export function parseCapture(input: CaptureParseInput): ParsedReceipt | null {
  const { lines, blocks, ocrText, dimensions, zones, template, detectedTotal, options, fiscal } =
    input;

  const textLines = lines.length ? lines : ocrText.split(/\r?\n/).filter((line) => line.trim());

  const rawText = ocrText || textLines.join('\n');
  const hasGeometry = blocks.length > 0 && dimensions.width > 0 && dimensions.height > 0;

  if (textLines.length === 0 && !hasGeometry) return null;
  const parserOptions = { ...options, taxIdHint: fiscal?.merchantTaxId ?? options?.taxIdHint };
  const readCanadian = (): ParsedReceipt => {
    const rows = hasGeometry ? reconstructRows(blocks) : [];
    const readingLines = rows.length ? rows : textLines;
    const nativeLines = ocrText.split(/\r?\n/).filter((line) => line.trim());
    const count = readPrintedItemCount([...nativeLines, ...readingLines]);
    const finish = (receipt: ParsedReceipt) => {
      const alternativeRows =
        hasGeometry && receipt.total !== null
          ? [-0.6, 0.6].map((offset) => reconstructRows(blocks, offset))
          : [];
      const verified = verifyCanadianItems(receipt, count, alternativeRows);
      return {
        ...verified,
        ...(input.itemPricesNeedReview && !verified.itemReadingIssue
          ? { itemReadingIssue: 'prices' as const, confidence: Math.min(verified.confidence, 65) }
          : {}),
        rawText: rawText || receipt.rawText,
      };
    };
    const byRow = parseCanadianReceipt(readingLines);
    if (
      canadianAmountsReconcile(byRow) &&
      matchesPrintedCount(byRow, count) &&
      !byRow.items.some((item) => item.estimatedPrice)
    )
      return finish(byRow);

    const alternatives = [nativeLines, textLines].filter(
      (alternative, index, all) =>
        alternative.length > 0 &&
        alternative.join('\n') !== byRow.rawText &&
        (index === 0 || alternative.join('\n') !== all[0].join('\n'))
    );
    let explicitAlternative = false;
    for (const alternative of alternatives) {
      const byText = parseCanadianReceipt(alternative);
      // Switch readings only when the text accounts for the printed amount.
      if (
        (byRow.total === null || byRow.total === byText.total) &&
        canadianAmountsReconcile(byText) &&
        matchesPrintedCount(byText, count) &&
        !byText.items.some((item) => item.estimatedPrice)
      ) {
        return finish(byText);
      }
      explicitAlternative ||= byText.total !== null;
    }

    if (byRow.total !== null || explicitAlternative) {
      return finish(byRow);
    }
    for (const alternative of [readingLines, ...alternatives]) {
      const reading = parseCanadianReceipt(alternative, receiptTotalModel);
      if (reading.total !== null) return finish(reading);
    }
    return finish(byRow);
  };

  if (!fiscal && isCanadianReceipt(rawText)) return readCanadian();
  let result: ParsedReceipt;

  if ((template || zones.length > 0) && hasGeometry) {
    logger.log('Reading through', zones.length, 'zones');
    result = parseWithTemplate(
      blocks,
      template ?? oneOffTemplate(zones, dimensions),
      rawText,
      dimensions,
      parserOptions
    );
  } else if (hasGeometry) {
    logger.log('Reading through block geometry');
    result = parseWithSpatialCorrelation(blocks, rawText, dimensions, {
      parserOptions,
    });
  } else {
    logger.log('Reading through lines alone');
    result = parseReceipt(textLines, parserOptions);
  }

  if (!fiscal && result.countryCode === 'CA') return readCanadian();
  if (
    !fiscal &&
    input.assumeCanadian &&
    !result.chainId &&
    detectCountry(rawText).method === 'default' &&
    !hasForeignCurrency(rawText)
  ) {
    return readCanadian();
  }

  if (detectedTotal !== null && result.countryCode !== 'CA') {
    result = { ...result, total: resolveTotal(result, detectedTotal) };
  }
  if (!fiscal && result.total === null && input.assumeCanadian) {
    const summary = parseCanadianReceipt(textLines);
    const total = canadianAmountsReconcile(summary)
      ? summary.total
      : confirmNativePayableTotal(textLines, ocrText.split(/\r?\n/));
    if (total !== null) result = { ...result, total };
  }

  return applyOrigin(result, rawText, fiscal);
}
