import { START_DATE } from './constants';

const START_MS = Date.parse(START_DATE + 'T00:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

/** 日番号 → Date（UTC） */
export function dayToDate(day: number): Date {
  return new Date(START_MS + day * DAY_MS);
}

/** 日番号 → "1936-01-01" */
export function dayToIso(day: number): string {
  return dayToDate(day).toISOString().slice(0, 10);
}

/** 日番号 → "1936年1月1日" */
export function dayToJapanese(day: number): string {
  const d = dayToDate(day);
  return `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
}

/** "1938-03-01" → 日番号 */
export function isoToDay(iso: string): number {
  return Math.round((Date.parse(iso + 'T00:00:00Z') - START_MS) / DAY_MS);
}
