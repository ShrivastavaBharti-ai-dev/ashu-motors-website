/**
 * /llms.txt, generated from business.ts so it can never drift from the page. OWNER: A6.
 * The built file must stay byte-identical to docs/legacy-llms.txt while the facts are unchanged
 * (check: diff dist/llms.txt docs/legacy-llms.txt).
 */
import type { APIRoute } from 'astro';
import { business, hours, SITE_URL } from '../data/business';
import { fmtHour } from '../lib/hours';

const span = (h: { opens: number; closes: number }) => `${fmtHour(h.opens)} to ${fmtHour(h.closes)}`;

/** "9 AM to 8 PM every day; Wednesday 9 AM to 6 PM": the usual hours, then the exceptions. */
function hoursLine(): string {
  const tally = new Map<string, number>();
  for (const h of hours) tally.set(span(h), (tally.get(span(h)) ?? 0) + 1);
  const usual = [...tally].sort((a, b) => b[1] - a[1])[0][0];
  const exceptions = hours.filter((h) => span(h) !== usual).map((h) => `${h.name} ${span(h)}`);
  return [`${usual} every day`, ...exceptions].join('; ');
}

export const GET: APIRoute = () => {
  const { street, locality, region } = business.address;
  const neighbourhood = street.split(', ').at(-1); // the street line ends with the area: "Madan Mahal"
  const body = `# ${business.name}

> Car wash, bike wash, car servicing, denting and doorstep pickup and drop in ${neighbourhood}, ${locality}, ${region}, India.

- Address: ${business.address.full}
- Phone and WhatsApp: +91 ${business.phoneDisplay}
- Hours: ${hoursLine()}. Walk-ins welcome.
- Prices: washes from ₹${business.priceFrom}. A car wash takes about 25 to ${business.washMinutes} minutes.
- Services: car wash and polish, automatic car wash, bike wash, car servicing, car denting, doorstep pickup and drop, monthly fleet plans
- Rating: ${business.rating.display} from ${business.rating.count} Google reviews
- Directions: ${business.links.directions}
- Website: ${SITE_URL}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
