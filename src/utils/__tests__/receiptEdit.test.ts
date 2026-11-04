import { editedReceiptAmounts } from '../receiptEdit';

const original = { totalAmount: 1837, subtotal: 1598, taxAmount: 239, discountAmount: 200 };

it('preserves taxes, discounts and the printed total when only a name or category changes', () => {
  expect(editedReceiptAmounts(original, 1598, 1598)).toEqual(original);
});

it('applies only the item price difference and keeps the recorded taxes', () => {
  expect(editedReceiptAmounts(original, 1598, 1948)).toEqual({
    ...original,
    subtotal: 1948,
    totalAmount: 2187,
  });
});
