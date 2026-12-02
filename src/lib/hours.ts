/** Opening-hours logic, always in India time (IST, UTC+5:30) whatever the visitor's clock. */
import { hours, type DayHours } from '../data/business';

export const IST_OFFSET_MIN = 330;

export function istParts(date: Date = new Date()): { day: number; hour: number } {
  const t = new Date(date.getTime() + IST_OFFSET_MIN * 60_000);
  return { day: t.getUTCDay(), hour: t.getUTCHours() + t.getUTCMinutes() / 60 };
}

export function hoursFor(day: number): DayHours {
  const h = hours.find((d) => d.day === day);
  if (!h) throw new Error(`No hours for day ${day}`);
  return h;
}

/** 9 -> "9 AM", 18 -> "6 PM", 12 -> "12 PM" */
export function fmtHour(h: number): string {
  const hr = Math.floor(h);
  const suffix = hr >= 12 ? 'PM' : 'AM';
  const twelve = hr % 12 === 0 ? 12 : hr % 12;
  return `${twelve} ${suffix}`;
}

export type OpenStatus = { open: boolean; label: string; day: number };

export function openStatus(date: Date = new Date()): OpenStatus {
  const { day, hour } = istParts(date);
  const today = hoursFor(day);
  if (hour >= today.opens && hour < today.closes) {
    return { open: true, label: `Open now, closes ${fmtHour(today.closes)}`, day };
  }
  if (hour < today.opens) {
    return { open: false, label: `Closed, opens ${fmtHour(today.opens)}`, day };
  }
  const tomorrow = hoursFor((day + 1) % 7);
  return { open: false, label: `Closed, opens ${fmtHour(tomorrow.opens)} tomorrow`, day };
}
