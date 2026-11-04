import { parseReceipt } from '../parser';
import { parseCanadianDate } from '../canadianReceipt';
import { parseCapture } from '../parseCapture';
import { formatPrice, getCurrency, getNumberLocale } from '../../../config/currency';

describe('Canadian receipts — synthetic examples, not photographed fixtures', () => {
  it('reads IKEA descriptions above the quantity and price row', () => {
    const receipt = parseReceipt([
      'IKEA Montréal',
      'Art/EAN 12345678',
      'BUMERANG cintre noir 21563',
      '1 * 7,99 7,99 FP',
      'Art/EAN 87654321',
      'BUMERANG cintre natu 21563',
      '1 × 7,99 7,99 FP',
      'Sous-Total 15,98',
      'Taxes:',
      'TPS 5,00 % 0,80',
      'TVQ 9,975 % 1,59',
      'TOTAL 18,37',
      'Nombre d’article 2',
      'EFT VISA 18,37 CAD',
      'DATE/HEURE: 26 OCT. 2026 14:38:03',
    ]);
    expect(receipt.storeName).toBe('IKEA');
    expect(receipt.items.map((item) => [item.name, item.quantity, item.totalPrice])).toEqual([
      ['BUMERANG cintre noir', 1, 7.99],
      ['BUMERANG cintre natu', 1, 7.99],
    ]);
    expect(receipt.tax).toBe(2.39);
    expect(receipt.total).toBe(18.37);
    expect(receipt.date?.getMonth()).toBe(9);
    expect(receipt.date?.getDate()).toBe(26);
  });

  it('associates a separated price with its product and keeps ordinary inline products', () => {
    const receipt = parseReceipt([
      'IKEA',
      'CAD',
      'Art/EAN 12345678',
      'TABLE LACK',
      '19,99 FP',
      'SAC 1,00',
      'TOTAL 20,99',
    ]);
    expect(receipt.items.map((item) => [item.name, item.totalPrice])).toEqual([
      ['TABLE LACK', 19.99],
      ['SAC', 1],
    ]);
  });

  it('reads an unfamiliar Canadian store name from the header', () => {
    expect(
      parseReceipt(['ÉPICERIE DU QUARTIER', 'PAIN 3,00', 'TPS 0,00', 'TOTAL 3,00']).storeName
    ).toBe('ÉPICERIE DU QUARTIER');
  });
  it.each(['WALMART', 'COSTCO', 'MAXI', 'SUPER C'])('reads %s, two taxes and a coupon', (store) => {
    const lines = [
      store,
      'MONTRÉAL QC H2X 1Y4',
      '2026-11-03 18:32',
      '123456 LAIT 5.00 A',
      '987654 SAVON 10.00 FP',
      'COUPON 2.00-',
      'SOUS-TOTAL 13.00',
      'TPS 5% 0.40',
      'TVQ 9.975% 0.80',
      'TOTAL 14.20',
      'INTERAC 14.20',
    ];
    const receipt = parseReceipt(lines);
    expect(receipt.currency).toBe('CAD');
    expect(receipt.countryCode).toBe('CA');
    expect(receipt.storeName?.toUpperCase()).toBe(store);
    expect(receipt.items.map((i) => [i.name, i.totalPrice])).toEqual([
      ['LAIT', 5],
      ['SAVON', 8],
    ]);
    expect(receipt.discount).toBe(2);
    expect(receipt.tax).toBe(1.2);
    expect(receipt.taxLines).toEqual([
      { label: 'TPS', amount: 0.4 },
      { label: 'TVQ', amount: 0.8 },
    ]);
    expect(receipt.total).toBe(14.2);
    expect(receipt.date?.getFullYear()).toBe(2026);
    expect(receipt.date?.getMonth()).toBe(10);
    expect(receipt.date?.getDate()).toBe(3);
  });

  it('reads comma decimals, quantities and weights', () => {
    const receipt = parseReceipt([
      'MAXI',
      'TPS',
      '2026-10-31',
      '2 x PAIN 6,00',
      'POMMES 4,50',
      '1,500 kg @ 3,00/kg 4,50',
      'SOUS-TOTAL 10,50',
      'TOTAL 10,50',
    ]);
    expect(receipt.items).toHaveLength(2);
    expect(receipt.items[0]).toMatchObject({
      name: 'PAIN',
      quantity: 2,
      unitPrice: 3,
      totalPrice: 6,
    });
    expect(receipt.items[1]).toMatchObject({
      quantity: 1.5,
      unit: 'kg',
      unitPrice: 3,
      totalPrice: 4.5,
    });
  });

  it.each(['03/11/2026', '2026-02-30', '31/04/26', ''])(
    'requires confirmation for date %s',
    (date) => {
      expect(parseCanadianDate(date)).toBeNull();
      expect(parseReceipt(['SUPER C', 'TVQ', date, 'PAIN 3.00', 'TOTAL 3.00']).date).toBeNull();
    }
  );

  it.each(['31/10/2026', '10/31/2026', '2026/10/31'])('reads unambiguous date %s', (date) => {
    expect(parseCanadianDate(date)?.getDate()).toBe(31);
    expect(parseCanadianDate(date)?.getMonth()).toBe(9);
  });

  it('does not replace the printed total by the pre-tax subtotal from a zone', () => {
    const lines = ['COSTCO', 'TPS 0.50', 'TVQ 1.00', 'TOTAL 11.50'];
    const receipt = parseCapture({
      lines,
      blocks: [],
      ocrText: lines.join('\n'),
      dimensions: { width: 0, height: 0 },
      zones: [],
      detectedTotal: 10,
    });
    expect(receipt?.total).toBe(11.5);
  });

  it('formats CAD for French Canada', () => {
    expect(formatPrice(1234.56, getCurrency('CAD'), getNumberLocale('fr'))).toBe('1 234,56 $ CA');
  });

  it('does not confuse a savings summary with the purchase total', () => {
    expect(
      parseReceipt(['WALMART', 'PAIN 3.00', 'TOTAL $ 3.00', 'TOTAL ÉCONOMIES 1.00']).total
    ).toBe(3);
  });

  it('uses the Canadian adaptation for a known store with no taxes printed', () => {
    const lines = ['MAXI', '2026-11-03', 'PAIN 3.00', 'TOTAL 3.00'];
    expect(
      parseCapture({
        lines,
        blocks: [],
        ocrText: lines.join('\n'),
        dimensions: { width: 0, height: 0 },
        zones: [],
        detectedTotal: null,
      })
    ).toMatchObject({
      currency: 'CAD',
      countryCode: 'CA',
      total: 3,
      tax: null,
    });
  });
});
