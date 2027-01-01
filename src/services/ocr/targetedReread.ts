import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { recognizeText, type OcrLine, type OcrResult } from './index';
import { detectImageZones } from './imageOcr';
import { parseCapture } from './parseCapture';
import { reconstructRows } from './rowReconstructor';
import { amountLabel, isSubtotalLabel, printedTotalPriority, RECEIPT_MONEY } from './receiptTotal';
import {
  canadianAmountsReconcile,
  readPrintedItemCount,
  unpricedCodedProduct,
} from './canadianReceipt';
import type { ParsedReceipt } from './parser';
import type { ZoneDefinition } from '../../types/zones';

type Dimensions = { width: number; height: number };
type Crop = Dimensions & { originX: number; originY: number };

function summaryLabel(text: string) {
  const money = text.match(RECEIPT_MONEY);
  const label = amountLabel(money ? text.slice(0, money.index) : text);
  return (
    isSubtotalLabel(label) ||
    /^TOTAL\s+(?:DES\s+)?ARTICLES\b/i.test(label) ||
    printedTotalPriority(label) > 0
  );
}

export function itemCrop(ocr: OcrResult, size: Dimensions, zones: ZoneDefinition[]): Crop | null {
  const itemZones = zones.filter(({ type }) => type === 'product_names' || type === 'prices');
  if (!itemZones.length) return null;
  const boxes = itemZones.map(({ boundingBox }) => boundingBox);
  const left = Math.max(0, Math.floor((Math.min(...boxes.map((b) => b.x)) - 0.035) * size.width));
  const right = Math.min(
    size.width,
    Math.ceil((Math.max(...boxes.map((b) => b.x + b.width)) + 0.035) * size.width)
  );
  const top = Math.max(0, Math.floor((Math.min(...boxes.map((b) => b.y)) - 0.02) * size.height));
  const bottomOfZones = Math.ceil(
    (Math.max(...boxes.map((b) => b.y + b.height)) + 0.025) * size.height
  );
  const summary = Math.min(
    ...ocr.blocks
      .flatMap((b) => b.lines)
      .filter((line) => summaryLabel(line.text) && line.boundingBox.top > top + size.height * 0.08)
      .map((line) => line.boundingBox.top)
  );
  const bottom = Math.min(size.height, bottomOfZones, Math.round(summary));
  if (right - left < 50 || bottom - top < 50 || bottom - top > size.height * 0.8) return null;
  return { originX: left, originY: top, width: right - left, height: bottom - top };
}

function asBlock(line: OcrLine) {
  return { ...line, lines: [line] };
}

// Only recognized glyphs in a money-shaped suffix are candidates. A second
// reading and the printed count/total decide whether that suffix is usable.
const FADED_PRICE = /(\d+)(?:[.,]\s*|\s+)([0-9AOQIlSB]{2})\s*$/i;
const DIGIT_GLYPHS: Record<string, string> = {
  A: '4',
  O: '0',
  Q: '9',
  I: '1',
  L: '1',
  S: '5',
  B: '8',
};

function fadedAmount(text: string) {
  const match = text.match(FADED_PRICE);
  if (!match || /^\d{2}$/.test(match[2])) return null;
  const cents = [...match[2].toUpperCase()].map((digit) => DIGIT_GLYPHS[digit] ?? digit).join('');
  return { index: match.index ?? 0, amount: match[1] + '.' + cents };
}

function replaceFadedAmount(ocr: OcrResult, target: OcrLine, amount: string): OcrResult {
  const match = fadedAmount(target.text);
  if (!match) return ocr;
  const blocks = ocr.blocks.map((block) => ({
    ...block,
    lines: block.lines.map((line) =>
      line === target ? { ...line, text: line.text.slice(0, match.index) + amount } : line
    ),
  }));
  const lines = reconstructRows(blocks);
  return { ...ocr, blocks, lines, text: lines.join('\n') };
}

export function findFadedPrice(ocr: OcrResult, crop: Crop): OcrLine | null {
  const candidates = ocr.blocks
    .flatMap(({ lines }) => lines)
    .filter((line) => {
      const match = fadedAmount(line.text);
      const box = line.boundingBox;
      const center = box.top + box.height / 2;
      return (
        match !== null &&
        !summaryLabel(line.text) &&
        center >= crop.originY &&
        center < crop.originY + crop.height &&
        box.left + box.width >= crop.originX + crop.width * 0.75 &&
        (match.index === 0 || /\p{L}{2}/u.test(line.text.slice(0, match.index)))
      );
    });
  return candidates.length === 1 ? candidates[0] : null;
}

