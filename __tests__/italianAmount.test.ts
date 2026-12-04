/**
 * Tests for lib/utils/italianAmount.ts — an amount of euro read the way an Italian hand writes it
 * (owner, 2026-12-04: «12.345,67» in a number field had become 12,35 €). Invented figures.
 */

import { describe, expect, it } from 'vitest';

import { amountFieldText, amountNeedsEcho, parseItalianAmount } from '@/lib/utils/italianAmount';

describe('parseItalianAmount', () => {
  it('should read the three ways one amount is typed as the same amount', () => {
    expect(parseItalianAmount('12.345,67')).toBe(12345.67);
    expect(parseItalianAmount('12345,67')).toBe(12345.67);
    expect(parseItalianAmount('12345.67')).toBe(12345.67);
  });

  it('should take dots in groups of three for thousands, and any other dot for the decimal mark', () => {
    expect(parseItalianAmount('12.345')).toBe(12345);
    expect(parseItalianAmount('1.250.000')).toBe(1250000);
    expect(parseItalianAmount('12.34')).toBe(12.34);
    expect(parseItalianAmount('3.5')).toBe(3.5);
    expect(parseItalianAmount('1234.5')).toBe(1234.5);
  });

  it('should read a plain number, a comma, spaces and the euro sign', () => {
    expect(parseItalianAmount('200000')).toBe(200000);
    expect(parseItalianAmount('80,25')).toBe(80.25);
    expect(parseItalianAmount(' 1.200,00 € ')).toBe(1200);
    expect(parseItalianAmount('0')).toBe(0);
    // An English hand: the comma groups, the dot is the decimal mark.
    expect(parseItalianAmount('1,234.56')).toBe(1234.56);
  });

  it('should refuse what is no amount, and read an empty field as not typed', () => {
    expect(parseItalianAmount('')).toBeNull();
    expect(parseItalianAmount('   ')).toBeNull();
    expect(parseItalianAmount('abc')).toBeNull();
    expect(parseItalianAmount('-5')).toBeNull();
    expect(parseItalianAmount('1,2,3')).toBeNull();
    expect(parseItalianAmount('1.2.3')).toBeNull();
    expect(parseItalianAmount('1,5,00.2')).toBeNull();
  });
});

describe('amountFieldText', () => {
  it('should show a stored amount with the comma and no grouping, and nothing for none', () => {
    expect(amountFieldText(12345.67)).toBe('12345,67');
    expect(amountFieldText(200000)).toBe('200000');
    expect(amountFieldText(null)).toBe('');
    // What it shows reads back as the same amount.
    expect(parseItalianAmount(amountFieldText(12345.67))).toBe(12345.67);
  });
});

describe('amountNeedsEcho', () => {
  it('should echo an amount typed with a mark or reaching the thousands, and no other', () => {
    expect(amountNeedsEcho('12.345', 12345)).toBe(true);
    expect(amountNeedsEcho('80,25', 80.25)).toBe(true);
    expect(amountNeedsEcho('2000', 2000)).toBe(true);
    expect(amountNeedsEcho('30', 30)).toBe(false);
    expect(amountNeedsEcho('abc', null)).toBe(false);
  });
});
