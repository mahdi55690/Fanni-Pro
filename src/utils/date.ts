// Date and Hijri formatting utilities for Fanni Pro

/**
 * Returns today's date formatted as YYYY-MM-DD in Asia/Riyadh timezone.
 */
export function getTodayDateString(): string {
  // Asia/Riyadh is UTC+3
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Riyadh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

/**
 * Formats a Gregorian date string (YYYY-MM-DD) into Arabic text.
 * Example: "19 نوفمبر 2026"
 */
export function formatArabicDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat('ar-SA', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

/**
 * Formats a date into the Umm al-Qura Hijri calendar.
 * Example: "10 جمادى الآخرة 1448"
 */
export function formatHijriDate(dateStr: string): string {
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return '';
  }
}

/**
 * Formats a time string (HH:MM) from ISO date.
 */
export function formatTime(isoStr: string): string {
  const date = new Date(isoStr);
  return new Intl.DateTimeFormat('ar-SA', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
