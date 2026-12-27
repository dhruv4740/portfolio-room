import Papa from 'papaparse';

export interface Transaction {
  id: string;
  date: string;
  vendor: string;
  amount: number;
  riskLevel: 'low' | 'medium' | 'high';
  reasons: string[];
}

const UNKNOWN = /unknown|temp|test/i;
const money = (n: number) => '$' + n.toLocaleString('en-US');

export const formatMoney = money;

// One path for the sample file and for uploads. Throws if the columns are wrong.
export function analyseCsv(text: string): Transaction[] {
  const { data, meta } = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });
  const missing = ['Transaction Date', 'Vendor', 'Amount'].filter(c => !meta.fields?.includes(c));
  if (missing.length) throw new Error('Missing column: ' + missing.join(', '));
  const seen = new Map<string, string>();
  const rows = data.map((row, i) => {
    const date = (row['Transaction Date'] || '').trim();
    const vendor = (row.Vendor || '').trim();
    const amount = parseFloat((row.Amount || '').replace(/[^0-9.-]/g, ''));
    if (!date || !vendor || !Number.isFinite(amount)) throw new Error('Row ' + (i + 2) + ' needs a date, vendor and amount');
    const reasons: string[] = [];
    let riskLevel: Transaction['riskLevel'] = 'low';
    if (UNKNOWN.test(vendor)) { riskLevel = 'high'; reasons.push('The vendor name looks unverified (unknown, temporary or test).'); }
    if (amount > 10000) { riskLevel = 'high'; reasons.push('The amount is over ' + money(10000) + '.'); }
    else if (amount > 5000) { if (riskLevel === 'low') riskLevel = 'medium'; reasons.push('The amount is over ' + money(5000) + '.'); }
    const key = vendor.toLowerCase() + '|' + amount;
    const first = seen.get(key);
    if (first) { if (riskLevel === 'low') riskLevel = 'medium'; reasons.push('Same vendor and amount as the payment dated ' + first + '.'); }
    else seen.set(key, date);
    return { id: 'tx-' + i, date, vendor, amount, riskLevel, reasons };
  });
  if (!rows.length) throw new Error('The file has no rows');
  return rows;
}

const day = (ago: number) => {
  const d = new Date();
  d.setDate(d.getDate() - ago);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};

export const SAMPLE_NAME = 'sample-sales.csv';

// Dates are relative to today so the sample never goes stale.
export function sampleCsv(): string {
  const rows: [number, string, number][] = [
    [62, 'CloudSecure Inc', 2500], [48, 'OfficeSupply Co', 380], [37, 'Metro Logistics', 1820],
    [26, 'CloudSecure Inc', 2500], [21, 'Bright Print Works', 640], [17, 'Metro Logistics', 6400],
    [12, 'OfficeSupply Co', 450], [9, 'Unknown Vendor', 15000], [6, 'Northwind Foods', 1290],
    [5, 'Northwind Foods', 1290], [4, 'Temp Services 88', 4200], [3, 'Bright Print Works', 710],
    [2, 'Apex Hardware', 12750], [1, 'OfficeSupply Co', 295],
  ];
  return ['Transaction Date,Vendor,Amount', ...rows.map(([ago, v, a]) => day(ago) + ',' + v + ',' + a)].join('\n');
}
