import { CANADA } from '../../config/countries/ca';
import { CURRENCIES } from '../../config/currency';
import { buildValidatedDateTime } from '../../utils/dateTime';
import type { ParsedItem, ParsedReceipt } from './parser';
import {
  amountLabel,
  confirmTotalFromCash,
  isSubtotalLabel,
  moneyCents,
  normalizePrintedTotalAmount,
  printedTotalPriority,
  RECEIPT_MONEY as MONEY,
  ROUNDED_TOTAL_PRIORITY,
  suggestReceiptTotal,
  type ReceiptTotalModel,
} from './receiptTotal';

const TAX = /^(?:ADD\s+)?(TPS|TVQ|GST|QST|HST|TVH|PST|RST|TVP)\b/i;
const TAX_TOTAL =
  /^(?:(?:SALES?\s*)?TAX(?:ES?)?(?: TOTAL)?(?:\s*\(?\d+(?:[.,]\d+)?\s*%\)?|\s+1)?|T?OTAL TAX(?:ES?)?|TOTAL DES TAXES)$/i;
const TAX_ON_BASE =
  /^(TAXES?\s*(?:TVQ|TUQ|QST|TPS|GST)?|TVQ|QST|TPS|GST)\s+(\d+(?:[.,]\d+)?)\s*%?\s+(?:DE|OF)\s*\$?\s*(\d+[.,]\d{2})(?:\s*[\$S])?$/i;
const FIVE_PERCENT_TAX = 'Taxe (5 %)';
const AMOUNT_ONLY_LABEL = /^\**\s*(?:AMT|AMOUNT|MONTANT)(?:\s+(?:RM|CAD|MYR))?$/i;
const WEAK_TOTAL_LABEL = /^(?:AL|TO[ -]GO|TOTA\s+[IL](?:\s+0)?)$/i;
const MAX_RECOVERY_TAX_RATE = 0.35;
const LOCAL_TAX = /^(?:[\p{L}.]+\s+)+(?:SALES|LIQUOR) TAX$/iu;
const FOOD_SUBTOTAL = /^FOOD SUBTOTAL$/i;
const BAR_SUBTOTAL = /^BAR SUBTOTAL$/i;
const CARD_SETTLEMENT =
  /^(?:(?:PAYMENTS?|PAYNENTS)\s+)?(?:VISA|MASTERCAR[DOC]|AMEX|INTERAC|D[ÉE]BIT)\b/i;
