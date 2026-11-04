import { CANADA } from '../../config/countries/ca';
import { buildValidatedDateTime } from '../../utils/dateTime';
import type { ParsedItem, ParsedReceipt } from './parser';

const MONEY = /(-?\d+(?:[ \u00a0]\d{3})*[.,]\d{2})\s*(-)?\s*\$?\s*[A-Z]{0,2}\s*$/i;
const STORES = [
  { name: 'Walmart', pattern: /\bWAL[ -]?MART\b/i },
  { name: 'Costco', pattern: /\bCOSTCO\b/i },
  { name: 'Maxi', pattern: /\bMAXI\b/i },
  { name: 'Super C', pattern: /\bSUPER\s*C\b/i },
  { name: 'IKEA', pattern: /\b[Il1]KEA\b/i },
];

const METADATA =
  /^(?:ART\s*\/\s*EAN|EAN\b|SKU\b|DATE\b|HEURE\b|TEL\b|T[ÉE]L[ÉE]PHONE\b|RELEV[ÉE]\b|TYPE\s*:|COMPTE\b|N[°O.]?\s*DE CARTE|#|AUTOR|NOMBRE D['’ ]ARTICLE|TAXES?\b|TPS\b|TVQ\b|GST\b|QST\b|SOUS[ -]?TOTAL|SUB[ -]?TOTAL|TOTAL\b|MERCI\b|BIENVENUE\b|WWW\.|HTTPS?:|LU-VE|LUN\b)/i;

function description(text: string): string | null {
  const value = text
    .trim()
    .replace(/^\d{4,}\s+/, '')
    .replace(/\s+\d{4,}$/, '');
  if (
    !/\p{L}{2}/u.test(value) ||
    METADATA.test(value) ||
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
  return (
    lines
      .slice(0, 8)
      .find((line) => !MONEY.test(line) && description(line) !== null)
      ?.trim() ?? null
  );
}

export function isCanadianReceipt(text: string): boolean {
  return (
    [...CANADA.signals, ...CANADA.taxIdPatterns].some((pattern) => pattern.test(text)) ||
    (!/\bUSD\b|US\$|€/i.test(text) &&
      STORES.some(({ pattern }) => pattern.test(text.split('\n').slice(0, 12).join('\n'))))
  );
}

export function parseCanadianDate(text: string): Date | null {
  const iso = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (iso) return buildValidatedDateTime(+iso[3], +iso[2], +iso[1], null);
  const numeric = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|20\d{2})\b/);
  if (!numeric) {
    const months = [
      'JAN',
      'FEV',
      'MAR',
      'AVR',
      'MAI',
      'JUIN',
      'JUIL',
      'AOU',
      'SEP',
      'OCT',
      'NOV',
      'DEC',
    ];
    const named = text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .match(/\b(\d{1,2})\s+([A-Z]+)\.?\s+(20\d{2})\b/);
    if (!named) return null;
    const month = months.findIndex((prefix) => named[2].startsWith(prefix));
    return month < 0 ? null : buildValidatedDateTime(+named[1], month + 1, +named[3], null);
  }
  const first = +numeric[1];
  const second = +numeric[2];
  const year = +numeric[3] < 100 ? +numeric[3] + 2000 : +numeric[3];
  if (first <= 12 && second <= 12 && first !== second) return null;
  return first > 12
    ? buildValidatedDateTime(first, second, year, null)
    : buildValidatedDateTime(second, first, year, null);
}

