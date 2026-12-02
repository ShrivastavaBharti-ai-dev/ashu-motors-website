/** /llms.txt generated from business.ts so it can never drift from the page. OWNER: A6 (lead seeded it). */
import type { APIRoute } from 'astro';
import { business, SITE_URL } from '../data/business';

export const GET: APIRoute = () => {
  const body = `# ${business.name}

> Car wash, bike wash, car servicing, denting and doorstep pickup and drop in Madan Mahal, Jabalpur, Madhya Pradesh, India.

- Address: ${business.address.full}
- Phone and WhatsApp: +91 ${business.phoneDisplay}
- Hours: 9 AM to 8 PM every day; Wednesday 9 AM to 6 PM. Walk-ins welcome.
- Prices: washes from ₹${business.priceFrom}. A car wash takes about 25 to 30 minutes.
- Services: car wash and polish, automatic car wash, bike wash, car servicing, car denting, doorstep pickup and drop, monthly fleet plans
- Rating: ${business.rating.display} from ${business.rating.count} Google reviews
- Directions: ${business.links.directions}
- Website: ${SITE_URL}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
