import { describe, expect, it } from 'vitest';
import { dayOptions, genericSlots, messageDay, slotsFor, DAY_CHOICES } from './slots';
import { hoursFor } from './hours';

/** A moment given as India wall-clock time (IST = UTC+5:30). */
const ist = (y: number, mo: number, d: number, h: number, mi = 0) =>
  new Date(Date.UTC(y, mo - 1, d, h, mi) - 330 * 60_000);

const thu = hoursFor(4);
const wed = hoursFor(3);
const enabled = (slots: { id: string; disabled: boolean }[]) => slots.filter((s) => !s.disabled).map((s) => s.id);

describe('slotsFor', () => {
  it('splits a normal day into morning, afternoon and evening up to 8 PM', () => {
    expect(slotsFor(thu).map((s) => [s.id, s.range, s.disabled])).toEqual([
      ['morning', '9 AM – 12 PM', false],
      ['afternoon', '12 PM – 3 PM', false],
      ['evening', '3 PM – 8 PM', false],
    ]);
  });

  it('ends Wednesday evening at 6 PM', () => {
    const evening = slotsFor(wed).find((s) => s.id === 'evening')!;
    expect(evening).toMatchObject({ from: 15, to: 18, range: '3 PM – 6 PM', disabled: false });
  });

  it('keeps every slot open before opening time', () => {
    expect(enabled(slotsFor(thu, ist(2026, 12, 3, 7, 0)))).toEqual(['morning', 'afternoon', 'evening']);
  });

  it('keeps a slot while one wash still fits, then disables it', () => {
    expect(enabled(slotsFor(thu, ist(2026, 12, 3, 11, 30)))).toEqual(['morning', 'afternoon', 'evening']);
    expect(enabled(slotsFor(thu, ist(2026, 12, 3, 11, 31)))).toEqual(['afternoon', 'evening']);
  });

  it('disables slots that are already past today', () => {
    expect(enabled(slotsFor(thu, ist(2026, 12, 3, 16, 0)))).toEqual(['evening']);
  });

  it('closes Wednesday evening half an hour before 6 PM', () => {
    expect(enabled(slotsFor(wed, ist(2026, 12, 2, 17, 30)))).toEqual(['evening']);
    expect(enabled(slotsFor(wed, ist(2026, 12, 2, 17, 45)))).toEqual([]);
  });

  it('ignores `now` when it is a different weekday (future days are never in the past)', () => {
    expect(enabled(slotsFor(hoursFor(5), ist(2026, 12, 3, 21, 0)))).toEqual(['morning', 'afternoon', 'evening']);
  });
});

describe('dayOptions', () => {
  it('labels today, tomorrow and the day after with IST weekday and date', () => {
    const days = dayOptions(ist(2026, 12, 3, 10, 0));
    expect(days.map((d) => [d.id, d.label, d.weekday, d.short, d.available])).toEqual([
      ['today', 'Today', 'Thursday', 'Thu 3 Dec', true],
      ['tomorrow', 'Tomorrow', 'Friday', 'Fri 4 Dec', true],
      ['dayafter', 'Day after', 'Saturday', 'Sat 5 Dec', true],
    ]);
  });

  it('uses the IST date even when UTC is still on the day before', () => {
    // Wed 2 Dec 2026, 20:00 UTC = Thu 3 Dec, 01:30 IST
    const days = dayOptions(new Date(Date.UTC(2026, 11, 2, 20, 0)));
    expect(days[0]).toMatchObject({ weekday: 'Thursday', short: 'Thu 3 Dec', available: true });
  });

  it('marks today unavailable once it is over, and keeps tomorrow open', () => {
    const late = dayOptions(ist(2026, 12, 3, 19, 45));
    expect(late[0].available).toBe(false);
    expect(late[1].available).toBe(true);
    const afterClose = dayOptions(ist(2026, 12, 3, 22, 0));
    expect(afterClose[0].available).toBe(false);
  });

  it('closes a Wednesday earlier than other days', () => {
    expect(dayOptions(ist(2026, 12, 2, 18, 30))[0]).toMatchObject({ weekday: 'Wednesday', available: false });
    expect(dayOptions(ist(2026, 12, 3, 18, 30))[0]).toMatchObject({ weekday: 'Thursday', available: true });
  });

  it('carries Wednesday hours into a future day', () => {
    const days = dayOptions(ist(2026, 12, 1, 12, 0)); // Tuesday
    expect(days[1]).toMatchObject({ weekday: 'Wednesday', short: 'Wed 2 Dec' });
    expect(days[1].hours.closes).toBe(18);
  });

  it('rolls over the end of the month and year', () => {
    const days = dayOptions(ist(2026, 12, 31, 12, 0));
    expect(days.map((d) => d.short)).toEqual(['Thu 31 Dec', 'Fri 1 Jan', 'Sat 2 Jan']);
  });
});

describe('server-safe choices', () => {
  it('has no dates or disabled slots before the time is known', () => {
    expect(DAY_CHOICES.map((d) => d.label)).toEqual(['Today', 'Tomorrow', 'Day after']);
    expect(genericSlots().map((s) => [s.range, s.disabled])).toEqual([
      ['9 AM – 12 PM', false],
      ['12 PM – 3 PM', false],
      ['From 3 PM', false],
    ]);
  });
});

describe('messageDay', () => {
  it('says the real date once it is known', () => {
    const [today, tomorrow, after] = dayOptions(ist(2026, 12, 3, 10, 0));
    expect(messageDay(DAY_CHOICES[0], today)).toBe('Thu 3 Dec (today)');
    expect(messageDay(DAY_CHOICES[1], tomorrow)).toBe('Fri 4 Dec (tomorrow)');
    expect(messageDay(DAY_CHOICES[2], after)).toBe('Sat 5 Dec');
  });
  it('falls back to plain words before mount', () => {
    expect(DAY_CHOICES.map((c) => messageDay(c))).toEqual(['Today', 'Tomorrow', 'Day after tomorrow']);
  });
});