export function parseCanadianReceipt(lines: string[]): ParsedReceipt {
  const rawText = lines.join('\n');
  const store = STORES.find(({ pattern }) => pattern.test(lines.slice(0, 12).join('\n')));
  const items: ParsedItem[] = [];
  const taxLines: { label: string; amount: number }[] = [];
  let subtotal: number | null = null;
  let total: number | null = null;
  let discount = 0;
  let inTotals = false;
  let pendingName: string | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    const money = line.match(MONEY);
    if (!money) {
      if (/^ART\s*\/\s*EAN\b/i.test(line)) pendingName = null;
      else if (!inTotals && description(line)) pendingName = description(line);
      continue;
    }
    const amount = Math.round(Number(money[1].replace(/[ \u00a0]/g, '').replace(',', '.')) * 100);
    const cents = money[2] ? -Math.abs(amount) : amount;
    const label = line
      .slice(0, money.index)
      .trim()
      .replace(/[:$]\s*$/, '')
      .trim();
    if (/^(?:TPS|TVQ|GST|QST|HST|TVH)\b/i.test(label)) {
      taxLines.push({ label: label.match(/^[A-Z]+/i)![0].toUpperCase(), amount: cents / 100 });
      inTotals = true;
    } else if (/^(?:SOUS[ -]?TOTAL|SUB[ -]?TOTAL)\b/i.test(label)) {
      subtotal = cents / 100;
      inTotals = true;
    } else if (
      /^(?:TOTAL(?: À PAYER| A PAYER)?|NET À PAYER|NET A PAYER|AMOUNT DUE)$/i.test(label)
    ) {
      total = cents / 100;
      inTotals = true;
    } else if (/\b(?:RABAIS|COUPON|DISCOUNT|ÉCONOMIE|ECONOMIE)\b/i.test(label) || cents < 0) {
      if (inTotals) continue;
      const previous = items[items.length - 1];
      if (previous && previous.totalPrice >= Math.abs(cents) / 100) {
        discount += Math.abs(cents);
        previous.totalPrice = Math.round(previous.totalPrice * 100 - Math.abs(cents)) / 100;
        previous.unitPrice = previous.totalPrice / previous.quantity;
      }
    } else if (!inTotals) {
      if (
        /\b(?:VISA|DEBIT|DÉBIT|INTERAC|MASTERCARD|COMPTANT|CASH|CHANGE|MONNAIE|SOLDE|CAISSE|TEL)\b/i.test(
          label
        )
      )
        continue;
      if (STORES.some(({ pattern }) => pattern.test(label))) continue;
      const quantityLine = label.match(
        /^(\d+(?:[.,]\d+)?)\s*(kg|lb)?\s*[@x×*]\s*\d+[.,]\d{2}\s*\/?(?:kg|lb)?$/i
      );
      if (quantityLine) {
        const quantity = Number(quantityLine[1].replace(',', '.'));
        const unit = (quantityLine[2]?.toLowerCase() as 'kg' | 'lb') || 'each';
        if (pendingName && quantity > 0 && cents > 0) {
          items.push({
            name: pendingName,
            quantity,
            unit,
            totalPrice: cents / 100,
            unitPrice: cents / 100 / quantity,
            confidence: 65,
          });
          pendingName = null;
          continue;
        }
        const previous = items[items.length - 1];
        if (previous && quantity > 0) {
          previous.quantity = quantity;
          previous.unit = (quantityLine[2]?.toLowerCase() as 'kg' | 'lb') || 'each';
          previous.totalPrice = cents / 100;
          previous.unitPrice = previous.totalPrice / quantity;
        }
        continue;
      }
      if (!label && pendingName && cents > 0) {
        items.push({
          name: pendingName,
          quantity: 1,
          unit: 'each',
          totalPrice: cents / 100,
          unitPrice: cents / 100,
          confidence: 60,
        });
        pendingName = null;
        continue;
      }
      if (METADATA.test(label)) continue;
      const withoutSku = label.replace(/^\d{4,}\s+/, '');
      const quantityName = withoutSku.match(/^(\d+(?:[.,]\d+)?)\s*[@x×*]\s*(.+)$/i);
      const quantity = quantityName ? Number(quantityName[1].replace(',', '.')) : 1;
      const name = quantityName ? quantityName[2] : withoutSku;
      if (!/\p{L}/u.test(name) || quantity <= 0 || cents <= 0) continue;
      items.push({
        name,
        quantity,
        unitPrice: cents / 100 / quantity,
        totalPrice: cents / 100,
        unit: 'each',
        confidence: 65,
      });
      pendingName = null;
    }
  }

  const date = parseCanadianDate(rawText);
  return {
    storeName: store?.name ?? storeFromHeader(lines),
    storeAddress: null,
    date,
    dateString: date ? (rawText.match(/\b\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}\b/)?.[0] ?? null) : null,
    time: rawText.match(/\b([01]\d|2[0-3]):([0-5]\d)\b/)?.[0] ?? null,
    items,
    subtotal,
    tax: taxLines.length
      ? Math.round(taxLines.reduce((sum, entry) => sum + entry.amount * 100, 0)) / 100
      : null,
    taxLines,
    discount: discount ? discount / 100 : null,
    total,
    paymentMethod: /\b(?:INTERAC|VISA|MASTERCARD|DEBIT|DÉBIT)\b/i.test(rawText) ? 'card' : null,
    rawText,
    confidence: 65,
    countryCode: 'CA',
    currency: 'CAD',
    parsingMethod: 'generic',
  };
}