const CAD_PURCHASE = /\bACHAT\s*[:$]?\s*([I1l]?\d+[.,]\d{2})\s*\(?CAD(?:\$|S\b|\b)/i;
const ITEM_COUNT =
  /^(?:(?:NOM[BS]RE|TOTAL)(?:\s+\p{L}{1,2})?\s+(?:D['’ ]\s*)?[AL]RTICLES|(?:TOTAL|NUMBER OF) ITEMS|ITEMS? (?:SOLD|COUNT))\s*:?\s*(\d+)$/iu;
const PRESCAN_ITEM_COUNT = /^NOMBRE TOTAL ARTICLES PR[ÉE]?[- ]LECTURE\s*[:=–-]\s*(\d+)$/i;
const LINKED_DISCOUNT = /^\d{6,16}\s*\/\s*(\d{4,14})$/;
const CODED_ITEM = /^(?:[A-Z]{1,2}\s+)?(\d{3,14})\s+(?=\p{L})/iu;
const DAMAGED_TOTAL_AMOUNT = /^(.*?)\s+\$?\s*([\dA-Z]{1,8})[.,]\s*([\dA-Z]{2})\s*\$?$/i;
const DEPARTMENT =
  /^\d{1,2}\s*[-–]\s*(?:[€ÉE]PICERIE|PRODUITS LAITIERS|FRUITS ET L[ÉE]GUMES|BOULANGERIE)\b/i;
const PRODUCT_CODE =
  /^(?:\d{4,}|[^\p{L}\p{N}\s]?(?=[A-Z0-9]{7,14}\s)(?=[A-Z0-9]*\d[A-Z0-9]*\d[A-Z0-9]*\d)[A-Z0-9]+)\s+/iu;
const UNPRICED_PRODUCT_CODE =
  /^[^\p{L}\p{N}\s]?(?=[A-Z0-9]{8,14}\s)(?=(?:[A-Z0-9]*\d){4})[A-Z0-9]+\s+/iu;
const PRINTED_TIP =
  /^(?:(?:\d{1,2}\s*%\s+)?(?:GRAT(?:UITY)?|TIPS?|POURBOIRE))(?:\s+\d{1,2}\s*%?)?$/i;
const DISPLACED_SUBTOTAL = /(?:^|\s)(?:SOUS[ -]?TOTAL|SUB[ -]?TOTAL)$/i;
const FIELD_BOUNDARY =
  /\s+(?=(?:(?:SUB[ -]*|S[O0UÜ]US[ -]*|GRAND |NET |ORDER |CHECK )?T[O0]TAL|(?:SALES\s*)?TAX|TPS|TVQ|GST|QST|HST|TVH|PST|RST|TVP|GRAT(?:UITY)?|TIP|POURBOIRE)\b)/gi;
const ROUNDING_ADJUSTMENT =
  /^(?:R(?:OUN|N)D(?:ING)?(?:\s+ADJ(?:USTMENT)?\.?)?|AJUSTEMENT D['’]ARRONDI)\s*:?\s*(?:RM|CAD|\$)?\s*([+-]?)\s*0?[.,](\d{2})\s*(-)?$/i;
const ROUNDING_AMOUNT = /^(?:ROUNDING|ARRONDI|TTL ATF RND)(?:\s+(?:RM|CAD))?:?$/i;
const TAX_SUMMARY = /^(?:GST|HST|TPS|TVQ|TAX)\s+(?:SUMMARY|ANALYSIS)\b/i;
const DISCOUNT = /^(?:RABAIS|COUPON|DISCOUNT|[ÉE]CONOMIES?)\b/i;
const TENDER =
  /^(?:EFT\s+)?(?:VISA|DEBIT|DÉBIT|INTERAC|MASTERCARD|COMPTANT|CASH|CHANGE|MONNAIE|SOLDE|CAISSE|TEL|TENDER|PAIEMENT|PAYMENT|CARTE|MEMBRE|MEMBER)\b/i;
const STORES = [
  { name: 'Walmart', pattern: /\bWAL[ -]?MART\b/i },
  { name: 'Costco', pattern: /\bCOSTCO\b/i },
  { name: 'Maxi', pattern: /\bMAX{1,2}I\b/i },
  { name: 'Super C', pattern: /\bSUPER\s*C\b/i },
  { name: 'IKEA', pattern: /\b[Il1]KEA\b/i },
  { name: 'Best Buy', pattern: /\bBEST\s*BUY\b/i },
];

const METADATA =
  /^(?:ART\s*\/\s*EAN|EAN\b|SKU\b|DATE\b|HEURE\b|TEL\b|T[ÉE]L[ÉE]PHONE\b|RELEV[ÉE]\b|TYPE\s*:|COMPTE\b|N[°O.]?\s*DE CARTE|#|AUTOR|NOMBRE D['’ ]ARTICLE|ITEMS?\s+(?:SOLD|COUNT)\b|TAXES?\b|SOUS[ -]?TOTAL|SUB[ -]?TOTAL|TOTAL\b|MERCI\b|THANK YOU\b|BIENVENUE\b|WWW\.|HTTPS?:|LU-VE|LUN\b)/i;

function separateFinancialFields(line: string): string[] {
  let start = 0;
  const fields: string[] = [];
  for (const boundary of line.matchAll(FIELD_BOUNDARY)) {
    const field = line.slice(start, boundary.index).trim();
    const money = field.match(MONEY);
    if (!money && printedTotalPriority(amountLabel(field)) === 0) continue;
    const label = amountLabel(money ? field.slice(0, money.index) : field);
    if (
      printedTotalPriority(label) ||
      isSubtotalLabel(label) ||
      TAX.test(label) ||
      TAX_TOTAL.test(label) ||
      TENDER.test(label)
    ) {
      fields.push(field);
      start = boundary.index + boundary[0].length;
    }
  }
  fields.push(line.slice(start));
  return fields;
}

function readAmountField(raw: string | undefined) {
  const line = raw?.trim().replace(/^\$\s*[Oo](?=[.,]\d{2}$)/, '$0') ?? '';
  const money = line.match(MONEY);
  return {
    label: amountLabel(money ? line.slice(0, money.index) : line),
    cents: money ? moneyCents(money) : null,
  };
}

function matchesReceiptTax(base: number, tax: number): boolean {
  return base > 0 && tax >= 0 && tax <= base * MAX_RECOVERY_TAX_RATE;
}

function confirmClippedTotalAfterTip(
  lines: string[],
  index: number,
  subtotal: number,
  tax: number,
  tip: number
): number | null {
  const [order, tipLine, clipped] = lines.slice(Math.max(0, index - 2), index + 1);
  if (!order || !tipLine || !clipped || tip <= 0 || readAmountField(tipLine).cents !== tip)
    return null;
  const intermediate = readAmountField(order.replace(/(?<=\d[.,]\d{2})\.(?=\s|$)/, ''));
  const beforeTip = Math.round(subtotal * 100) + Math.round(tax * 100);
  if (printedTotalPriority(intermediate.label) !== 1 || intermediate.cents !== beforeTip)
    return null;
  const ending = clipped.match(/^(.*?)\$\s*[.,]\s*(\d{2})\s*$/);
  if (!ending || printedTotalPriority(amountLabel(ending[1])) < 2) return null;
  const expected = beforeTip + tip;
  return Number(ending[2]) === expected % 100 ? expected / 100 : null;
}

/** Read corroborating amounts near an ambiguous total, including a shifted settlement column. */
function readSettlementTotal(lines: string[], index: number, receipt: ParsedReceipt) {
  if (index < 0) return null;
  const field = readAmountField(lines[index]);
  const next = readAmountField(lines[index + 1]);
  const after = readAmountField(lines[index + 2]);
  if (
    receipt.total === null &&
    field.cents === null &&
    CARD_SETTLEMENT.test(next.label) &&
    next.cents !== null &&
    next.cents > 0 &&
    !after.label &&
    next.cents === after.cents
  ) {
    return { total: next.cents / 100 };
  }
  if (
    field.cents === null ||
    field.cents <= 0 ||
    field.cents !== Math.round((receipt.total ?? 0) * 100)
  ) {
    return null;
  }
  if (
    receipt.subtotal !== null &&
    receipt.tax !== null &&
    CARD_SETTLEMENT.test(next.label) &&
    next.cents !== null
  ) {
    const base = Math.round(receipt.subtotal * 100);
    const damagedTax = Math.round(receipt.tax * 100);
    const tax = next.cents - base;
    if (
      !matchesReceiptTax(base, damagedTax) &&
      matchesReceiptTax(base, tax) &&
      String(damagedTax) === '8' + String(tax) &&
      (next.cents / 100).toFixed(2).endsWith((field.cents / 100).toFixed(2))
    ) {
      return { total: next.cents / 100, tax: tax / 100 };
    }
  }
  // The printed balance can be shifted one row below its label. Trust it
  // when the two preceding amounts on the balance row sum to it.
  if (
    /^(?:BALANCE|AMOUNT) DUE$/i.test(next.label.replace(/\s+\d+[.,]\s*\d{2}$/, '')) &&
    next.cents !== null &&
    !after.label &&
    after.cents !== null
  ) {
    const base = readAmountField(next.label).cents;
    if (
      base !== null &&
      base > field.cents &&
      matchesReceiptTax(base, next.cents) &&
      base + next.cents === after.cents
    ) {
      return { subtotal: base / 100, tax: next.cents / 100, total: after.cents / 100 };
    }
  }
  // A right column displaced downward puts tax beside Total, leaves its
  // correct amount alone, and moves cash tender beside Change.
  const cash = readAmountField(lines[index + 3]);
  const tax = readAmountField(lines[index - 1]);
  const lastItem = readAmountField(lines[index - 2]);
  if (
    !next.label &&
    next.cents !== null &&
    /^CASH$/i.test(after.label) &&
    after.cents === null &&
    /^(?:CHNG|CHANGE)$/i.test(cash.label) &&
    cash.cents !== null &&
    cash.cents >= next.cents &&
    /^(?:TAX|TXTL)$/i.test(tax.label) &&
    tax.cents === null &&
    !lastItem.label &&
    lastItem.cents !== null
  ) {
    const base =
      receipt.items.reduce((sum, item) => sum + Math.round(item.totalPrice * 100), 0) +
      lastItem.cents;
    if (matchesReceiptTax(base, field.cents) && base + field.cents === next.cents) {
      return { subtotal: base / 100, tax: field.cents / 100, total: next.cents / 100 };
    }
  }
  return null;
}

/** Find evidence for a single subtotal + tax (+ printed tip) amount. */
function confirmSubtotalTotal(
  lines: string[],
  receipt: ParsedReceipt,
  tips: ReadonlySet<number>,
  finalTotalLine: number
): number | null {
  if (receipt.subtotal === null || receipt.tax === null || tips.size > 1) return null;
  if (!matchesReceiptTax(receipt.subtotal, receipt.tax)) {
    return null;
  }
  const tip = tips.values().next().value ?? 0;
  const cents = Math.round(receipt.subtotal * 100) + Math.round(receipt.tax * 100) + tip;
  if (cents <= 0 || !Number.isSafeInteger(cents)) return null;
  const expected = cents / 100;
  const decimal = expected.toFixed(2);
  const current = receipt.total;
  if (current === expected) return expected;
  if (current === null) {
    const clipped = confirmClippedTotalAfterTip(
      lines,
      finalTotalLine,
      receipt.subtotal,
      receipt.tax,
      tip
    );
    if (clipped !== null) return clipped;
  }
  if (current === null && confirmTotalFromCash(lines, new Set([expected])) === expected) {
    return expected;
  }
  const lastDigitMissing = decimal.slice(0, -1);
  const nearbyTotal = lines.findIndex((line) => {
    const match = line.trim().match(/([Ss$]?\s*\d+[.,]\s*\d{1,2})\s*$/i);
    if (!match || !printedTotalPriority(amountLabel(line.slice(0, match.index)))) return false;
    const amount = match[1].replace(/[^\d.,]/g, '').replace(',', '.');
    return amount === decimal || amount === lastDigitMissing;
  });
  const totalLine = finalTotalLine < 0 ? nearbyTotal : finalTotalLine;
  const hasNearbyAmount =
    totalLine >= 0 &&
    lines.some((line, index) => {
      if (Math.abs(index - totalLine) > 2) return false;
      const money = line.trim().match(MONEY);
      if (!money || money[2] || Number(money[1].replace(/[., \u00a0\u202f]/g, '')) !== cents) {
        return false;
      }
      const label = amountLabel(line.trim().slice(0, money.index));
      return !label || CARD_SETTLEMENT.test(label);
    });
  if (hasNearbyAmount) return expected;
  if (current === null && nearbyTotal >= 0) return expected;
  // An OCR crop can drop leading digits in the total. Only repair it when the
  // remaining integer and cents are an exact suffix of the printed subtotal arithmetic.
  if (
    current !== null &&
    current > 0 &&
    current < receipt.subtotal &&
    decimal.endsWith(current.toFixed(2))
  ) {
    return expected;
  }
  return null;
}

/** ML Kit can align each amount with the label immediately above or below it. */
function readShiftedTotal(lines: string[], totalLine: number) {
  const start = Math.max(0, totalLine - 5);
  const fields = lines.slice(start, totalLine + 2).map(readAmountField);
  const index = totalLine - start;
  const total = fields[index];
  const tax = fields[index - 1];
  const subtotal = fields[index - 2];
  const amountOnly = (offset: number) => {
    const field = fields[index + offset];
    return field?.label === '' ? field.cents : null;
  };
  let base: number | null | undefined;
  let added: number | null | undefined;
  let sum: number | null | undefined;
  if (
    TAX_TOTAL.test(tax.label) &&
    (isSubtotalLabel(subtotal.label) || DISPLACED_SUBTOTAL.test(subtotal.label))
  ) {
    [base, added, sum] =
      total.cents === null
        ? [fields[index - 3]?.cents, subtotal.cents, tax.cents]
        : subtotal.cents === null
          ? [tax.cents, total.cents, amountOnly(1)]
          : [];
  } else if (
    total.cents === null &&
    TAX_TOTAL.test(subtotal.label) &&
    DISPLACED_SUBTOTAL.test(fields[index - 4]?.label ?? '')
  ) {
    [base, added, sum] = [amountOnly(-5), amountOnly(-3), amountOnly(-1)];
  } else if (
    total.cents === null &&
    WEAK_TOTAL_LABEL.test(total.label) &&
    TAX_TOTAL.test(subtotal.label) &&
    isSubtotalLabel(fields[index - 3]?.label ?? '')
  ) {
    [base, added, sum] = [subtotal.cents, amountOnly(-1), amountOnly(1)];
  }
  if (
    base == null ||
    added == null ||
    sum == null ||
    !matchesReceiptTax(base, added) ||
    base + added !== sum
  ) {
    return null;
  }
  return { subtotal: base / 100, tax: added / 100, total: sum / 100 };
}

function description(text: string): string | null {
  const value = text
    .trim()
    .replace(PRODUCT_CODE, '')
    .replace(/\s+\d{4,}$/, '');
  if (
    !/\p{L}{2}/u.test(value) ||
    METADATA.test(value) ||
    isSubtotalLabel(value) ||
    DEPARTMENT.test(value) ||
    TAX.test(value) ||
    AMOUNT_ONLY_LABEL.test(value) ||
    printedTotalPriority(value) > 0 ||
    TENDER.test(value) ||
    STORES.some(({ pattern }) => pattern.test(value))
  )
    return null;
  if (
    /^\d|\b(?:BLVD|BOUL|RUE|AVENUE|ROAD|STREET|QC|QU[ÉE]BEC|CAD)\b|\b[A-Z]\d[A-Z]\s?\d[A-Z]\d\b|\d{1,2}[:/-]\d{1,2}|\d\s*H\b|[@%]/i.test(
      value
    )
  )
    return null;
  return value;
}

function storeFromHeader(lines: string[]): string | null {
  const header = lines.slice(0, 8);
  const storeLine = header.find((line, index) => {
    if (MONEY.test(line) || description(line) === null) return false;
    if (/\baux prix que vous\b|^ai[mn]erez[.!]?$/i.test(line.trim())) return false;
    if (/^(?:[A-Z]-\d{2,}\b|VENTE\b)/i.test(line.trim())) return false;
    const previous = header[index - 1]?.trim() ?? '';
    return !(
      /^\d+\b.*\b(?:RUE|AVENUE|BOULEVARD|STREET|ROAD)\b/i.test(previous) &&
      /^[\p{L}][\p{L} .'-]*$/u.test(line.trim())
    );
  });
  return storeLine?.trim() ?? null;
}

export function unpricedCodedProduct(text: string): string | null {
  const line = text.trim();
  if (!UNPRICED_PRODUCT_CODE.test(line) || /\d[.,]\s*\d|[%$]/.test(line)) return null;
  const name = line.replace(UNPRICED_PRODUCT_CODE, '');
  return /^\p{L}{2,}(?:\s+[\p{L}\p{N}]{2,})+/u.test(name) ? description(line) : null;
}

export function isCanadianReceipt(text: string): boolean {
  if (CANADA.taxIdPatterns.some((pattern) => pattern.test(text))) return true;
  if (hasForeignCurrency(text)) return false;
  const header = text.split('\n').slice(0, 12).join('\n');
  return (
    CANADA.signals.some((pattern) => pattern.test(text)) ||
    STORES.some(({ pattern }) => pattern.test(header))
  );
}

export function hasForeignCurrency(text: string): boolean {
  return Object.values(CURRENCIES).some(
    ({ code, markers }) => code !== 'CAD' && markers.some((pattern) => pattern.test(text))
  );
}

export function canadianAmountsReconcile(receipt: ParsedReceipt): boolean {
  if (receipt.total === null || receipt.items.length === 0) return false;
  const items = receipt.items.reduce((sum, item) => sum + Math.round(item.totalPrice * 100), 0);
  return (
    Math.abs(items + Math.round((receipt.tax ?? 0) * 100) - Math.round(receipt.total * 100)) <= 1
  );
}

export function canadianSubtotalDifferenceCents(receipt: ParsedReceipt): number | null {
  if (receipt.countryCode !== 'CA' || receipt.subtotal === null) return null;
  const items = receipt.items.reduce((sum, item) => sum + Math.round(item.totalPrice * 100), 0);
  return items - Math.round(receipt.subtotal * 100);
}

export function readPrintedItemCount(lines: string[]): number | null {
  const counts = new Set<number>();
  for (const line of lines) {
    const count = Number(
      (line.trim().match(ITEM_COUNT) ?? line.trim().match(PRESCAN_ITEM_COUNT))?.[1]
    );
    if (Number.isSafeInteger(count) && count > 0) counts.add(count);
  }
  return counts.size === 1 ? (counts.values().next().value ?? null) : null;
}

function recoverLinkedDiscounts(
  items: ParsedItem[],
  coupons: { item: ParsedItem; cents: number; exact: boolean }[],
  subtotal: number | null
): number {
  if (coupons.length === 0) return 0;
  const total = items.reduce((sum, item) => sum + Math.round(item.totalPrice * 100), 0);
  const discount = coupons.reduce((sum, coupon) => sum + coupon.cents, 0);
  // A one-digit mismatch may be OCR noise. Require the complete group of
  // adjacent coupon amounts to match the independently printed subtotal.
  const confirmed = subtotal !== null && total - discount === Math.round(subtotal * 100);
  let applied = 0;
  for (const coupon of coupons) {
    if (!coupon.exact && !confirmed) continue;
    const remaining = Math.round(coupon.item.totalPrice * 100) - coupon.cents;
    if (remaining < 0) continue;
    coupon.item.totalPrice = remaining / 100;
    coupon.item.unitPrice = coupon.item.totalPrice / coupon.item.quantity;
    applied += coupon.cents;
  }
  return applied;
}

export function parseCanadianDate(text: string): Date | null {
  const iso = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (iso) return buildValidatedDateTime(+iso[3], +iso[2], +iso[1], null);
  const numeric = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|20\d{2})\b/);
  if (!numeric) {
    const months = [
      /^JAN/,
      /^(?:FEV|FEB)/,
      /^MAR/,
      /^(?:AVR|APR)/,
      /^(?:MAI|MAY)/,
      /^(?:JUIN|JUN)/,
      /^(?:JUIL|JUL)/,
      /^(?:AOU|AUG)/,
      /^SEP/,
      /^OCT/,
      /^NOV/,
      /^DEC/,
    ];
    const normalized = text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/\bN0V\b/g, 'NOV');
    const dayFirst = normalized.match(/\b(\d{1,2})[- \t]+([A-Z]+)\.?[- \t]+(20\d{2})\b/);
    const named = dayFirst ?? normalized.match(/\b([A-Z]+)\.?[ \t]+(\d{1,2}),?[ \t]+(20\d{2})\b/);
    if (!named) return null;
    const monthName = named[dayFirst ? 2 : 1];
    const day = +named[dayFirst ? 1 : 2];
    const month = months.findIndex((pattern) => pattern.test(monthName));
    return month < 0 ? null : buildValidatedDateTime(day, month + 1, +named[3], null);
  }
  const first = +numeric[1];
  const second = +numeric[2];
  const year = +numeric[3] < 100 ? +numeric[3] + 2000 : +numeric[3];
  if (first <= 12 && second <= 12 && first !== second) return null;
  return first > 12
    ? buildValidatedDateTime(first, second, year, null)
    : buildValidatedDateTime(second, first, year, null);
}

export function parseCanadianReceipt(
  lines: string[],
  totalModel?: ReceiptTotalModel
): ParsedReceipt {
  const rawText = lines.join('\n');
  const store = STORES.find(({ pattern }) => pattern.test(lines.slice(0, 12).join('\n')));
  const items: ParsedItem[] = [];
  const taxLines: { label: string; amount: number }[] = [];
  let subtotal: number | null = null;
  let foodSubtotal: number | null = null;
  let barSubtotal: number | null = null;
  let totalPriority = 0;
  const printedTotals = new Set<number>();
  const amountsAfterTax = new Set<number>();
  const weakTotals = new Set<number>();
  let taxTotal: number | null = null;
  let discount = 0;
  let inTotals = false;
  let pendingName: string | null = null;
  let pendingUnpriced: { name: string; index: number } | null = null;
  const unpricedProducts: { name: string; index: number }[] = [];
  let pendingAmountLabel: string | null = null;
  let pendingRounding: number | null = null;
  let inTaxSummary = false;
  let adjacentItem: ParsedItem | null = null;
  const productCodes = new Map<ParsedItem, string>();
  const linkedDiscounts: { item: ParsedItem; cents: number; exact: boolean }[] = [];
  let damagedFinalTotals = 0;
  let finalTotalLine = -1;
  const tips = new Set<number>();
  const purchases = new Set<number>();

  const financialLines = lines.flatMap(separateFinancialFields).map(normalizePrintedTotalAmount);
  for (const [index, raw] of financialLines.entries()) {
    const line = raw.trim();
    if (!line) continue;
    const damagedTotal = line.match(DAMAGED_TOTAL_AMOUNT);
    if (
      inTotals &&
      damagedTotal &&
      /[A-Z]/i.test(damagedTotal[2] + damagedTotal[3]) &&
      printedTotalPriority(amountLabel(damagedTotal[1])) >= 2
    ) {
      damagedFinalTotals++;
      inTotals = true;
      pendingAmountLabel = null;
      continue;
    }
    const purchase = subtotal !== null ? line.match(CAD_PURCHASE) : null;
    if (purchase) {
      purchases.add(Number(purchase[1].replace(/^[Il]/, '1').replace(/[.,]/, '')) / 100);
      continue;
    }
    if (TAX_SUMMARY.test(line)) inTaxSummary = true;
    const rounding = pendingRounding;
    pendingRounding = null;
    const adjustment = line.match(ROUNDING_ADJUSTMENT);
    if (adjustment) {
      pendingRounding = Number(adjustment[2]) * (adjustment[1] === '-' || adjustment[3] ? -1 : 1);
      pendingAmountLabel = null;
      continue;
    }
    const money = line.match(MONEY);
    if (!money) {
      const label = amountLabel(line);
      const clippedLabel = line.match(/^(.*?)\$\s*[.,]\s*\d{2}$/)?.[1];
      if (
        printedTotalPriority(label) > 0 ||
        (clippedLabel && printedTotalPriority(amountLabel(clippedLabel)) >= 2)
      ) {
        finalTotalLine = index;
      }
      const financialLabel =
        printedTotalPriority(label) > 0 ||
        (inTotals && AMOUNT_ONLY_LABEL.test(label)) ||
        (inTotals && (WEAK_TOTAL_LABEL.test(label) || LOCAL_TAX.test(label))) ||
        isSubtotalLabel(label) ||
        TAX_TOTAL.test(label) ||
        (TAX.test(label) && !CANADA.taxIdPatterns.some((pattern) => pattern.test(label)));
      pendingAmountLabel = financialLabel ? label : null;
      pendingName = !inTotals && !financialLabel ? description(line) : null;
      pendingUnpriced = null;
      const unpriced = pendingName && items.length > 0 ? unpricedCodedProduct(line) : null;
      if (unpriced) {
        pendingUnpriced = { name: unpriced, index: items.length };
        unpricedProducts.push(pendingUnpriced);
      }
      if (financialLabel || pendingName || METADATA.test(label)) adjacentItem = null;
      continue;
    }
    const digits = money[1].replace(/[., \u00a0\u202f]/g, '');
    const amount = Number(digits);
    if (!Number.isSafeInteger(amount)) continue;
    const cents = money[2] ? -Math.abs(amount) : amount;
    const label = amountLabel(line.slice(0, money.index)) || pendingAmountLabel || '';
    pendingAmountLabel = null;
    const linked = cents < 0 ? label.match(LINKED_DISCOUNT) : null;
    if (linked && !inTotals) {
      const code = adjacentItem && productCodes.get(adjacentItem);
      if (adjacentItem && code && code.length === linked[1].length) {
        const differences = [...code].filter((digit, i) => digit !== linked[1][i]).length;
        if (differences === 0 || (code.length >= 6 && differences === 1)) {
          linkedDiscounts.push({ item: adjacentItem, cents: -cents, exact: differences === 0 });
        }
      }
      // A numeric reference alone is neither a product nor a cash refund.
      continue;
    }
    const taxCode = label.match(TAX)?.[1].toUpperCase();
    const labelPriority = printedTotalPriority(label);
    const isRoundedTotal =
      rounding !== null &&
      Math.abs(rounding) <= 5 &&
      (labelPriority > 0 || !label || ROUNDING_AMOUNT.test(label)) &&
      printedTotals.has((cents - rounding) / 100);
    const priority = isRoundedTotal ? ROUNDED_TOTAL_PRIORITY : labelPriority;
    const taxOnBase = label.match(TAX_ON_BASE);
    if (taxOnBase) {
      const rate = Number(taxOnBase[2].replace(',', '.'));
      const base = Number(taxOnBase[3].replace(',', '.'));
      const expectedTax = Math.round(base * rate);
      if (
        (subtotal === null || Math.round(subtotal * 100) === Math.round(base * 100)) &&
        rate > 0 &&
        rate <= MAX_RECOVERY_TAX_RATE * 100 &&
        Math.abs(expectedTax - cents) <= 1
      ) {
        const code = taxOnBase[1].toUpperCase().match(/(?:TVQ|TUQ|QST|TPS|GST)$/)?.[0];
        const name = code === 'TUQ' ? 'TVQ' : (code ?? `Taxe (${rate} %)`);
        taxLines.push({ label: name, amount: cents / 100 });
      }
      inTotals = true;
    } else if (taxCode || (subtotal !== null && LOCAL_TAX.test(label))) {
      taxLines.push({ label: taxCode ?? label, amount: cents / 100 });
      inTotals = true;
    } else if (TAX_TOTAL.test(label)) {
      taxTotal = cents / 100;
      inTotals = true;
    } else if (isSubtotalLabel(label)) {
      subtotal = cents / 100;
      inTotals = true;
    } else if (FOOD_SUBTOTAL.test(label)) {
      foodSubtotal = cents / 100;
      inTotals = true;
    } else if (BAR_SUBTOTAL.test(label)) {
      barSubtotal = cents / 100;
      inTotals = true;
    } else if (priority > 0) {
      if (inTaxSummary && (printedTotals.size > 0 || cents === 0) && priority < 3) continue;
      if (priority > totalPriority) {
        printedTotals.clear();
        totalPriority = priority;
      }
      if (priority === totalPriority) {
        printedTotals.add(cents / 100);
        finalTotalLine = index;
      }
      inTotals = true;
    } else if (inTotals && PRINTED_TIP.test(label)) {
      tips.add(cents);
    } else if (AMOUNT_ONLY_LABEL.test(label)) {
      if (taxLines.length > 0 || taxTotal !== null) amountsAfterTax.add(cents / 100);
    } else if (WEAK_TOTAL_LABEL.test(label)) {
      if (
        finalTotalLine < 0 &&
        index > 0 &&
        WEAK_TOTAL_LABEL.test(amountLabel(financialLines[index - 1]))
      ) {
        finalTotalLine = index - 1;
      }
      if (subtotal !== null && (taxLines.length > 0 || taxTotal !== null))
        weakTotals.add(cents / 100);
    } else if (DISCOUNT.test(label)) {
      if (inTotals) continue;
      const previous = adjacentItem;
      if (previous && previous.totalPrice >= Math.abs(cents) / 100) {
        discount += Math.abs(cents);
        previous.totalPrice = Math.round(previous.totalPrice * 100 - Math.abs(cents)) / 100;
        previous.unitPrice = previous.totalPrice / previous.quantity;
      }
    } else if (!inTotals) {
      if (
        TENDER.test(label) ||
        METADATA.test(label) ||
        STORES.some(({ pattern }) => pattern.test(label))
      ) {
        pendingName = null;
        adjacentItem = null;
        continue;
      }
      const quantityLine = label.match(
        /^(\d+(?:[.,]\d+)?)\s*(kg|hg|lb)?\s*[@x×*]\s*\$?\s*(\d+[.,]\d{2})\s*\/?\s*(kg|lb)?$/i
      );
      if (quantityLine) {
        const quantity = Number(quantityLine[1].replace(',', '.'));
        const printedUnit = quantityLine[2]?.toLowerCase();
        const priceUnit = quantityLine[4]?.toLowerCase();
        const rate = Number(quantityLine[3].replace(',', '.'));
        if (
          printedUnit === 'hg' &&
          (priceUnit !== 'kg' || Math.round(quantity * rate * 100) !== cents)
        ) {
          continue;
        }
        const unit =
          printedUnit === 'hg'
            ? 'kg'
            : printedUnit === 'kg' || printedUnit === 'lb'
              ? printedUnit
              : priceUnit === 'kg' || priceUnit === 'lb'
                ? priceUnit
                : 'each';
        if (pendingName && quantity > 0) {
          if (pendingUnpriced === unpricedProducts.at(-1)) unpricedProducts.pop();
          items.push({
            name: pendingName,
            quantity,
            unit,
            totalPrice: cents / 100,
            unitPrice: cents / 100 / quantity,
            confidence: 65,
          });
          adjacentItem = items[items.length - 1];
          pendingName = null;
          pendingUnpriced = null;
          continue;
        }
        const previous = adjacentItem;
        if (previous && quantity > 0) {
          previous.quantity = quantity;
          previous.unit = unit;
          previous.totalPrice = cents / 100;
          previous.unitPrice = previous.totalPrice / quantity;
        }
        continue;
      }
      if (!label && pendingName) {
        if (pendingUnpriced === unpricedProducts.at(-1)) unpricedProducts.pop();
        items.push({
          name: pendingName,
          quantity: 1,
          unit: 'each',
          totalPrice: cents / 100,
          unitPrice: cents / 100,
          confidence: 60,
        });
        adjacentItem = items[items.length - 1];
        pendingName = null;
        pendingUnpriced = null;
        continue;
      }
      const productLabel = label.replace(DEPARTMENT, '').trim();
      const withoutSku =
        store?.name === 'Costco'
          ? productLabel.replace(CODED_ITEM, '').replace(PRODUCT_CODE, '')
          : productLabel.replace(PRODUCT_CODE, '');
      const quantityName = withoutSku.match(/^(\d+(?:[.,]\d+)?)\s*[@x×*]\s*(.+)$/i);
      const quantity = quantityName ? Number(quantityName[1].replace(',', '.')) : 1;
      const name = (quantityName ? quantityName[2] : withoutSku).replace(MONEY, '').trim();
      if (!/\p{L}/u.test(name) || quantity <= 0) continue;
      items.push({
        name,
        quantity,
        unitPrice: cents / 100 / quantity,
        totalPrice: cents / 100,
        unit: 'each',
        confidence: 65,
      });
      adjacentItem = items[items.length - 1];
      const productCode = label.match(CODED_ITEM)?.[1];
      if (productCode) productCodes.set(adjacentItem, productCode);
      pendingName = null;
      pendingUnpriced = null;
    }
  }

  discount += recoverLinkedDiscounts(items, linkedDiscounts, subtotal);
  // The paired Québec rate identifies a generic 5% line on the same subtotal.
  if (subtotal !== null && taxLines.some(({ label }) => label === 'TVQ')) {
    const gst = taxLines.find(({ label }) => label === FIVE_PERCENT_TAX);
    if (gst && !taxLines.some(({ label }) => /^(TPS|GST)$/.test(label))) gst.label = 'TPS';
  }
  const date = parseCanadianDate(rawText);
  const receipt: ParsedReceipt = {
    storeName: store?.name ?? storeFromHeader(lines),
    storeAddress: null,
    date,
    dateString: date ? (rawText.match(/\b\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}\b/)?.[0] ?? null) : null,
    time: rawText.match(/\b([01]\d|2[0-3]):([0-5]\d)\b/)?.[0] ?? null,
    items,
    subtotal,
    tax: taxLines.length
      ? Math.round(taxLines.reduce((sum, entry) => sum + entry.amount * 100, 0)) / 100
      : taxTotal,
    taxLines,
    discount: discount ? discount / 100 : null,
    total: printedTotals.size === 1 ? (printedTotals.values().next().value ?? null) : null,
    paymentMethod: /\b(?:INTERAC|VISA|MASTERCARD|DEBIT|DÉBIT)\b/i.test(rawText) ? 'card' : null,
    rawText,
    confidence: 65,
    countryCode: 'CA',
    currency: 'CAD',
    parsingMethod: 'generic',
  };
  if (receipt.total === null) {
    const candidates = printedTotals.size > 0 ? printedTotals : amountsAfterTax;
    const reconciled = [...candidates].filter((total) =>
      canadianAmountsReconcile({ ...receipt, total })
    );
    receipt.total =
      reconciled.length === 1 ? reconciled[0] : confirmTotalFromCash(financialLines, printedTotals);
  }
  if (
    receipt.total === null &&
    printedTotals.size === 0 &&
    damagedFinalTotals === 1 &&
    subtotal !== null &&
    receipt.tax !== null &&
    receipt.tax >= 0 &&
    tips.size === 0 &&
    readPrintedItemCount(financialLines) === items.length &&
    items.every((item) => item.totalPrice > 0) &&
    canadianSubtotalDifferenceCents(receipt) === 0
  ) {
    receipt.total = (Math.round(subtotal * 100) + Math.round(receipt.tax * 100)) / 100;
  }
  if (
    totalPriority < ROUNDED_TOTAL_PRIORITY &&
    subtotal !== null &&
    purchases.size === 1 &&
    purchases.has(Math.round((subtotal + (receipt.tax ?? 0)) * 100) / 100)
  ) {
    const paid = Math.round((subtotal + (receipt.tax ?? 0)) * 100) / 100;
    if (
      receipt.total === null ||
      (receipt.total > 0 &&
        receipt.total < paid &&
        paid.toFixed(2).endsWith(receipt.total.toFixed(2)))
    ) {
      receipt.total = paid;
    }
  }
  const lastItem = items.at(-1);
  if (
    lastItem &&
    subtotal !== null &&
    subtotal > 0 &&
    receipt.total === subtotal &&
    lastItem.totalPrice === subtotal &&
    items.length > 1 &&
    items.slice(0, -1).every((item) => item.totalPrice > 0) &&
    discount === 0 &&
    readPrintedItemCount(financialLines) === items.length
  ) {
    // A summary amount copied onto the last product would make its price
    // equal to the entire purchase. Keep the product available for review.
    Object.assign(lastItem, { totalPrice: 0, unitPrice: 0, confidence: 0 });
  }
  if (
    receipt.total === null &&
    printedTotals.size === 0 &&
    receipt.subtotal !== null &&
    receipt.tax !== null
  ) {
    const expectedCents = Math.round(receipt.subtotal * 100) + Math.round(receipt.tax * 100);
    if (weakTotals.has(expectedCents / 100)) receipt.total = expectedCents / 100;
  }
  if (totalPriority < ROUNDED_TOTAL_PRIORITY && !canadianAmountsReconcile(receipt)) {
    const combinedSubtotal =
      foodSubtotal !== null && barSubtotal !== null
        ? Math.round((foodSubtotal + barSubtotal) * 100) / 100
        : null;
    receipt.total =
      confirmSubtotalTotal(
        financialLines,
        { ...receipt, subtotal: subtotal ?? combinedSubtotal },
        tips,
        finalTotalLine
      ) ?? receipt.total;
    if (taxLines.length === 0 && finalTotalLine >= 0) {
      const shifted = finalTotalLine >= 2 ? readShiftedTotal(financialLines, finalTotalLine) : null;
      const recovered = shifted ?? readSettlementTotal(financialLines, finalTotalLine, receipt);
      if (recovered) Object.assign(receipt, recovered);
    }
  }
  if (
    unpricedProducts.length === 1 &&
    items.length > 0 &&
    readPrintedItemCount(financialLines) === items.length + 1 &&
    items.every((item) => item.quantity === 1 && item.totalPrice > 0) &&
    subtotal !== null &&
    receipt.total !== null &&
    printedTotals.size === 1 &&
    printedTotals.has(receipt.total) &&
    totalPriority >= 2 &&
    totalPriority < ROUNDED_TOTAL_PRIORITY &&
    Math.round(subtotal * 100) + Math.round((receipt.tax ?? 0) * 100) ===
      Math.round(receipt.total * 100) &&
    !financialLines.some(
      (line) => DISCOUNT.test(line.trim()) || ROUNDING_ADJUSTMENT.test(line.trim())
    )
  ) {
    const missingCents =
      Math.round(subtotal * 100) -
      items.reduce((sum, item) => sum + Math.round(item.totalPrice * 100), 0);
    if (missingCents > 0) {
      const { name, index } = unpricedProducts[0];
      const price = missingCents / 100;
      items.splice(index, 0, {
        name,
        quantity: 1,
        totalPrice: price,
        unitPrice: price,
        unit: 'each',
        confidence: 0,
        estimatedPrice: true,
      });
      receipt.itemReadingIssue = 'prices';
    }
  }
  if (date && receipt.storeName && !receipt.itemReadingIssue && canadianAmountsReconcile(receipt))
    receipt.confidence = 80;
  if (receipt.total === null && printedTotals.size === 0 && totalModel) {
    const suggestion = suggestReceiptTotal(financialLines, totalModel);
    if (suggestion) {
      const withPrintedTotal = [...financialLines];
      withPrintedTotal[suggestion.line] = 'TOTAL ' + (suggestion.cents / 100).toFixed(2);
      const candidate = parseCanadianReceipt(withPrintedTotal);
      if (canadianAmountsReconcile(candidate)) {
        return { ...candidate, rawText, confidence: receipt.confidence };
      }
    }
  }
  return receipt;
}
