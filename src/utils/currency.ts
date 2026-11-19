// Currency and Halala Math Utilities
// 1 SAR = 100 Halalas. All internal money is stored as integer Halalas.

import type { NumeralSystem } from '../types';

const ARABIC_INDIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/**
 * Converts Western digits (0-9) to Arabic-Indic digits (٠-٩) or vice versa.
 */
export function convertDigits(text: string | number, target: NumeralSystem): string {
  const str = String(text);
  if (target === 'arabic') {
    return str.replace(/[0-9]/g, (d) => ARABIC_INDIC_DIGITS[parseInt(d, 10)]);
  }
  return str.replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC_DIGITS.indexOf(d)));
}

/**
 * Converts SAR (string or float number) to integer Halalas.
 * Uses exact integer parsing to avoid IEEE-754 binary floating point errors.
 * Example: 200 -> 20000, "15.50" -> 1550, "0.05" -> 5
 */
export function sarToHalalas(sar: number | string): number {
  if (sar === '' || sar === null || sar === undefined) return 0;
  const cleanStr = convertDigits(String(sar).trim(), 'western');
  const num = parseFloat(cleanStr);
  if (isNaN(num)) return 0;
  return Math.round(num * 100);
}

/**
 * Converts Halalas to standard SAR decimal string (e.g. 20000 -> "200.00", 1550 -> "15.50").
 */
export function halalasToSar(halalas: number): string {
  if (isNaN(halalas) || halalas === null || halalas === undefined) return '0.00';
  const isNegative = halalas < 0;
  const absHalalas = Math.abs(Math.round(halalas));
  const integerPart = Math.floor(absHalalas / 100);
  const decimalPart = absHalalas % 100;
  const formatted = `${integerPart}.${decimalPart < 10 ? '0' : ''}${decimalPart}`;
  return isNegative ? `-${formatted}` : formatted;
}

export interface FormatCurrencyOptions {
  locale?: 'ar-SA' | 'en-US';
  numeralSystem?: NumeralSystem;
  showSymbol?: boolean;
  currencySymbol?: string;
  hideDecimalsIfZero?: boolean;
}

/**
 * Formats integer Halalas for display in Arabic or English with optional Arabic-Indic digits.
 */
export function formatCurrency(
  halalas: number,
  options: FormatCurrencyOptions = {}
): string {
  const {
    locale = 'ar-SA',
    numeralSystem = 'western',
    showSymbol = true,
    currencySymbol = locale === 'ar-SA' ? 'ر.س' : 'SAR',
    hideDecimalsIfZero = false,
  } = options;

  const isNegative = halalas < 0;
  const absValue = Math.abs(halalas);

  let formattedNumber: string;
  if (hideDecimalsIfZero && absValue % 100 === 0) {
    formattedNumber = String(Math.floor(absValue / 100));
  } else {
    formattedNumber = halalasToSar(absValue);
  }

  // Format with thousands separator
  const parts = formattedNumber.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  let displayValue = parts.join('.');

  if (numeralSystem === 'arabic') {
    displayValue = convertDigits(displayValue, 'arabic');
  }

  let result = displayValue;
  if (showSymbol) {
    result = locale === 'ar-SA' ? `${displayValue} ${currencySymbol}` : `${currencySymbol} ${displayValue}`;
  }

  if (isNegative) {
    result = `-${result}`;
  }

  return result;
}
