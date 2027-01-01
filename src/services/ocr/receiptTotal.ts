export const RECEIPT_MONEY =
  /(-?(?:\d{1,3}(?:[., \u00a0\u202f]\d{3})+|\d+)[ \u00a0\u202f]*[.,][ \u00a0\u202f]*\d{2})\s*(-)?\s*(?:\$\s*(?:CA|CAD)?|CAD)?\s*(?:[A-Z]{1,2})?$/i;

export const ROUNDED_TOTAL_PRIORITY = 4;
const ADJUSTED_TOTAL =
  /^(?:(?:NET )?TOTAL (?:AM(?:OUN)?T )?(?:ROUNDED|AFTER (?:ROUNDING|ADJ(?:USTMENT)?))|ROUNDED TOTAL|TOTAL APRES ARRONDI)$/;
const PAYABLE_TOTAL =
  /^(?:(?:NET|MONTANT) A PAYER|MONTANT PAYABLE|TOTAL (?:A PAYER|A REGLER|TO PAY|(?:AM(?:OUN)?T )?(?:DUE|PAYABLE))|DUE|AMOUNT TO BE PAID|(?:GRAND|FINAL) TOTAL)$/;
const BALANCE_DUE = /^(?:(?:AM(?:OUN)?T|BALANCE) DUE|SOLDE A PAYER)$/;
const TOTAL_WITH_TAX = /^(?:SUB(?:TOTAL| TOTAL)|SBTL)\s+(?:W\/\s*|WITH\s+)TAX(?:ES)?$/;
const RECEIPT_TOTAL =
  /^(?:TOTAL(?: TTC| SALES| AMOUNT| AMT| FACTURE)?|(?:BILL|SALES|CHECK|TAKE[ -]?OUT|TO STAY|DRIVE[ -]?THRU) TOTAL|MONTANT TOTAL)$/;
const INTERMEDIATE_TOTAL = /^(?:(?:NET|ORDER) TOTAL|NET AM(?:OUN)?T)$/;
const INCLUDED_TAX =
  /\s+\(?(?:(?:INCL(?:USIVE|UDING|UDES?)?\.?(?:\s*OF)?|INC\.?)\s*(?:GST|HST|TPS|TVQ|TAX(?:ES)?)(?:\s*@?\s*\d+(?:[.,]\d+)?\s*%)?|(?:GST|HST|TPS|TVQ|TAX(?:ES)?)\s+(?:INCL|INC)\.?)\)?$/;
const FRENCH_INCLUDED_TAX = /\s+\(?TAXES INCLUSES?\)?$/;
const CASH_TENDER =
  /^(?:CASH(?: PAID| TENDERED| RECEIVED)?|(?:ARGENT )?COMPTANT|PAYMENT|PAIEMENT|(?:AMOUNT )?TENDERED)$/i;
const CASH_CHANGE = /^(?:(?:CASH )?CHANGE(?: DUE)?|MONNAIE(?: RENDUE)?|CG)$/i;
const OTHER_TENDER =
  /\b(?:VISA|MASTERCARD|AMEX|CARTE|CARD|D[ÉE]BIT|INTERAC|CREDIT|CASHBACK|CASH BACK)\b/i;
const NON_FINAL_TOTAL =
  /^(?:\d{1,2}\s+)?T[O0]T[A4]L\s+(?:QT[ÉEY]|QUANTITY|ITEMS?|GST|TPS|TVQ|TAX(?:ES)?|SAVINGS?|[ÉE]CONOMIES?|DISCOUNTS?|RABAIS|LOYALTY|FID[ÉE]LIT[ÉE])\b/i;
const SUBTOTAL_LABEL =
  /^(?:(?:S[O0U]US|(?:NET )?(?:SU[B8]|SIB|BUB))[\s\p{Pd}]*T[O0]TAL|SUBT TOTAL|SUB\s*\/\s*TTL|(?:TOTAL|MONTANT) PARTIEL|(?:TOTAL|MONTANT) (?:AVANT TAXES|HORS TAXES)|TOTAL HT|(?:TOTAL|AMOUNT) BEFORE TAX(?:ES)?|ITEMS? SUBTOTAL|TOTAL PARCIAL)$/u;

export function amountLabel(text: string): string {
  return text
    .trim()
    .replace(/[:$\s]+$/, '')
    .replace(/\s+/g, ' ');
}

export function isSubtotalLabel(label: string): boolean {
  return SUBTOTAL_LABEL.test(
    amountLabel(label).normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()
  );
}

export function isSubtotalLine(line: string): boolean {
  const money = line.trim().match(RECEIPT_MONEY);
  return isSubtotalLabel(money ? line.trim().slice(0, money.index) : line);
}

