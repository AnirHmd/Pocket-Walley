import type { OcrBlock } from './index';
import { amountLabel, printedTotalPriority, RECEIPT_MONEY } from './receiptTotal';

interface PositionedLine {
  text: string;
  centerY: number;
  left: number;
  right: number;
  height: number;
}

/**
 * Fraction of the median line height within which two lines are considered
 * to sit on the same printed row. Generous enough to absorb the slight skew
 * of a hand-held photo, tight enough to keep adjacent rows apart.
 */
const ROW_TOLERANCE_RATIO = 0.6;

function isAmountOnly(text: string): boolean {
  const money = text.match(RECEIPT_MONEY);
  return money !== null && /^(?:RM|CAD|\$)?\s*$/i.test(text.slice(0, money.index));
}

function isSplitTotal(first: PositionedLine, second: PositionedLine): boolean {
  const [label, value] = first.left < second.left ? [first, second] : [second, first];
  if (label.right > value.left) return false;
  const overlap =
    Math.min(label.centerY + label.height / 2, value.centerY + value.height / 2) -
    Math.max(label.centerY - label.height / 2, value.centerY - value.height / 2);
  return (
    overlap >= Math.min(label.height, value.height) / 2 &&
    isAmountOnly(value.text) &&
    printedTotalPriority(amountLabel(label.text)) > 0
  );
}

function rowText(row: PositionedLine[], medianHeight: number): string {
  row.sort((a, b) => a.left - b.left);
  // A distant integer in the middle of a total row is a separate column,
  // not the thousands group of the final amount.
  const [label, column, value] = row;
  if (
    row.length === 3 &&
    /^\d{1,3}$/.test(column.text) &&
    value.left - column.right > medianHeight * 2 &&
    isAmountOnly(value.text) &&
    printedTotalPriority(amountLabel(label.text)) > 0
  ) {
    return label.text + ' ' + value.text;
  }
  return row.map(({ text }) => text).join(' ');
}

/**
 * Rebuilds the printed rows of a receipt from OCR geometry.
 *
 * OCR engines segment columnar receipts into one block per column, so the
 * flattened line list arrives in block order: every product name first, then
 * every unit price, then every line total. Text parsing cannot recover the
 * association from that ordering.
 *
 * Grouping lines by vertical position and re-joining them left-to-right
 * restores the row a human sees:
 *   "2 ZUMO NARANJA C/PULPA" + "1,75" + "3,50"
 *     -> "2 ZUMO NARANJA C/PULPA 1,75 3,50"
 *
 * For single-column receipts every row holds one line, so this is a no-op.
 */
export function reconstructRows(blocks: OcrBlock[], priceColumnOffset = 0): string[] {
  const lines: PositionedLine[] = [];

  for (const block of blocks) {
    for (const line of block.lines) {
      const text = line.text.trim();
      if (!text) continue;
      const { top, height, left, width } = line.boundingBox;
      lines.push({ text, centerY: top + height / 2, left, right: left + width, height });
    }
  }

  if (lines.length === 0) return [];

  const sortedHeights = lines.map((l) => l.height).sort((a, b) => a - b);
  const medianHeight = sortedHeights[Math.floor(sortedHeights.length / 2)];
  const tolerance = Math.max(medianHeight * ROW_TOLERANCE_RATIO, 1);
  // Only movable fragments are standalone amounts to the right of the text.
  // Inline rows and amounts printed under their labels keep their positions.
  if (priceColumnOffset !== 0) {
    const amountLines = lines.filter((line) => isAmountOnly(line.text));
    const textLeft = lines
      .filter((line) => /\p{L}/u.test(line.text) && !isAmountOnly(line.text))
      .map((line) => line.left)
      .sort((a, b) => a - b);
    const medianLeft = textLeft[Math.floor(textLeft.length / 2)];
    const rightColumn = amountLines.filter((line) => line.left > medianLeft + medianHeight * 3);
    if (rightColumn.length >= 2) {
      for (const line of rightColumn) line.centerY += medianHeight * priceColumnOffset;
    }
  }
  lines.sort((a, b) => a.centerY - b.centerY);

  const rows: PositionedLine[][] = [];
  let current: PositionedLine[] = [];
  let currentCenter = 0;

  for (const line of lines) {
    if (
      current.length === 0 ||
      Math.abs(line.centerY - currentCenter) <= tolerance ||
      (current.length === 1 &&
        Math.abs(line.centerY - currentCenter) <= medianHeight &&
        isSplitTotal(current[0], line))
    ) {
      current.push(line);
      currentCenter = current.reduce((sum, l) => sum + l.centerY, 0) / current.length;
    } else {
      rows.push(current);
      current = [line];
      currentCenter = line.centerY;
    }
  }

  if (current.length > 0) rows.push(current);

  return rows.map((row) => rowText(row, medianHeight));
}
