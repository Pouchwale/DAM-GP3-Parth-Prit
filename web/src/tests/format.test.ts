import {
  checkGstin,
  checkVehicleNo,
  displayFieldValue,
  formatBytes,
  formatCount,
  formatDate,
  formatMoney,
  parseDisplayDate,
  toApiValue,
  toInputValue,
} from '@dam/shared';
import { describe, expect, it } from 'vitest';

describe('formatMoney', () => {
  it('groups the Indian way and hides zero paise', () => {
    expect(formatMoney('124600.00')).toBe('1,24,600');
    expect(formatMoney('3649.50')).toBe('3,649.50');
    expect(formatMoney('12345678.9')).toBe('1,23,45,678.90');
    expect(formatMoney('999')).toBe('999');
    expect(formatMoney('-1500.00')).toBe('-1,500');
  });
  it('shows a dash for missing values and leaves junk alone', () => {
    expect(formatMoney(null)).toBe('—');
    expect(formatMoney('')).toBe('—');
    expect(formatMoney('abc')).toBe('abc');
  });
});

describe('dates', () => {
  it('shows ISO dates as dd/mm/yyyy', () => {
    expect(formatDate('2026-12-04')).toBe('04/12/2026');
    expect(formatDate(null)).toBe('—');
  });
  it('parses dd/mm/yyyy and rejects impossible dates', () => {
    expect(parseDisplayDate('04/12/2026')).toBe('2026-12-04');
    expect(parseDisplayDate('4-1-26')).toBe('2026-01-04');
    expect(parseDisplayDate('2026-12-04')).toBe('2026-12-04');
    expect(parseDisplayDate('31/02/2026')).toBeNull();
    expect(parseDisplayDate('12/2026')).toBeNull();
  });
});

describe('GSTIN check digit', () => {
  it('accepts a valid GSTIN, with spaces or lower case', () => {
    expect(checkGstin('24AAFFF8437M1Z2')).toEqual({ ok: true });
    expect(checkGstin('24 aaFFF8437m1z2')).toEqual({ ok: true });
  });
  it('rejects a wrong check digit, wrong length or wrong pattern', () => {
    expect(checkGstin('24AAFFF8437M122').ok).toBe(false);
    expect(checkGstin('24AAFFF8437M1Z3').ok).toBe(false);
    expect(checkGstin('24AAFFF8437M1Z').ok).toBe(false);
    expect(checkGstin('AAAAFFF8437M1Z2').ok).toBe(false);
  });
});

describe('vehicle numbers', () => {
  it('accepts state series and BH series', () => {
    expect(checkVehicleNo('GJ 01 AB 1234')).toBe(true);
    expect(checkVehicleNo('gj01ab1234')).toBe(true);
    expect(checkVehicleNo('22BH1234AA')).toBe(true);
    expect(checkVehicleNo('GJ01')).toBe(false);
  });
});

describe('field values between input and API', () => {
  it('normalises what a person types', () => {
    expect(toApiValue('vendor_gstin', ' 24aafff8437m1z2 ')).toEqual({ value: '24AAFFF8437M1Z2' });
    expect(toApiValue('vehicle_no', 'gj-01-ab-1234')).toEqual({ value: 'GJ01AB1234' });
    expect(toApiValue('grand_total', 'Rs 1,24,600.50')).toEqual({ value: '124600.50' });
    expect(toApiValue('invoice_date', '04/12/2026')).toEqual({ value: '2026-12-04' });
    expect(toApiValue('vendor_name', '  Shree Ambica  ')).toEqual({ value: 'Shree Ambica' });
    expect(toApiValue('vendor_name', '   ')).toEqual({ value: null });
  });
  it('refuses money and dates it cannot read', () => {
    expect('error' in toApiValue('grand_total', '12.345')).toBe(true);
    expect('error' in toApiValue('invoice_date', '32/01/2026')).toBe(true);
  });
  it('shows dates and money for people', () => {
    expect(toInputValue('invoice_date', '2026-12-04')).toBe('04/12/2026');
    expect(displayFieldValue('grand_total', '47848.00')).toBe('47,848');
    expect(displayFieldValue('po_no', null)).toBe('—');
  });
});

describe('counts and sizes', () => {
  it('formats counts and bytes', () => {
    expect(formatCount(12480)).toBe('12,480');
    expect(formatCount(1234567)).toBe('12,34,567');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(310 * 1024 ** 3)).toBe('310 GB');
  });
});