export function printedTotalPriority(label: string): number {
  const normalized = label
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(
      /^(?:\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?[/-]?\s+)?\d{1,2}:\s*\d{2}(?:\s*(?:AM|PM|A|P)(?=\s|TOTAL\b))?\s*/,
      ''
    )
    .replace(/^[*•]+\s*/, '')
    .replace(
      /\b(?:TOTA\s+L|TOTA(?:LE?|Y|[!)])?|TOTL|TOTTAL|TOTALL|TOIAL|T07AL|TUTAL)(?!\w)/g,
      'TOTAL'
    )
    .replace(/^URDER TOTAL$/, 'ORDER TOTAL')
    .replace(/\s+(?:RS\.|INR)$|\s*₹$/, '')
    .replace(/(?:^|[\s(:])(?:CAD|RM|MYR)(?=[\s):]|$)\)?[:]?/g, ' ')
    .replace(/\s*[:$]+\s*$/, '')
    .replace(/\s*\(/g, ' (')
    .replace(/\s+\./g, '.')
    .replace(/\s+/g, ' ')
    .trim();
  const withoutTax = normalized
    .replace(INCLUDED_TAX, '')
    .replace(FRENCH_INCLUDED_TAX, '')
    .replace(/^(NET AM(?:OUN)?T)\s+@\s*(?:GST|HST|TPS|TVQ)\s*\d+(?:[.,]\d+)?\s*%$/, '$1');
  if (ADJUSTED_TOTAL.test(withoutTax)) return ROUNDED_TOTAL_PRIORITY;
  if (PAYABLE_TOTAL.test(withoutTax)) return 3;
  if (
    BALANCE_DUE.test(withoutTax) ||
    TOTAL_WITH_TAX.test(withoutTax) ||
    INTERMEDIATE_TOTAL.test(withoutTax)
  )
    return 1;
  if (RECEIPT_TOTAL.test(withoutTax)) return withoutTax === normalized ? 2 : 1;
  return 0;
}

/** Repair currency and decimal glyphs only when an explicit total label precedes them. */
export function normalizePrintedTotalAmount(line: string): string {
  const amount = line.match(
    /(?:\$\s*|(?<=\s)[Ss](?=[\dZz]))?(-?[\dZz]+)[ \t]*([.,-])[ \t]*([\dOo]{2})(?:\s*(?:CAD|\$))?$/i
  );
  if (!amount || !printedTotalPriority(amountLabel(line.slice(0, amount.index)))) return line;
  const integer = amount[1].replace(/^[Zz](?=\d)/, '2');
  if (!/^-?\d+$/.test(integer)) return line;
  return line.slice(0, amount.index) + integer + '.' + amount[3].replace(/o/gi, '0');
}

export function moneyCents(money: RegExpMatchArray): number {
  const amount = Number(money[1].replace(/[., \u00a0\u202f]/g, ''));
  return money[2] ? -Math.abs(amount) : amount;
}

/** An intact payable field can survive in the native reading when rows are merged. */
export function confirmNativePayableTotal(rows: string[], nativeLines: string[]): number | null {
  const amounts = new Set(receiptTotalCandidates(rows).map(({ cents }) => cents));
  const payable = new Set<number>();
  for (const line of nativeLines) {
    const money = line.trim().match(RECEIPT_MONEY);
    if (!money || printedTotalPriority(amountLabel(line.trim().slice(0, money.index))) !== 3)
      continue;
    const cents = moneyCents(money);
    if (Number.isSafeInteger(cents) && cents > 0) payable.add(cents);
  }
  const cents = payable.size === 1 ? payable.values().next().value : undefined;
  return cents !== undefined && amounts.has(cents) ? cents / 100 : null;
}

interface Candidate {
  cents: number;
  line: number;
  exactLabel: boolean;
  totalCue: boolean;
  excluded: boolean;
  features: number[];
}

export interface ReceiptTotalModel {
  weights: readonly number[];
  minimumGap: number;
}

