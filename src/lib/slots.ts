/**
 * Day and time-slot choices for the WhatsApp booking builder.
 * Pure functions, always in India time (IST), whatever the visitor's clock says.
 * The builder renders DAY_CHOICES / SLOT_CHOICES on the server (no dates), then
 * calls dayOptions(now) and slotsFor(...) after mount to add real dates and
 * disable what has already passed.
 */
import { business, hours, type DayHours } from '../data/business';
import { fmtHour, hoursFor, istParts, IST_OFFSET_MIN } from './hours';

const IST_OFFSET_MS = IST_OFFSET_MIN * 60_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A slot stays bookable while at least one wash (business.washMinutes) fits before it ends. */
const LEAD_HOURS = business.washMinutes / 60;

export type DayId = 'today' | 'tomorrow' | 'dayafter';
export type SlotId = 'morning' | 'afternoon' | 'evening';

/** Server-safe day choices (no dates): what the builder renders before it knows the time. */
export const DAY_CHOICES: { id: DayId; label: string; offset: 0 | 1 | 2 }[] = [
  { id: 'today', label: 'Today', offset: 0 },
  { id: 'tomorrow', label: 'Tomorrow', offset: 1 },
  { id: 'dayafter', label: 'Day after', offset: 2 },
];

/** Slot edges in 24h IST. Evening runs to closing time, which depends on the day. */
export const SLOT_CHOICES: { id: SlotId; label: string; from: number; to: number | 'close' }[] = [
  { id: 'morning', label: 'Morning', from: 9, to: 12 },
  { id: 'afternoon', label: 'Afternoon', from: 12, to: 15 },
  { id: 'evening', label: 'Evening', from: 15, to: 'close' },
];

export type DayOption = {
  id: DayId;
  /** "Today" / "Tomorrow" / "Day after" */
  label: string;
  offset: 0 | 1 | 2;
  /** "Thursday" */
  weekday: string;
  /** "Thu 3 Dec" */
  short: string;
  /** Opening hours for that weekday (from business.ts). */
  hours: DayHours;
  /** false when no slot is left (only ever today, late in the day). */
  available: boolean;
};

export type Slot = {
  id: SlotId;
  label: string;
  from: number;
  to: number;
  /** "9 AM – 12 PM" */
  range: string;
  disabled: boolean;
};

/** "9 AM – 12 PM" */
export function fmtRange(from: number, to: number): string {
  return `${fmtHour(from)} – ${fmtHour(to)}`;
}

/** The IST calendar date `offset` days after `now`, as UTC fields of a shifted Date. */
function istDate(now: Date, offset: number): Date {
  return new Date(now.getTime() + IST_OFFSET_MS + offset * 86_400_000);
}

/**
 * Morning, afternoon and evening for one day. Pass `now` when `day` is today:
 * slots with less than one wash of time left are then disabled.
 * (`now` is ignored if it falls on a different weekday.)
 */
export function slotsFor(day: DayHours, now?: Date): Slot[] {
  const isToday = now !== undefined && istParts(now).day === day.day;
  const hour = isToday ? istParts(now).hour : -1;
  return SLOT_CHOICES.map((s) => {
    const from = Math.max(s.from, day.opens);
    const to = s.to === 'close' ? day.closes : Math.min(s.to, day.closes);
    return {
      id: s.id,
      label: s.label,
      from,
      to,
      range: fmtRange(from, to),
      disabled: to <= from || (isToday && hour > to - LEAD_HOURS),
    };
  });
}

/** Today, tomorrow and the day after, with real IST weekdays and dates. */
export function dayOptions(now: Date): DayOption[] {
  return DAY_CHOICES.map((c) => {
    const d = istDate(now, c.offset);
    const h = hoursFor(d.getUTCDay());
    const slots = slotsFor(h, c.offset === 0 ? now : undefined);
    return {
      id: c.id,
      label: c.label,
      offset: c.offset,
      weekday: h.name,
      short: `${h.name.slice(0, 3)} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`,
      hours: h,
      available: slots.some((s) => !s.disabled),
    };
  });
}

/** How the day reads in the WhatsApp message: "Thu 3 Dec (today)", or just "Today" before the date is known. */
export function messageDay(choice: { label: string }, option?: DayOption): string {
  if (!option) return choice.label === 'Day after' ? 'Day after tomorrow' : choice.label;
  const rel = option.offset === 0 ? 'today' : option.offset === 1 ? 'tomorrow' : '';
  return rel ? `${option.short} (${rel})` : option.short;
}

/**
 * Slots before the weekday is known (server render, first client render):
 * nothing disabled, and the evening reads "From 3 PM" because closing time depends on the day.
 */
export function genericSlots(): Slot[] {
  return SLOT_CHOICES.map((s) => ({
    id: s.id,
    label: s.label,
    from: s.from,
    to: s.to === 'close' ? Math.max(...hours.map((h) => h.closes)) : s.to,
    range: s.to === 'close' ? `From ${fmtHour(s.from)}` : fmtRange(s.from, s.to),
    disabled: false,
  }));
}
