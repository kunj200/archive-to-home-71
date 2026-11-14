import {
  LosslessNumber,
  isLosslessNumber,
  parse,
  stringify,
} from 'lossless-json';

const DECIMAL = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
export const MAX_JSON_BYTES = 256_000;
export const MAX_DECIMAL_INPUT_CHARS = 1_024;
export const MAX_DECIMAL_DIGITS = 2_048;

export type JsonObject = Record<string, unknown>;

export function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !isLosslessNumber(value);
}

export function parseLossless(text: string): unknown {
  return parse(text, null, (value) => new LosslessNumber(value));
}

export function assertSafeJson(value: unknown): void {
  if (isLosslessNumber(value) || value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) assertSafeJson(item);
    return;
  }
  for (const [key, item] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(key)) throw new Error('Unsafe JSON key');
    assertSafeJson(item);
  }
}

function canonicalize(value: unknown): unknown {
  if (isLosslessNumber(value) || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  const result: JsonObject = Object.create(null);
  for (const key of Object.keys(value).sort()) result[key] = canonicalize((value as JsonObject)[key]);
  return result;
}

export function stringifyLossless(value: unknown, canonical = false): string {
  const output = stringify(canonical ? canonicalize(value) : value);
  if (typeof output !== 'string') throw new Error('Value is not JSON serializable');
  return output;
}

export function cloneLossless<T>(value: T): T {
  return parseLossless(stringifyLossless(value)) as T;
}

interface DecimalParts {
  coefficient: bigint;
  scale: number;
}

function decimalParts(input: string): DecimalParts {
  if (
    input.length > MAX_DECIMAL_INPUT_CHARS ||
    !DECIMAL.test(input)
  ) {
    throw new Error('Invalid or oversized decimal');
  }
  const [mantissaPart, exponentPart] = input.split(/[eE]/);
  const exponent = exponentPart === undefined ? 0 : Number(exponentPart);
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > MAX_DECIMAL_DIGITS) {
    throw new Error('Decimal exponent outside supported bounds');
  }
  let mantissa = mantissaPart!;
  let sign = 1n;
  if (mantissa.startsWith('-')) sign = -1n;
  mantissa = mantissa.replace(/^[+-]/, '');
  const [whole = '', fraction = ''] = mantissa.split('.');
  const coefficientDigits = `${whole}${fraction}`.replace(/^0+(?=\d)/, '');
  if (coefficientDigits.length > MAX_DECIMAL_DIGITS) throw new Error('Too many decimal digits');
  let scale = fraction.length - exponent;
  let coefficient = BigInt(coefficientDigits || '0') * sign;
  if (scale < 0) {
    if (-scale > MAX_DECIMAL_DIGITS) throw new Error('Decimal result outside supported bounds');
    coefficient *= 10n ** BigInt(-scale);
    scale = 0;
  }
  if (coefficientDigits.length + Math.max(0, -scale) > MAX_DECIMAL_DIGITS) {
    throw new Error('Decimal result outside supported bounds');
  }
  return { coefficient, scale };
}

export function exactDecimalAdd(leftInput: string, rightInput: string): string {
  const left = decimalParts(leftInput);
  const right = decimalParts(rightInput);
  const scale = Math.max(left.scale, right.scale);
  if (scale > MAX_DECIMAL_DIGITS) throw new Error('Decimal scale outside supported bounds');
  const coefficient =
    left.coefficient * 10n ** BigInt(scale - left.scale) +
    right.coefficient * 10n ** BigInt(scale - right.scale);
  const negative = coefficient < 0n;
  let digits = (negative ? -coefficient : coefficient).toString();
  if (digits.length > MAX_DECIMAL_DIGITS + 1) throw new Error('Decimal result outside supported bounds');
  if (scale > 0) {
    digits = digits.padStart(scale + 1, '0');
    return `${negative ? '-' : ''}${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
  }
  return `${negative ? '-' : ''}${digits}`;
}

export function numericText(value: unknown): string | null {
  if (isLosslessNumber(value)) return value.value;
  if (typeof value === 'string' && DECIMAL.test(value)) return value;
  return null;
}

export function losslessNumber(value: string): LosslessNumber {
  return new LosslessNumber(value);
}