export function receiptTotalCandidates(lines: string[]): Candidate[] {
  const candidates: Candidate[] = [];
  let previousLabel = '';
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line) continue;
    const money = line.match(RECEIPT_MONEY);
    if (!money) {
      previousLabel = amountLabel(line);
      continue;
    }

    const label = amountLabel(line.slice(0, money.index)) || previousLabel;
    previousLabel = '';
    const cents = moneyCents(money);
    if (!Number.isSafeInteger(cents) || cents <= 0) continue;
    const normalized = label.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
    const exactLabel = printedTotalPriority(label) > 0;
    const totalCue = /\b(?:T[O0]T[A4]L|(?:AMOUNT|BALANCE)\s*DUE|A PAYER)\b/.test(normalized);
    const excluded =
      !exactLabel &&
      (isSubtotalLabel(label) ||
        /\b(?:SUB\s*TOTAL|SOUS[ -]*TOTAL|TAX(?:ES)?|TPS|TVQ|TVH|GST|QST|HST|PST|ROUNDING|ARRONDI|CHANGE|MONNAIE|TENDER(?:ED)?|VISA|MASTERCARD|DEBIT|INTERAC|CASH|COMPTANT|PAIEMENT|PAYMENT|SAVINGS|ECONOMIES?|TIP|GRATUITY|POURBOIRE)\b/.test(
          normalized
        ));
    candidates.push({
      cents,
      line: index,
      exactLabel,
      totalCue,
      excluded,
      features: [
        Number(exactLabel),
        Number(totalCue),
        Number(/\b(?:GRAND|NET|DUE|A PAYER|AMOUNT|AMT|MONTANT|TTC)\b/.test(normalized)),
        index / Math.max(1, lines.length - 1),
        Number(normalized.length <= 22),
      ],
    });
  }

  const largest = candidates.reduce((max, { cents }) => Math.max(max, cents), 1);
  for (const candidate of candidates) {
    candidate.features.push(candidate.cents / largest);
  }
  return candidates;
}

/** Confirms a printed total-like amount using a single cash settlement. */
export function confirmTotalFromCash(lines: string[], disputedTotals: ReadonlySet<number>) {
  let tender: { cents: number; line: number } | undefined;
  let settlement: { cents: number; tenderLine: number } | undefined;
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (/\b(?:PARTIAL PAYMENT|SPLIT PAYMENT|PAIEMENT PARTIEL)\b/i.test(line)) return null;
    const money = line.match(RECEIPT_MONEY);
    if (!money) continue;
    const label = amountLabel(line.slice(0, money.index))
      .replace(/\s*(?::?\s*(?:RM|CAD))$/i, '')
      .replace(/:$/, '')
      .trim();
    if (OTHER_TENDER.test(label)) return null;
    const cents = moneyCents(money);
    if (!Number.isSafeInteger(cents) || cents < 0) continue;
    if (CASH_TENDER.test(label)) {
      if (tender && tender.cents !== cents) return null;
      tender = { cents, line: index };
      continue;
    }
    if (!tender) continue;
    const abbreviatedChange =
      /^CC$/i.test(label) &&
      /^TL\b/i.test(lines[tender.line - 1]?.trim() ?? '') &&
      disputedTotals.size === 0;
    if (!CASH_CHANGE.test(label) && !abbreviatedChange) continue;
    const paid = tender.cents - cents;
    if (paid <= 0 || index - tender.line > 3 || (settlement && settlement.cents !== paid))
      return null;
    settlement ??= { cents: paid, tenderLine: tender.line };
    tender = undefined;
  }
  if (!settlement || tender) return null;
  const { cents, tenderLine } = settlement;
  const paid = cents / 100;
  if (disputedTotals.size) return disputedTotals.has(paid) ? paid : null;

  const precedingLines = lines.slice(0, tenderLine);
  const hasPrintedCandidate = receiptTotalCandidates(precedingLines).some((candidate) => {
    if (candidate.cents !== cents) return false;
    if (candidate.exactLabel) return true;
    const label = amountLabel(precedingLines[candidate.line].trim().replace(RECEIPT_MONEY, ''));
    // The OCR can put two label/amount pairs on the same row.
    if (/[.,]\d{2}\s+(?:GRAND |NET )?TOTAL$/i.test(label)) return true;
    return /^(?:\d{1,2}\s+)?(?:T[O0]T[A4]L|T?TL)\b/i.test(label) && !NON_FINAL_TOTAL.test(label);
  });
  return hasPrintedCandidate ? paid : null;
}

export function rankReceiptTotals(candidates: Candidate[], weights: readonly number[]) {
  const ranked = new Map<number, Candidate & { score: number }>();
  for (const candidate of candidates) {
    if (candidate.excluded) continue;
    const score = candidate.features.reduce(
      (sum, feature, index) => sum + feature * weights[index],
      0
    );
    const existing = ranked.get(candidate.cents);
    if (!existing || score > existing.score) ranked.set(candidate.cents, { ...candidate, score });
  }
  return [...ranked.values()].sort((a, b) => b.score - a.score);
}

export function suggestReceiptTotal(lines: string[], model: ReceiptTotalModel) {
  const [best, next] = rankReceiptTotals(receiptTotalCandidates(lines), model.weights);
  if (!best?.totalCue || !next || best.score - next.score < model.minimumGap) return null;
  return best;
}
