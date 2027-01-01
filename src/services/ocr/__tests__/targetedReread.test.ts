import { createManualParsedReceipt, type ParsedItem } from '../parser';
import { acceptTargetedReread, itemCrop, mergeItemCrop } from '../targetedReread';
import type { OcrResult } from '../index';

jest.mock('../index', () => ({ recognizeText: jest.fn() }));

function reading(rows: [text: string, left: number, top: number][]): OcrResult {
  const lines = rows.map(([text]) => text);
  const blocks = rows.map(([text, left, top]) => {
    const boundingBox = { left, top, width: 60, height: 10 };
    return { text, boundingBox, lines: [{ text, boundingBox }] };
  });
  return { success: true, text: lines.join('\n'), blocks, lines };
}

it('keeps the printed summary outside the region and maps the resized crop back onto the photo', () => {
  const original = reading([
    ['MAXI', 50, 20],
    ['PAIN 5.00', 30, 100],
    ['SOUS-TOTAL 7.00', 30, 250],
  ]);
  const crop = itemCrop(original, { width: 300, height: 500 }, [
    {
      id: 'names',
      type: 'product_names',
      isRequired: true,
      boundingBox: { x: 0.1, y: 0.18, width: 0.7, height: 0.62 },
    },
  ]);
  expect(crop).toMatchObject({ originY: 80, height: 170 });
  if (!crop) throw new Error('Expected an item crop');
  const merged = mergeItemCrop(original, reading([['PAIN 7.00', 20, 40]]), crop, {
    width: crop.width * 2,
    height: crop.height * 2,
  });
  expect(merged.lines).toEqual(['MAXI', 'PAIN 7.00', 'SOUS-TOTAL 7.00']);
  expect(merged.blocks.find(({ text }) => text === 'PAIN 7.00')?.boundingBox.top).toBe(100);
});

it('requires the new listing to match both the unchanged total and printed item count', () => {
  const item = (name: string, totalPrice: number): ParsedItem => ({
    name,
    totalPrice,
    unitPrice: totalPrice,
    quantity: 1,
    unit: 'each',
    confidence: 80,
  });
  const before = {
    ...createManualParsedReceipt(),
    countryCode: 'CA' as const,
    currency: 'CAD',
    subtotal: 7,
    total: 7,
    items: [item('PAIN', 5)],
  };
  const improved = { ...before, items: [item('PAIN', 5), item('LAIT', 2)] };
  expect(acceptTargetedReread(before, improved, 2)).toBe(true);
  expect(acceptTargetedReread(before, { ...improved, items: [item('PAIN', 7)] }, 2)).toBe(false);
  expect(acceptTargetedReread(before, { ...improved, currency: 'EUR' }, 2)).toBe(false);
  expect(acceptTargetedReread(improved, before, 2)).toBe(false);
});
