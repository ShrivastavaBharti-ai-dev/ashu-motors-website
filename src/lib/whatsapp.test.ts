import { describe, expect, it } from 'vitest';
import { bookingMessage, serviceMessage, waLink } from './whatsapp';
import { business } from '../data/business';

const textOf = (link: string) => new URL(link).searchParams.get('text');

describe('waLink', () => {
  it('is the plain chat link without a message', () => {
    expect(waLink()).toBe(business.links.whatsapp);
    expect(waLink('')).toBe(business.links.whatsapp);
  });
  it('points at the business number', () => {
    expect(waLink('Hi')).toBe(`https://wa.me/${business.whatsappNumber}?text=Hi`);
  });
  it('encodes newlines, ampersands, rupee signs and spaces', () => {
    const link = waLink('Car wash & polish\nFrom ₹100');
    expect(link).toBe('https://wa.me/919232923964?text=Car%20wash%20%26%20polish%0AFrom%20%E2%82%B9100');
    expect(link).not.toMatch(/[\n &₹]/);
    expect(textOf(link)).toBe('Car wash & polish\nFrom ₹100');
  });
  it('round-trips a full booking message', () => {
    const msg = bookingMessage({ service: 'Car wash & polish', vehicle: 'SUV', day: 'Thu 3 Dec (today)', slot: '3 PM – 8 PM', pickup: true, area: 'Napier Town #2' });
    expect(textOf(waLink(msg))).toBe(msg);
  });
});

describe('bookingMessage', () => {
  const base = { service: 'Car servicing', vehicle: 'Sedan', day: 'Fri 4 Dec (tomorrow)', slot: '9 AM – 12 PM' };

  it('writes one fact per line', () => {
    expect(bookingMessage({ ...base, pickup: false }).split('\n')).toEqual([
      'Hi Ashu Motors, I would like to book:',
      'Service: Car servicing',
      'Vehicle: Sedan',
      'When: Fri 4 Dec (tomorrow), 9 AM – 12 PM',
      'Doorstep pickup: No, I will drive in',
    ]);
  });
  it('adds the area to a pickup request, trimmed', () => {
    expect(bookingMessage({ ...base, pickup: true, area: '  Wright Town  ' }).split('\n')[4]).toBe(
      'Doorstep pickup: Yes, from Wright Town',
    );
  });
  it('leaves the area out when it is empty or blank', () => {
    expect(bookingMessage({ ...base, pickup: true }).split('\n')[4]).toBe('Doorstep pickup: Yes');
    expect(bookingMessage({ ...base, pickup: true, area: '   ' }).split('\n')[4]).toBe('Doorstep pickup: Yes');
  });
  it('ignores the area when pickup is off', () => {
    expect(bookingMessage({ ...base, pickup: false, area: 'Wright Town' })).not.toContain('Wright Town');
  });
});

describe('serviceMessage', () => {
  it('uses "an" before a vowel and keeps all-caps vehicle labels', () => {
    expect(serviceMessage('Automatic car wash', 'SUV')).toBe("Hi Ashu Motors, I'd like to book an automatic car wash for my SUV.");
  });
  it('names the service in lower case', () => {
    expect(serviceMessage('Car wash & polish')).toBe("Hi Ashu Motors, I'd like to book a car wash & polish.");
  });
  it('adds the vehicle when given', () => {
    expect(serviceMessage('Bike wash', 'Bike')).toBe("Hi Ashu Motors, I'd like to book a bike wash for my bike.");
    expect(serviceMessage('Car servicing', 'Sedan')).toBe("Hi Ashu Motors, I'd like to book a car servicing for my sedan.");
  });
});
