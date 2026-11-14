const CANONICAL_TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.(\d{6})Z$/;

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year: number, month: number): number {
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return days[month - 1] ?? 0;
}

export function isCanonicalTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = CANONICAL_TIMESTAMP.exec(value);
  if (!match) return false;
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map(Number);
  return (
    year! >= 1 && year! <= 9999 &&
    month! >= 1 && month! <= 12 &&
    day! >= 1 && day! <= daysInMonth(year!, month!) &&
    hour! >= 0 && hour! <= 23 &&
    minute! >= 0 && minute! <= 59 &&
    second! >= 0 && second! <= 59
  );
}

export function canonicalNow(now = new Date()): string {
  if (Number.isNaN(now.getTime())) throw new Error('Invalid clock value');
  return now.toISOString().replace(/\.(\d{3})Z$/, '.$1000Z');
}

export function requireCanonicalTimestamp(value: unknown): string {
  if (!isCanonicalTimestamp(value)) throw new Error('Invalid canonical timestamp');
  return value;
}
