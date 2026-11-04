import type { Receipt } from '../db/schema/receipts';

export function editedReceiptAmounts(
  receipt: Pick<Receipt, 'totalAmount' | 'subtotal' | 'taxAmount' | 'discountAmount'>,
  originalItemTotal: number,
  editedItemTotal: number
) {
  const delta = editedItemTotal - originalItemTotal;
  return {
    totalAmount: receipt.totalAmount + delta,
    subtotal: receipt.subtotal === null ? editedItemTotal : receipt.subtotal + delta,
    taxAmount: receipt.taxAmount,
    discountAmount: receipt.discountAmount,
  };
}
