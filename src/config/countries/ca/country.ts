import type { CountryDefinition } from '../types';

export const CANADA: CountryDefinition = {
  code: 'CA',
  id: 'canada',
  name: 'Canada',
  decimalSeparator: '.',
  thousandsSeparator: ' ',
  dateFormat: 'YMD',
  currency: 'CAD',
  currencySymbol: '$',
  taxRates: [],
  keywords: {
    total: ['TOTAL', 'TOTAL À PAYER', 'TOTAL A PAYER'],
    subtotal: ['SOUS-TOTAL', 'SOUS TOTAL', 'SUBTOTAL'],
    tax: ['TPS', 'TVQ', 'GST', 'QST', 'HST', 'TVH', 'PST', 'RST', 'TVP'],
    discount: ['RABAIS', 'COUPON', 'ÉCONOMIE', 'DISCOUNT'],
    quantity: ['QTÉ', 'QTE', 'QTY'],
    cash: ['COMPTANT', 'CASH'],
    card: ['DÉBIT', 'DEBIT', 'VISA', 'MASTERCARD', 'INTERAC'],
    change: ['MONNAIE', 'CHANGE'],
    date: ['DATE'],
    time: ['HEURE', 'TIME'],
  },
  commonStores: ['WALMART', 'COSTCO', 'MAXI', 'SUPER C'],
  skipKeywords: ['CAISSE', 'CAISSIER', 'MEMBRE', 'AUTORISATION', 'TERMINAL', 'WWW'],
  taxIdPatterns: [/\b\d{9}\s*RT\s*\d{4}\b/i, /\b\d{10}\s*TQ\s*\d{4}\b/i],
  signals: [/\b(?:TPS|TVQ|GST|QST|HST|TVH|INTERAC|CAD)\b/i, /\b[A-Z]\d[A-Z]\s?\d[A-Z]\d\b/i],
};
