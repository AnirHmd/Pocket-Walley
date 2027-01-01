import { parseReceipt } from '../parser';
import { canadianSubtotalDifferenceCents, parseCanadianDate } from '../canadianReceipt';
import { parseCapture } from '../parseCapture';
import { formatPrice, getCurrency, getNumberLocale } from '../../../config/currency';

describe('Canadian receipts — synthetic examples, not photographed fixtures', () => {
  const costcoPrescan = [
    'COSTCO',
    'Montréal QC',
    '***DEBUT PR-LECTURE ARTICLESX***',
    '669 OEUF 5 DOZ 18,29',
    '2268254 GNOCCHI 12,99',
    '0000399279 /2268256 3,00-',
    '187435 LEGUMES GRIL 19,99',
    'S 1756488 GRANOL0VE 11.49',
    '1737037 GAUFRES 8,99',
    '2089886 STRDL POMMES 7,99',
    'ut 1954194 FLEURS ALPES 12,99',
    '1377112 NAT PLUS 2% 6,39',
    '1377112 NAT PLUS 2% 6,39',
    '1377112 NAT PLUS 2% 6,39',
    '131166 KS BISCUITS 23,99',
    '2766951 PARMESAN 710 17,79',
    '0000394416 / 2766951 3,80-',
    '***FIN PRé-LECTURE ARTICLES***',
    'NOMBRE TOTAL ARTICLES PRé-LECTURE-12',
    'SOUS-TOTAL 146,88',
    'TAXE 0,00',
    '**** TOTAL K6, 83',
  ];

  it('applies linked prescan coupons and confirms a damaged total against the net items', () => {
    const receipt = parseReceipt(costcoPrescan);
    expect(receipt).toMatchObject({
      subtotal: 146.88,
      tax: 0,
      total: 146.88,
      discount: 6.8,
      date: null,
    });
    expect(receipt.items).toHaveLength(12);
    expect(receipt.items.find(({ name }) => name === 'GNOCCHI')?.totalPrice).toBe(9.99);
    expect(receipt.items.find(({ name }) => name === 'PARMESAN 710')?.totalPrice).toBe(13.99);
    expect(canadianSubtotalDifferenceCents(receipt)).toBe(0);
  });

  it('does not apply a near-match coupon or fill a damaged total when the amounts disagree', () => {
    const lines = costcoPrescan.map((line) => line.replace('146,88', '146,89'));
    const receipt = parseReceipt(lines);
    expect(receipt.items.find(({ name }) => name === 'GNOCCHI')?.totalPrice).toBe(12.99);
    expect(receipt).toMatchObject({ total: null, discount: 3.8 });
  });

  it('keeps a clearly read total even when the items agree with the subtotal', () => {
    const lines = costcoPrescan.map((line) => line.replace('K6, 83', '145,88'));
    expect(parseReceipt(lines).total).toBe(145.88);
  });

  it.each([
    'SOUS-TOTAL',
    'Sous total',
    'SÜUS-TOTAL',
    'SOUS-T0TAL',
    'Sous–total',
    'Total partiel',
    'Montant avant taxes',
    'Total HT',
    'Sub Total',
    'Total before tax',
  ])('keeps %s separate from the products and flags a one-cent shortage', (label) => {
    const receipt = parseReceipt(['MAXI', 'PAIN 10.00', label + ' $10.01', 'TOTAL $10.01']);
    expect(receipt).toMatchObject({ subtotal: 10.01, total: 10.01 });
    expect(receipt.items).toHaveLength(1);
    expect(canadianSubtotalDifferenceCents(receipt)).toBe(-1);
  });

  it('reads the three products of the Épilys OCR sample and checks the printed subtotal', () => {
    const lines = [
      'SUPER MARCHÉ EPILYS PIE-IX',
      'MONTRÉAL, QC H1Z 4H7',
      '11-n0v-2026 13:46:49',
      'boeuf hache mi-Mma igre',
      '0.670 kg @ $14.99 / kg $10.04',
      'boeuf hache mi-Baigre',
      '0.714 hg @ $14.99 / kg $10.70',
      'VIANDE FRAICHE $10.37',
      'SÜUS-TOTAL $31.11',
      'TOTAL $31.11',
      'VISA $31.11',
      'REMlSE $0.00',
      "Nombre d' articles: 3",
    ];
    const result = parseCapture({
      lines,
      ocrText: lines.join('\n'),
      blocks: [],
      dimensions: { width: 0, height: 0 },
      zones: [],
      detectedTotal: 31.11,
      assumeCanadian: true,
    });
    expect(result).toMatchObject({ subtotal: 31.11, total: 31.11, confidence: 80 });
    expect(result?.items).toMatchObject([
      { name: 'boeuf hache mi-Mma igre', quantity: 0.67, unit: 'kg', totalPrice: 10.04 },
      { name: 'boeuf hache mi-Baigre', quantity: 0.714, unit: 'kg', totalPrice: 10.7 },
      { name: 'VIANDE FRAICHE', totalPrice: 10.37 },
    ]);
    expect(result?.date?.getMonth()).toBe(10);
    expect(result?.date?.getDate()).toBe(11);
    expect(result && canadianSubtotalDifferenceCents(result)).toBe(0);
  });

  const maxiUprightReading = [
    'Maxi Jean-Talon',
    '21-EPICERIE',
    '75148865949 TOMATE ETUVE MRJ 2.29',
    '2?-PRINITTS 4TTIRS',
    'c36R4182 LIBERTE MEDITERR MRJ',
    '^5s420528 LBERTE MED MOCHA MRJ 4.49',
    '73ii19212 OASI SMT FRS BAN MRJ 5.00',
    'SOUS-T0TAL 16.27',
    'TOTAL 16.27',
    "NOMSRE D'ARTICLES: 4",
    'INTERAC',
    '26/11/09 17:45:47',
  ];

  it('keeps a coded product whose price was unreadable and flags the exact difference for confirmation', () => {
    const lines = maxiUprightReading;
    const result = parseCapture({
      lines,
      ocrText: lines.join('\n'),
      blocks: [],
      dimensions: { width: 0, height: 0 },
      zones: [],
      detectedTotal: 16.27,
      assumeCanadian: true,
    });
    expect(result).toMatchObject({ total: 16.27, currency: 'CAD', itemReadingIssue: 'prices' });
    expect(result?.items.map(({ totalPrice }) => totalPrice)).toEqual([2.29, 4.49, 4.49, 5]);
    expect(result?.items.filter((item) => item.estimatedPrice)).toEqual([
      expect.objectContaining({ name: 'LIBERTE MEDITERR MRJ', totalPrice: 4.49 }),
    ]);
  });

  it.each([
    maxiUprightReading.filter((line) => !line.startsWith('NOMSRE')),
    maxiUprightReading.map((line) =>
      line.replace('16.27', line.startsWith('TOTAL ') ? '17.27' : '16.27')
    ),
    maxiUprightReading.map((line) => line.replace('MOCHA MRJ 4.49', 'MOCHA MRJ')),
  ])('does not allocate a difference without enough independent evidence', (...lines) => {
    expect(parseReceipt(lines).items.some((item) => item.estimatedPrice)).toBe(false);
  });

  it('keeps Québec taxes calculated on a printed base out of the item list', () => {
    const lines = [
      'BEST BUY',
      'Votre techna préférée aux prix que vous',
      'Montréal',
      'DATE OPÉRAT. :10/07/2026',
      'VENTE',
      'TB VULCAN II PRO SANS PAVE 65,92 $',
      "Rabais d'employé (69.99-4.07)",
      'EcoFr Accessoires 0,55 $',
      '1 Article(s) de vente',
      'TOTAL PARTIEL 66,47 $',
      'VENTE',
      'TAXESTUQ 9,975% de 66,47 S 6,63 $ot',
      'TAXES 5,00 de 66,47 $ 3,32 $',
      'TOTAL 76,42 $',
      'Debit',
      '2026-10-07 16:30:49',
    ];
    const result = parseCapture({
      lines,
      ocrText: lines.join('\n'),
      blocks: [],
      dimensions: { width: 0, height: 0 },
      zones: [],
      detectedTotal: 76.42,
      assumeCanadian: true,
    });
    expect(result).toMatchObject({
      storeName: 'Best Buy',
      subtotal: 66.47,
      tax: 9.95,
      total: 76.42,
      currency: 'CAD',
      taxLines: [
        { label: 'TVQ', amount: 6.63 },
        { label: 'TPS', amount: 3.32 },
      ],
    });
    expect(result?.items.map(({ totalPrice }) => totalPrice)).toEqual([65.92, 0.55]);
    expect(result?.date?.getMonth()).toBe(9);
    expect(result?.date?.getDate()).toBe(7);
  });

  it('leaves the merchant and an ambiguous date open when the logo and timestamp are cropped', () => {
    const lines = [
      'Votre techna préférée aux prix que vous',
      'ainerez.',
      '470 rue Saint-Catherine Ouest',
      'Montreal',
      'S-651 R-6 DATE OPÉRAT. :10/07/2026',
      'T-5171',
      'VENTE',
      'CLAVIER 20.00',
      'TOTAL PARTIEL 20.00',
      'TOTAL 20.00',
    ];
    expect(
      parseCapture({
        lines,
        ocrText: lines.join('\n'),
        blocks: [],
        dimensions: { width: 0, height: 0 },
        zones: [],
        detectedTotal: null,
        assumeCanadian: true,
      })
    ).toMatchObject({ storeName: null, date: null, total: 20 });
  });

  it('keeps an inconsistent rate line out of both articles and confirmed taxes', () => {
    const result = parseReceipt([
      'MAXI',
      'PAIN 20.00',
      'TOTAL PARTIEL 20.00',
      'TAXES 5.00% de 20.00 $ 4.00 $',
      'TOTAL 24.00',
    ]);
    expect(result).toMatchObject({ total: 24, tax: null, taxLines: [] });
    expect(result.items).toHaveLength(1);
  });

  it('reads the Maxi summary and debit amount when the grocery heading contains an OCR euro sign', () => {
    const lines = [
      'maxxi',
      'Maxi Jean-Talon',
      '21-€PICERIE 751488t5949 TOMATE ETUVE MRJ 2.29',
      '2-PPmiTS !4[IFRS',
      '5P41" 22 LIBERTE MEDITERR MRJ 4.49',
      'EwsAZ528 LIBERTE MED MOCHA MRJ 5.00',
      '7tti3212 OAI SMT FRS BAN MRJ 16.27',
      'SOUS- T0TAL 16.27',
      "TOTAL Et D'LRTICLES: 4",
      'Type de Trans.: ACHAT I6,27 (CADS',
      '6/11/0) 17:45:4/',
    ];
    const result = parseCapture({
      lines,
      ocrText: lines.join('\n'),
      blocks: [],
      dimensions: { width: 0, height: 0 },
      zones: [],
      detectedTotal: 6.27,
      assumeCanadian: true,
    });
    expect(result).toMatchObject({
      storeName: 'Maxi',
      countryCode: 'CA',
      currency: 'CAD',
      subtotal: 16.27,
      total: 16.27,
      date: null,
      confidence: 65,
    });
    expect(result?.items.map(({ totalPrice, quantity }) => [totalPrice, quantity])).toEqual([
      [2.29, 1],
      [4.49, 1],
      [5, 1],
      [0, 1],
    ]);
    expect(result?.items[0].name).toBe('TOMATE ETUVE MRJ');
  });

  it('keeps an explicitly printed euro amount on a receipt with a Canadian chain name', () => {
    const lines = ['IKEA', 'ARTICLE 9.00', 'TOTAL 9.00 €'];
    expect(
      parseCapture({
        lines,
        ocrText: lines.join('\n'),
        blocks: [],
        dimensions: { width: 0, height: 0 },
        zones: [],
        detectedTotal: null,
        assumeCanadian: true,
      })?.currency
    ).toBe('EUR');
  });

  it('recovers a shifted price column using the printed item count and subtotal', () => {
    const fields: [string, number, number][] = [
      ['QUÉBEC QC', 35, 20],
      ['PAIN DE SEIGLE', 35, 100],
      ['LAIT ENTIER', 35, 125],
      ['3.45', 290, 116],
      ['5.20', 290, 141],
      ['SOUS-TOTAL 8.65', 35, 190],
      ['TOTAL 8.65', 35, 220],
      ["NOMBRE D'ARTICLES: 2", 35, 250],
    ];
    const blocks = fields.map(([text, left, top]) => {
      const boundingBox = { left, top, width: 80, height: 20 };
      return { text, boundingBox, lines: [{ text, boundingBox }] };
    });
    const lines = fields.map(([line]) => line);
    const result = parseCapture({
      lines,
      blocks,
      ocrText: lines.join('\n'),
      dimensions: { width: 400, height: 300 },
      zones: [],
      detectedTotal: 8.65,
      assumeCanadian: true,
    });
    expect(result).toMatchObject({ total: 8.65, itemReadingIssue: 'prices' });
    expect(result?.items.map(({ name, totalPrice }) => [name, totalPrice])).toEqual([
      ['PAIN DE SEIGLE', 3.45],
      ['LAIT ENTIER', 5.2],
    ]);
  });

  it('flags an incomplete list even when its prices add up to the printed total', () => {
    const lines = ['MAXI', 'PAIN 5.00', 'TOTAL 5.00', "NOMBRE D'ARTICLES: 2"];
    expect(
      parseCapture({
        lines,
        ocrText: lines.join('\n'),
        blocks: [],
        dimensions: { width: 0, height: 0 },
        zones: [],
        detectedTotal: null,
      })
    ).toMatchObject({ total: 5, itemReadingIssue: 'count', confidence: 65 });
  });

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

  it('reads grouped amounts and split totals without treating payments as products', () => {
    const receipt = parseReceipt([
      'ÉLECTRO MONTRÉAL',
      'Oct. 26, 2026',
      'TÉLÉVISION $1,234.56',
      'CAISSE 12,00',
      'SOUS TOTAL',
      '1 234,56',
      'TPS 61,73',
      'TVQ 123,15',
      'MONTANT À PAYER :',
      '1 419,44 $ CA',
      'INTERAC 1 419,44',
    ]);
    expect(receipt.items.map(({ name, totalPrice }) => [name, totalPrice])).toEqual([
      ['TÉLÉVISION', 1234.56],
    ]);
    expect(receipt).toMatchObject({ subtotal: 1234.56, tax: 184.88, total: 1419.44 });
    expect(receipt.date?.getDate()).toBe(26);
    expect(receipt.date?.getMonth()).toBe(9);
  });

  it('preserves signed return lines and reads quantity, price columns and provincial tax', () => {
    const receipt = parseReceipt([
      'WALMART',
      '2026-10-31',
      '2 x SAVON 5.00 10.00 F',
      'RETOUR BOUTEILLE 0.10-',
      'COUPON 0.50-',
      'SUBTOTAL 9.90',
      'GST 0.50',
      'PST 0.70',
      'GRAND TOTAL 11.10',
    ]);
    expect(
      receipt.items.map(({ name, quantity, totalPrice }) => [name, quantity, totalPrice])
    ).toEqual([
      ['SAVON', 2, 10],
      ['RETOUR BOUTEILLE', 1, -0.1],
    ]);
    expect(receipt).toMatchObject({ discount: null, tax: 1.2, total: 11.1 });
  });

  it('leaves a missing printed total for review when a zone only found the subtotal', () => {
    const lines = ['COSTCO', 'ARTICLE 10.00', 'SUBTOTAL 10.00', 'GST 0.50'];
    expect(
      parseCapture({
        lines,
        blocks: [],
        ocrText: lines.join('\n'),
        dimensions: { width: 0, height: 0 },
        zones: [],
        detectedTotal: 10,
      })?.total
    ).toBeNull();
  });

  it('uses the tax summary when the receipt does not list separate taxes', () => {
    const lines = ['COSTCO', 'SAVON 10.00', 'SUBTOTAL 10.00', 'TOTAL TAX 1.50', 'TOTAL 11.50'];
    expect(parseReceipt(lines)).toMatchObject({ tax: 1.5, taxLines: [], total: 11.5 });
  });

  it.each(['TOTAL INCL. GST', 'TOTAL TAXES INCLUSES', 'MONTANT PAYABLE', 'TOTAL (RM)'])(
    'reads %s as the purchase total',
    (label) => {
      expect(parseReceipt(['MAXI', 'PAIN 10.00', 'GST 0.50', label, '10.50'])).toMatchObject({
        total: 10.5,
        tax: 0.5,
      });
    }
  );

  it('uses the final payable total over an earlier amount that already includes tax', () => {
    const receipt = parseReceipt([
      'MAXI',
      'PAIN 10.00',
      'TOTAL INCL. GST 10.52',
      'TOTAL PAYABLE 10.50',
      'TOTAL QTY: 2 9.99',
      'CASH TENDERED 20.00',
    ]);
    expect(receipt.total).toBe(10.5);
  });

  it('keeps the purchase total when a tax summary has its own total', () => {
    expect(
      parseReceipt(['MAXI', 'SAVON 10.00', 'TOTAL 11.50', 'GST SUMMARY AMOUNT TAX', 'TOTAL 1.50'])
        .total
    ).toBe(11.5);
  });

  it.each([
    ['08:00PM TOTAL DUE $13 . 07', 13.07],
    ['06/02 2:44p TOTALE 39, 18', 39.18],
    ['TOTA 17 . 80', 17.8],
    ['Order Total $29.98', 29.98],
  ])('reads the final total after normalizing the printed field (%s)', (line, total) => {
    expect(parseReceipt(['MAXI', 'ARTICLE 10.00', line]).total).toBe(total);
  });

  it.each([
    ['TOTAL S25,47', 25.47],
    ['TOTA! 25-47', 25.47],
    ['TOTAL 25.4O', 25.4],
    ['TOTAL SAVINGS S25,47', null],
  ])('repairs OCR glyphs in a purchase total field (%s)', (line, total) => {
    expect(parseReceipt(['MAXI', 'ARTICLE 20.00', line]).total).toBe(total);
  });

  it.each([
    ['VISA 52.47', 52.47],
    ['VISA 42.47', 2.41],
  ])(
    'checks a disputed total against printed subtotal, tax and card payment (%s)',
    (line, total) => {
      expect(parseReceipt(['MAXI', 'SUBTOTAL 49.50', 'TAX 2.97', 'TOTAL 2.41', line]).total).toBe(
        total
      );
    }
  );

  it('recovers the three amounts when OCR shifted the summary by one row', () => {
    expect(parseReceipt(['MAXI', '$10.28', 'Subtotal $0.62', 'Tax $10.90', 'Total'])).toMatchObject(
      { subtotal: 10.28, tax: 0.62, total: 10.9 }
    );
    expect(
      parseReceipt(['MAXI', '$10.28', 'Subtotal $0.62', 'Tax $15.90', 'Total']).total
    ).toBeNull();
  });

  it('requires the shifted balance to match both printed components', () => {
    const lines = ['MAXI', 'TOTAL 15.00', 'Balance Due 36.50 1.10'];
    expect(parseReceipt([...lines, '37.60'])).toMatchObject({
      subtotal: 36.5,
      tax: 1.1,
      total: 37.6,
    });
    expect(parseReceipt([...lines, '37.61']).total).toBe(15);
  });

  it('uses the confirmed order total and printed tip to fill a clipped amount', () => {
    const lines = ['MAXI', 'SUBTOTAL 20.00', 'TAX 1.00', 'ORDER TOTAL 21.00. N', '10% TIP 2.10'];
    expect(parseReceipt([...lines, 'TOTAL $.10']).total).toBe(23.1);
    expect(parseReceipt([...lines, 'TOTAL $.11']).total).toBeNull();
  });

  it('repairs a corrupted tax only when the card and remaining total digits agree', () => {
    const lines = ['MAXI', 'SUBTOTAL 49.50', 'TAX 82.97', 'TOTAL 2.47'];
    expect(parseReceipt([...lines, 'MASTERCARD 52.47'])).toMatchObject({ total: 52.47, tax: 2.97 });
    expect(parseReceipt([...lines, 'MASTERCARD 53.47'])).toMatchObject({ total: 2.47, tax: 82.97 });
  });

  it('uses a native payable field corroborated by the reconstructed amounts', () => {
    const lines = ['Restaurant', '617.00', 'Total', '-W1 Grand Total Rs. 617.00'];
    const native = ['Restaurant', '617.00', 'Total', '-W1', 'Grand Total Rs. 617.00'];
    const blocks = lines.map((text, index) => {
      const boundingBox = { left: 10, top: index * 30, width: 400, height: 20 };
      return { text, boundingBox, lines: [{ text, boundingBox }] };
    });
    expect(
      parseCapture({
        lines,
        blocks,
        ocrText: native.join('\n'),
        dimensions: { width: 500, height: 600 },
        zones: [],
        detectedTotal: null,
        assumeCanadian: true,
      })
    ).toMatchObject({ total: 617, currency: 'INR' });
  });

  it('reads separate total, tax and subtotal amounts from a single OCR row', () => {
    const receipt = parseReceipt(['MAXI', 'ARTICLE 36.50', 'Total 37.60 Tax 1.10 Subtotal 36.50']);
    expect(receipt).toMatchObject({ total: 37.6, subtotal: 36.5, tax: 1.1 });
  });

  it('keeps both Quebec tax amounts when OCR puts the summary on one line', () => {
    const receipt = parseReceipt([
      'MAXI',
      'ARTICLE 11,68',
      'Total 13,43 TPS 0,58 TVQ 1,17 Sous-total 11,68',
    ]);
    expect(receipt).toMatchObject({ total: 13.43, subtotal: 11.68, tax: 1.75 });
  });

  it('keeps the printed purchase total ahead of a suggested tip on the same OCR row', () => {
    const receipt = parseReceipt(['MAXI', 'ARTICLE 6.00', '06/10 1:39p TOTAL 6.40 GRAT 18 1.15']);
    expect(receipt.total).toBe(6.4);
  });

  it('uses the purchase total rather than the remaining balance after payment', () => {
    const receipt = parseReceipt([
      'MAXI',
      'ARTICLE 49.50',
      'Sales Tax 2.97',
      'Order Total 52.47',
      'VISA 52.47',
      'Amount Due 0.00',
    ]);
    expect(receipt).toMatchObject({ tax: 2.97, total: 52.47 });
  });

  it('prefers the overall total over an order amount shown before a charge', () => {
    const receipt = parseReceipt([
      'MAXI',
      'ARTICLE 38.93',
      'ORDER TOTAL 38.93',
      'TIP 8.09',
      'TOTAL 47.02',
    ]);
    expect(receipt.total).toBe(47.02);
  });

  it.each([
    ['TO-GO', '13.78', 13.78],
    ['al', '13.78', 13.78],
    ['TO-GO', '13.79', null],
  ])(
    'checks an incomplete total label against the printed subtotal and tax (%s %s)',
    (label, amount, total) => {
      expect(
        parseReceipt(['MAXI', 'Sub/Ttl 12.67', 'Tax 8.75% 1.11', label + ' ' + amount]).total
      ).toBe(total);
    }
  );

  it('uses a second printed total that matches the preceding signed rounding adjustment', () => {
    expect(
      parseReceipt(['MAXI', 'SAVON 28.02', 'TOTAL 28.02', 'ROUNDING 0.02-', 'TOTAL 28.00']).total
    ).toBe(28);
  });

  it.each([
    ['TL 33.80', ['CASH 50.00', 'CHANGE 16.20'], 33.8],
    ['TOTAL SAVING 0.00 TOTAL 33.80', ['CASH 50.00', 'CHANGE 16.20'], 33.8],
    ['TL 33.80', ['CASH 50.00', 'CHANGE 15.00'], null],
    ['TL 33.80', ['CASH 33.80'], null],
    ['TL 33.80', ['VISA 17.00', 'CASH 50.00', 'CHANGE 16.20'], null],
    ['TOTAL QTY 2 33.80', ['CASH 50.00', 'CHANGE 16.20'], null],
  ])(
    'uses cash and change only to confirm a printed total-like amount (%s %j)',
    (line, payment, total) => {
      expect(parseReceipt(['MAXI', 'SAVON 13.60', line, ...payment]).total).toBe(total);
    }
  );

  it.each([
    ['1.00', 1],
    ['1.25', null],
  ])('checks a generic amount against the printed charges and tax (%s)', (amount, total) => {
    expect(
      parseReceipt(['CAD', 'PARKING FEE', '0.94', 'ADD GST', '0.06', '*AMT', amount]).total
    ).toBe(total);
  });

  it.each([
    ['ROUNDING RM 20.00', 20],
    ['ROUNDING RM 35.00', 19.99],
  ])('checks that the printed rounded amount matches the adjustment (%s)', (line, total) => {
    expect(
      parseReceipt(['MAXI', 'PAIN 19.99', 'TOTAL 19.99', 'ROUNDING ADJ .01', line]).total
    ).toBe(total);
  });

  it.each([
    ['TOTAL 10.50', 10.5],
    ['TOTAL 9.00', null],
  ])('resolves conflicting totals only if one matches the articles and tax (%s)', (line, total) => {
    expect(parseReceipt(['MAXI', 'PAIN 10.00', 'GST 0.50', 'TOTAL 8.00', line]).total).toBe(total);
  });

  it.each([
    ['MONTANT T0TAL 11.50', 11.5],
    ['MONTANT T0TAL 11.40', null],
    ['COMPTANT 11.50', null],
  ])('uses a model suggestion only when the receipt corroborates it (%s)', (totalLine, total) => {
    const lines = ['COSTCO', 'PAIN 4.00', 'SAVON 6.00', 'SUBTOTAL 10.00', 'GST 1.50', totalLine];
    const result = parseCapture({
      lines,
      blocks: [],
      ocrText: lines.join('\n'),
      dimensions: { width: 0, height: 0 },
      zones: [],
      detectedTotal: null,
    });
    expect(result).toMatchObject({ total, rawText: lines.join('\n'), confidence: 65 });
  });

  it('uses balanced OCR text when the geometry lost a product', () => {
    const lines = ['MAXI', '2026-11-03', 'PAIN 3.00', 'LAIT 4.00', 'TPS 0.35', 'TOTAL 7.35'];
    const blocks = lines
      .filter((line) => !line.startsWith('LAIT'))
      .map((text, index) => {
        const boundingBox = { left: 10, top: index * 30, width: 400, height: 20 };
        return { text, boundingBox, lines: [{ text, boundingBox }] };
      });
    expect(
      parseCapture({
        lines: blocks.map(({ text }) => text),
        blocks,
        ocrText: lines.join('\n'),
        dimensions: { width: 500, height: 600 },
        zones: [],
        detectedTotal: null,
      })?.items.map(({ name }) => name)
    ).toEqual(['PAIN', 'LAIT']);
  });

  it('does not infer a different amount when the raw OCR has an explicit total', () => {
    const lines = [
      'COSTCO',
      'PAIN 4.00',
      'SAVON 6.00',
      'SUBTOTAL 10.00',
      'GST 1.50',
      'MONTANT T0TAL 11.50',
    ];
    const blocks = lines.map((text, index) => {
      const boundingBox = { left: 10, top: index * 30, width: 400, height: 20 };
      return { text, boundingBox, lines: [{ text, boundingBox }] };
    });
    const textLines = [...lines, 'TOTAL 12.50'];
    const receipt = parseCapture({
      lines: textLines,
      blocks,
      ocrText: textLines.join('\n'),
      dimensions: { width: 500, height: 600 },
      zones: [],
      detectedTotal: null,
    });
    expect(receipt?.total).toBeNull();
  });

  it.each([
    ['TOTAL $3.00', 'CAD', null],
    ['TOTAL USD 3.00', 'USD', 3],
  ])(
    'uses the Canadian default only without evidence of another currency (%s)',
    (total, currency, day) => {
      const lines = ['CORNER MARKET', '03/11/2026', 'BREAD 3.00', total];
      const receipt = parseCapture({
        lines,
        blocks: [],
        ocrText: lines.join('\n'),
        dimensions: { width: 0, height: 0 },
        zones: [],
        detectedTotal: null,
        assumeCanadian: true,
      });
      expect(receipt?.currency).toBe(currency);
      expect(receipt?.date?.getDate() ?? null).toBe(day);
    }
  );
});
