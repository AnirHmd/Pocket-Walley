import { findOrCreateCategory, getCategories } from '../categories';
import { createReceipt, getReceiptById, updateReceipt } from '../receipts';
import { createItems, findSavedProducts, toNewItems } from '../items';
import { recordUserCorrection, getCategoryForItem } from '../categorization';
import { getAnalyticsSummary, getPeriodComparison } from '../analytics';
import { selectedPeriodRange } from '../../../utils/analyticsPeriod';

jest.mock('@/src/db/client', () => {
  const { DatabaseSync } = jest.requireActual('node:sqlite');
  const { drizzle } = jest.requireActual('drizzle-orm/sqlite-proxy');
  const { readFileSync } = jest.requireActual('fs');
  const { join } = jest.requireActual('path');
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const migration of [
    '0000_chunky_ben_urich.sql',
    '0001_calm_nehzno.sql',
    '0002_faulty_slipstream.sql',
  ]) {
    sqlite.exec(
      readFileSync(
        join(jest.requireActual('process').cwd(), 'src/db/migrations', migration),
        'utf8'
      )
    );
  }
  const db = drizzle(async (sql: string, params: unknown[], method: string) => {
    const statement = sqlite.prepare(sql);
    statement.setReturnArrays(true);
    if (method === 'run') {
      statement.run(...params);
      return { rows: [] };
    }
    return { rows: method === 'get' ? statement.get(...params) : statement.all(...params) };
  });
  return { db, testSqlite: sqlite };
});

const sqlite = jest.requireMock('@/src/db/client').testSqlite;

beforeEach(() =>
  sqlite.exec(
    'DELETE FROM items; DELETE FROM user_learned_items; DELETE FROM receipts; DELETE FROM categories;'
  )
);
afterAll(() => sqlite.close());

describe('product and category memory in SQLite', () => {
  it('stores and removes an optional receipt note in SQLite', async () => {
    const saved = await createReceipt({
      dateTime: new Date(2026, 10, 3),
      currency: 'CAD',
      totalAmount: 1837,
    });
    expect((await getReceiptById(saved.id))?.receipt.notes).toBeNull();
    await updateReceipt(saved.id, { notes: 'Garantie\nÀ conserver pour le retour' });
    expect((await getReceiptById(saved.id))?.receipt.notes).toBe(
      'Garantie\nÀ conserver pour le retour'
    );
    await updateReceipt(saved.id, { notes: null });
    expect((await getReceiptById(saved.id))?.receipt).toMatchObject({
      notes: null,
      totalAmount: 1837,
    });
  });
  it('queries the chosen historical month and day in the chosen currency', async () => {
    const add = (dateTime: Date, totalAmount: number, currency = 'CAD') =>
      createReceipt({ dateTime, totalAmount, currency });
    await add(new Date(2026, 8, 15), 300);
    await add(new Date(2026, 9, 26), 1837);
    await add(new Date(2026, 9, 31, 23, 59, 59), 100);
    await add(new Date(2026, 9, 26), 9900, 'USD');
    await add(new Date(2026, 10, 1), 5000);
    const october = selectedPeriodRange('month', new Date(2026, 9, 1));
    expect(await getAnalyticsSummary('month', 'CAD', october)).toMatchObject({
      total: 19.37,
      average: 9.685,
      receiptCount: 2,
    });
    expect(await getPeriodComparison('month', 'CAD', october)).toEqual({
      current: 19.37,
      previous: 3,
    });
    const day = selectedPeriodRange('day', new Date(2026, 9, 26));
    expect(await getAnalyticsSummary('day', 'CAD', day)).toMatchObject({
      total: 18.37,
      receiptCount: 1,
    });
  });
  it('saves a custom category and reuses it with different case or accents', async () => {
    const original = await findOrCreateCategory('  Surgelés  ');
    const reused = await findOrCreateCategory('SURGELES');
    expect(reused.id).toBe(original.id);
    expect((await getCategories()).map((category) => category.name)).toEqual(['Surgelés']);
    await expect(findOrCreateCategory(' ')).rejects.toThrow();
  });

  it('finds Frites by frite, with its category and latest unit price in CAD', async () => {
    const category = await findOrCreateCategory('Accompagnements');
    const add = async (currency: string, day: number, unitPrice: number) => {
      const receipt = await createReceipt({
        dateTime: new Date(2026, 10, day),
        currency,
        totalAmount: unitPrice * 200,
      });
      await createItems(
        toNewItems(receipt.id, [
          {
            name: 'Frites',
            quantity: 2,
            unit: 'each',
            unitPrice,
            totalPrice: unitPrice * 2,
            categoryId: category.id,
            confidence: 100,
          },
        ])
      );
    };
    await add('CAD', 1, 4.5);
    await add('CAD', 3, 5);
    await add('USD', 4, 99);
    const saved = await findSavedProducts('frite', 'CAD');
    expect(saved).toEqual([
      {
        name: 'Frites',
        unitPrice: 5,
        unit: 'each',
        categoryId: category.id,
        categoryName: 'Accompagnements',
      },
    ]);
    expect(await findSavedProducts('inexistant', 'CAD')).toEqual([]);
  });

  it('remembers a corrected category when the same product is bought at another store', async () => {
    const category = await findOrCreateCategory('Frites');
    await recordUserCorrection('FRITES', category.id);
    expect(await getCategoryForItem('frites', 42)).toMatchObject({
      categoryId: category.id,
      source: 'learned',
    });
  });
});
