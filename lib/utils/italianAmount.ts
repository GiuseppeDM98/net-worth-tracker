/**
 * An amount of euro as an Italian hand writes it (owner, 2026-12-04, at a tour: «12.345,67» typed in
 * a `type="number"` field was read as 12,35 € — the browser takes the dot for the decimal mark).
 *
 * The guided paths' money fields are text, read here: «12.345,67», «12345,67» and «12345.67» are all
 * 12.345,67 €. An amount has at most two decimals, which is what tells a thousands dot from a
 * decimal one: «12.345» is twelve thousand, «12.34» twelve euro.
 */

/** The number a typed amount means; null for an empty field or one that is no amount. */
export function parseItalianAmount(text: string): number | null {
  const raw = text.replace(/[\s€]/g, '');
  if (raw === '' || !/^\d[\d.,]*$/.test(raw)) return null;
  const lastComma = raw.lastIndexOf(',');
  const lastDot = raw.lastIndexOf('.');
  let normalized: string;
  if (lastComma >= 0 && lastDot >= 0) {
    // Both marks: the last one is the decimal mark, the other groups the thousands.
    const decimal = lastComma > lastDot ? ',' : '.';
    const [whole, fraction, ...rest] = raw.split(decimal);
    if (rest.length > 0 || !/^\d{1,3}([.,]\d{3})+$/.test(whole)) return null;
    normalized = `${whole.replace(/[.,]/g, '')}.${fraction}`;
  } else if (lastComma >= 0) {
    if (raw.indexOf(',') !== lastComma) return null;
    normalized = raw.replace(',', '.');
  } else if (lastDot >= 0) {
    // Dots alone: groups of three are thousands («12.345», «1.250.000»), anything else a decimal mark.
    if (/^\d{1,3}(\.\d{3})+$/.test(raw)) normalized = raw.replace(/\./g, '');
    else if (raw.indexOf('.') !== lastDot) return null;
    else normalized = raw;
  } else {
    normalized = raw;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/** A stored amount as the field shows it before it is typed in: the comma for the decimals, no grouping. */
export function amountFieldText(value: number | null): string {
  return value === null || !Number.isFinite(value) ? '' : String(value).replace('.', ',');
}

/** Whether the reading of a typed amount deserves a line under the field: a mark was typed, or it reaches the thousands. */
export function amountNeedsEcho(text: string, value: number | null): boolean {
  return value !== null && (/[.,]/.test(text) || value >= 1000);
}
