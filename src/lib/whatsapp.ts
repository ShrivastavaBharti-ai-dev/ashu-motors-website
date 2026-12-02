/** Builds wa.me links. Message text is always URL-encoded. */
import { business } from '../data/business';

export function waLink(message?: string): string {
  const base = business.links.whatsapp;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

/** One-tap booking for a single service, e.g. from a price card or the hero. */
export function serviceMessage(serviceName: string, vehicleLabel?: string): string {
  const what = serviceName.toLowerCase();
  const article = /^[aeiou]/i.test(what) ? 'an' : 'a';
  if (!vehicleLabel) return `Hi Ashu Motors, I'd like to book ${article} ${what}.`;
  const vehicle = /^[A-Z]+$/.test(vehicleLabel) ? vehicleLabel : vehicleLabel.toLowerCase(); // keep "SUV"
  return `Hi Ashu Motors, I'd like to book ${article} ${what} for my ${vehicle}.`;
}

export type Booking = {
  service: string;
  vehicle: string;
  day: string;
  slot: string;
  pickup: boolean;
  area?: string;
};

/** Full message from the booking builder. Plain lines so it reads well in WhatsApp. */
export function bookingMessage(b: Booking): string {
  const lines = [
    'Hi Ashu Motors, I would like to book:',
    `Service: ${b.service}`,
    `Vehicle: ${b.vehicle}`,
    `When: ${b.day}, ${b.slot}`,
    b.pickup ? `Doorstep pickup: Yes${b.area?.trim() ? `, from ${b.area.trim()}` : ''}` : 'Doorstep pickup: No, I will drive in',
  ];
  return lines.join('\n');
}