export function mergeItemCrop(
  original: OcrResult,
  cropReading: OcrResult,
  crop: Crop,
  pixels: Dimensions
): OcrResult {
  const inside = ({ boundingBox: b }: OcrLine) => {
    const x = b.left + b.width / 2;
    const y = b.top + b.height / 2;
    return (
      x >= crop.originX &&
      x < crop.originX + crop.width &&
      y >= crop.originY &&
      y < crop.originY + crop.height
    );
  };
  const scaleX = crop.width / pixels.width;
  const scaleY = crop.height / pixels.height;
  const replacement = cropReading.blocks
    .flatMap((block) => block.lines)
    .map(({ text, boundingBox: b }) =>
      asBlock({
        text,
        boundingBox: {
          left: crop.originX + b.left * scaleX,
          top: crop.originY + b.top * scaleY,
          width: b.width * scaleX,
          height: b.height * scaleY,
        },
      })
    );
  const blocks = [
    ...original.blocks
      .flatMap((block) => block.lines)
      .filter((line) => !inside(line))
      .map(asBlock),
    ...replacement,
  ];
  const lines = reconstructRows(blocks);
  return { ...original, blocks, lines, text: lines.join('\n') };
}

function printedCountAgrees(candidate: ParsedReceipt, count: number | null) {
  return (
    count === null ||
    candidate.items.length === count ||
    candidate.items.reduce(
      (total, item) =>
        total +
        ((item.unit === 'each' || item.unit === null) && Number.isInteger(item.quantity)
          ? item.quantity
          : 1),
      0
    ) === count
  );
}

export function acceptTargetedReread(
  original: ParsedReceipt,
  candidate: ParsedReceipt,
  count: number | null
): boolean {
  return (
    candidate.countryCode === original.countryCode &&
    candidate.currency === original.currency &&
    candidate.total === original.total &&
    candidate.subtotal === original.subtotal &&
    candidate.tax === original.tax &&
    canadianAmountsReconcile(candidate) &&
    printedCountAgrees(candidate, count) &&
    !candidate.items.some((item) => item.estimatedPrice) &&
    (!canadianAmountsReconcile(original) ||
      !printedCountAgrees(original, count) ||
      original.items.some((item) => item.estimatedPrice))
  );
}

