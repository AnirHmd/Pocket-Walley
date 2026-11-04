import { db } from '../client';
import { items, categories, receipts, type NewItem } from '../schema';
import { eq, and, like, desc } from 'drizzle-orm';
import { normalizeItemName } from './categorization';
import type { ParsedItem } from '@/src/services/ocr/parser';

export interface CategorizedItem extends ParsedItem {
  categoryId: number;
}

export interface SavedProduct {
  name: string;
  unitPrice: number;
  unit: ParsedItem['unit'];
  categoryId: number | null;
  categoryName: string | null;
}

export async function findSavedProducts(search: string, currency: string): Promise<SavedProduct[]> {
  const query = normalizeItemName(search).replace(/[%_]/g, '').trim();
  if (query.length < 2) return [];
  const rows = await db
    .select({ item: items, categoryName: categories.name })
    .from(items)
    .innerJoin(receipts, eq(items.receiptId, receipts.id))
    .leftJoin(categories, eq(items.categoryId, categories.id))
    .where(and(eq(receipts.currency, currency), like(items.normalizedName, `%${query}%`)))
    .orderBy(desc(receipts.dateTime), desc(items.id))
    .limit(100);
  const names = new Set<string>();
  const result: SavedProduct[] = [];
  for (const { item, categoryName } of rows) {
    const key = normalizeItemName(item.name);
    if (names.has(key)) continue;
    names.add(key);
    result.push({
      name: item.name,
      unitPrice: (item.unitPrice ?? Math.round(item.price / (item.quantity || 1))) / 100,
      unit: item.unit as ParsedItem['unit'],
      categoryId: item.categoryId,
      categoryName,
    });
    if (result.length === 5) break;
  }
  return result;
}

export function toNewItems(receiptId: number, items: CategorizedItem[]): NewItem[] {
  return items.map((item) => ({
    receiptId,
    name: item.name,
    normalizedName: normalizeItemName(item.name),
    price: Math.round(item.totalPrice * 100),
    quantity: item.quantity,
    unitPrice: Math.round(item.unitPrice * 100),
    unit: item.unit || null,
    categoryId: item.categoryId,
    confidence: item.confidence,
  }));
}

export async function getItemsByReceiptId(receiptId: number) {
  return db
    .select({
      item: items,
      category: categories,
    })
    .from(items)
    .leftJoin(categories, eq(items.categoryId, categories.id))
    .where(eq(items.receiptId, receiptId));
}

export async function createItem(data: NewItem) {
  const result = await db.insert(items).values(data).returning();
  return result[0];
}

export async function createItems(data: NewItem[]) {
  if (data.length === 0) return [];
  const result = await db.insert(items).values(data).returning();
  return result;
}

export async function updateItem(id: number, data: Partial<NewItem>) {
  const result = await db
    .update(items)
    .set({ ...data, isManuallyEdited: true })
    .where(eq(items.id, id))
    .returning();
  return result[0];
}

export async function deleteItem(id: number) {
  await db.delete(items).where(eq(items.id, id));
}
