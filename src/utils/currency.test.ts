import { describe, it, expect } from 'vitest';
import { sarToHalalas, halalasToSar, formatCurrency, convertDigits } from './currency';

describe('Currency and Halala Math Utilities', () => {
  it('converts SAR to integer Halalas accurately without float drift', () => {
    expect(sarToHalalas(200)).toBe(20000);
    expect(sarToHalalas('200')).toBe(20000);
    expect(sarToHalalas('200.50')).toBe(20050);
    expect(sarToHalalas('15.15')).toBe(1515);
    expect(sarToHalalas('0.05')).toBe(5);
    expect(sarToHalalas('0.00')).toBe(0);
    expect(sarToHalalas('٢٠٠')).toBe(20000); // Arabic digits input
    expect(sarToHalalas('١٥.٥٠')).toBe(1550);
    expect(sarToHalalas('')).toBe(0);
  });

  it('converts Halalas to SAR decimal strings', () => {
    expect(halalasToSar(20000)).toBe('200.00');
    expect(halalasToSar(1550)).toBe('15.50');
    expect(halalasToSar(5)).toBe('0.05');
    expect(halalasToSar(0)).toBe('0.00');
    expect(halalasToSar(-1550)).toBe('-15.50');
  });

  it('formats currency with Western digits and Arabic symbol', () => {
    expect(formatCurrency(20000)).toBe('200.00 ر.س');
    expect(formatCurrency(150000)).toBe('1,500.00 ر.س');
    expect(formatCurrency(-2000)).toBe('-20.00 ر.س');
  });

  it('formats currency with Arabic-Indic digits when configured', () => {
    const formatted = formatCurrency(20000, { numeralSystem: 'arabic' });
    expect(formatted).toBe('٢٠٠.٠٠ ر.س');
  });

  it('converts digit systems bidirectionally', () => {
    expect(convertDigits('12345', 'arabic')).toBe('١٢٣٤٥');
    expect(convertDigits('١٢٣٤٥', 'western')).toBe('12345');
  });
});