async function transformImage(uri: string, crop: Crop | null, degrees = 0) {
  const context = ImageManipulator.manipulate(uri);
  try {
    if (degrees) context.rotate(degrees);
    if (crop) {
      context.crop(crop);
      const width = Math.min(crop.width * 2, 2000);
      if (width > crop.width) context.resize({ width });
    }
    const image = await context.renderAsync();
    try {
      return await image.saveAsync({ format: SaveFormat.PNG });
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

export function parsedPhoto(ocr: OcrResult, size: Dimensions) {
  const zones = detectImageZones(ocr, size);
  return parseCapture({
    ...zones,
    lines: ocr.lines,
    blocks: ocr.blocks,
    ocrText: ocr.text,
    assumeCanadian: true,
  });
}

export async function rereadItems(
  uri: string,
  original: OcrResult,
  size: Dimensions
): Promise<OcrResult> {
  const initial = parsedPhoto(original, size);
  if (
    !initial ||
    initial.countryCode !== 'CA' ||
    initial.total === null ||
    (canadianAmountsReconcile(initial) && !initial.itemReadingIssue)
  )
    return original;
  const crop = itemCrop(original, size, detectImageZones(original, size).zones);
  if (!crop) return original;
  const count = readPrintedItemCount(original.lines);
  const validate = (combined: OcrResult) => {
    const candidate = parsedPhoto(combined, size);
    return candidate !== null && acceptTargetedReread(initial, candidate, count);
  };
  const reading = await readCrop(uri, crop);
  const combined = reading ? mergeItemCrop(original, reading.ocr, crop, reading.pixels) : null;
  if (combined && validate(combined)) return combined;

  const estimated = initial.items.find((item) => item.estimatedPrice);
  const missingLine =
    estimated &&
    original.blocks
      .flatMap(({ lines }) => lines)
      .find((line) => unpricedCodedProduct(line.text) === estimated.name);
  const priceZone = detectImageZones(original, size).zones.find(({ type }) => type === 'prices');
  if (missingLine && priceZone) {
    const bounds = priceZone.boundingBox;
    const b = missingLine.boundingBox;
    // Use the printed product baseline and the independently detected price column.
    const x = Math.max(0, Math.floor(bounds.x * size.width - b.height * 0.8));
    const y = Math.max(0, Math.floor(b.top - b.height * 0.4));
    const width =
      Math.min(size.width, Math.ceil((bounds.x + bounds.width) * size.width + b.height)) - x;
    const height = Math.min(size.height, Math.ceil(b.top + b.height * 1.4)) - y;
    if (width >= 15 && height >= 12) {
      const focus = await readCrop(uri, { originX: x, originY: y, width, height });
      const amounts =
        focus?.ocr.lines.flatMap((line) => {
          const amount = line.trim().match(/^\$?\s*(\d+)[.,]\s*(\d{2})\s*\$?$/);
          return amount ? [amount[1] + '.' + amount[2]] : [];
        }) ?? [];
      if (amounts.length === 1) {
        const blocks = original.blocks.map((block) => ({
          ...block,
          lines: block.lines.map((line) =>
            line === missingLine ? { ...line, text: line.text + ' ' + amounts[0] } : line
          ),
        }));
        const lines = reconstructRows(blocks);
        const candidate = { ...original, blocks, lines, text: lines.join('\n') };
        if (validate(candidate)) return candidate;
      }
    }
  }

  // A faded glyph may still be ambiguous in the whole item crop. Give the
  // individual price its own pass, with its left edge outside the product text.
  if (count !== null && initial.subtotal !== null) {
    for (const source of combined ? [combined, original] : [original]) {
      const target = findFadedPrice(source, crop);
      const interpreted = target && fadedAmount(target.text);
      if (!target || !interpreted) continue;
      const b = target.boundingBox;
      const x = Math.max(
        crop.originX,
        Math.floor(b.left + (b.width * interpreted.index) / target.text.length - b.height)
      );
      const y = Math.max(0, Math.floor(b.top - b.height * 0.3));
      const w = Math.min(size.width, Math.ceil(b.left + b.width + b.height * 0.8)) - x;
      const h = Math.min(size.height, Math.ceil(b.top + b.height * 1.3)) - y;
      if (w < 15 || h < 12) continue;
      const focused = await readCrop(uri, { originX: x, originY: y, width: w, height: h });
      const amounts = new Set(
        (focused?.ocr.lines ?? [])
          .map((line) => {
            const exact = line.trim().match(/^\$?\s*(\d+)[.,]\s*(\d{2})$/);
            return exact ? exact[1] + '.' + exact[2] : fadedAmount(line)?.amount;
          })
          .filter((amount): amount is string => amount !== undefined)
      );
      if (amounts.size > 1) continue;
      const rereadAmount = amounts.values().next().value;
      if (!rereadAmount && (source !== original || initial.items.length !== count - 1)) continue;
      const corrected = replaceFadedAmount(source, target, rereadAmount ?? interpreted.amount);
      if (validate(corrected)) return { ...corrected, itemPricesNeedReview: true };
    }
  }
  return original;
}

async function readCrop(uri: string, crop: Crop) {
  const image = await transformImage(uri, crop);
  try {
    const reading = await recognizeText(image.uri, image);
    return reading.success && reading.blocks.length > 0 ? { ocr: reading, pixels: image } : null;
  } finally {
    new File(image.uri).delete();
  }
}

/** Retry landscape photos with a quarter turn when the original has no usable financial summary. */
export async function readRotatedReceipt(
  uri: string,
  original: OcrResult,
  size: Dimensions
): Promise<OcrResult> {
  if (size.width <= size.height) return original;
  const initial = parsedPhoto(original, size);
  const textLines = original.blocks
    .flatMap(({ lines }) => lines)
    .filter(({ text }) => /\p{L}{3}/u.test(text));
  const sideways =
    textLines.filter(({ boundingBox }) => boundingBox.height > boundingBox.width).length >
    textLines.length / 2;
  if (!sideways && initial?.total != null && initial.items.length >= 2) return original;
  for (const angle of [-90, 90]) {
    const image = await transformImage(uri, null, angle);
    try {
      const reading = await recognizeText(image.uri, image);
      const parsed = parsedPhoto(reading, image);
      if (parsed?.countryCode === 'CA' && parsed.total !== null && parsed.items.length >= 2) {
        const improved = await rereadItems(image.uri, reading, image).catch(() => reading);
        // The preview still shows the original image. Use the upright reading
        // without overlaying rotated coordinates on that preview.
        return { ...improved, blocks: [], inferredDimensions: size };
      }
    } finally {
      new File(image.uri).delete();
    }
  }
  return original;
}
