/**
 * Single source of truth for every business fact on the site.
 * JSON-LD (Base.astro), /llms.txt and all visible copy read from here.
 * Keep it identical to the Google Business Profile. Do not invent facts.
 */

export const SITE_URL = 'https://ashu-motors.onrender.com/';

export const business = {
  name: 'Ashu Motors Washing and Servicing Centre',
  shortName: 'Ashu Motors',
  alternateName: 'आशु मोटर्स वाशिंग एंड सर्विसिंग सेंटर', // search data only, not shown on the page
  phoneDisplay: '92329 23964',
  phoneE164: '+919232923964',
  phoneSchema: '+91-92329-23964',
  whatsappNumber: '919232923964',
  address: {
    street: '2015, Ratan Nagar, Gupteshwar Road, in front of Tanishq Grocery, Madan Mahal',
    locality: 'Jabalpur',
    region: 'Madhya Pradesh',
    postalCode: '482001',
    country: 'IN',
    /** Full one-line form used on the page and in FAQ answers. */
    full: '2015, Ratan Nagar, Gupteshwar Road, in front of Tanishq Grocery, Madan Mahal, Jabalpur, Madhya Pradesh 482001',
    short: '2015, Ratan Nagar, Gupteshwar Road, Madan Mahal, Jabalpur 482001',
  },
  links: {
    tel: 'tel:+919232923964',
    whatsapp: 'https://wa.me/919232923964',
    directions: 'https://g.page/r/CWPXUvNMq5riEBM',
    writeReview: 'https://g.page/r/CWPXUvNMq5riEBM/review',
    hasMap: 'https://www.google.com/maps/search/?api=1&query=ASHU+MOTORS+WASHING+AND+SERVICING+CENTRE+Jabalpur',
    mapEmbed: 'https://maps.google.com/maps?q=ASHU%20MOTORS%20WASHING%20AND%20SERVICING%20CENTRE%20Jabalpur&output=embed',
  },
  rating: { value: 5.0, display: '5.0', count: 22 },
  priceFrom: 100,
  washMinutes: 30,
  areaServed: 'Jabalpur',
} as const;

/** 0 = Sunday … 6 = Saturday (Date.getDay order). Hours in 24h IST. */
export type DayHours = { day: number; name: string; opens: number; closes: number };
export const hours: DayHours[] = [
  { day: 1, name: 'Monday', opens: 9, closes: 20 },
  { day: 2, name: 'Tuesday', opens: 9, closes: 20 },
  { day: 3, name: 'Wednesday', opens: 9, closes: 18 },
  { day: 4, name: 'Thursday', opens: 9, closes: 20 },
  { day: 5, name: 'Friday', opens: 9, closes: 20 },
  { day: 6, name: 'Saturday', opens: 9, closes: 20 },
  { day: 0, name: 'Sunday', opens: 9, closes: 20 },
];
export const hoursSummary = 'Open daily 9 AM – 8 PM, Wednesday 9 AM – 6 PM';

export type Vehicle = 'hatchback' | 'sedan' | 'suv' | 'bike';
export const vehicles: { id: Vehicle; label: string }[] = [
  { id: 'hatchback', label: 'Hatchback' },
  { id: 'sedan', label: 'Sedan' },
  { id: 'suv', label: 'SUV' },
  { id: 'bike', label: 'Bike' },
];

export type Service = {
  id: string;
  name: string;
  /** Exact one-line description from the original site. */
  blurb: string;
  /** Name used in JSON-LD makesOffer. */
  schemaName: string;
  vehicles: Vehicle[];
  /**
   * Starting price in ₹ per vehicle type. null = not published yet, so the page shows
   * "Ask on WhatsApp". SHIVANG: fill these in from the real price list. Never guess.
   */
  priceFrom: Partial<Record<Vehicle, number | null>>;
  isWash: boolean;
};

export const services: Service[] = [
  {
    id: 'wash-polish',
    name: 'Car wash & polish',
    blurb: 'Foam wash, underbody flush and interior clean.',
    schemaName: 'Car wash and polish',
    vehicles: ['hatchback', 'sedan', 'suv'],
    priceFrom: { hatchback: null, sedan: null, suv: null },
    isWash: true,
  },
  {
    id: 'automatic-wash',
    name: 'Automatic car wash',
    blurb: 'Fast, safe exterior clean when you’re short of time.',
    schemaName: 'Automatic car wash',
    vehicles: ['hatchback', 'sedan', 'suv'],
    priceFrom: { hatchback: null, sedan: null, suv: null },
    isWash: true,
  },
  {
    id: 'bike-wash',
    name: 'Bike wash',
    blurb: 'Removes grease and grime, protects chrome.',
    schemaName: 'Bike wash',
    vehicles: ['bike'],
    priceFrom: { bike: null },
    isWash: true,
  },
  {
    id: 'servicing',
    name: 'Car servicing',
    blurb: 'Oil change, brakes and routine maintenance.',
    schemaName: 'Car servicing and maintenance',
    vehicles: ['hatchback', 'sedan', 'suv'],
    priceFrom: { hatchback: null, sedan: null, suv: null },
    isWash: false,
  },
  {
    id: 'denting',
    name: 'Car denting',
    blurb: 'Dent, scratch and panel touch-ups.',
    schemaName: 'Car denting',
    vehicles: ['hatchback', 'sedan', 'suv'],
    priceFrom: { hatchback: null, sedan: null, suv: null },
    isWash: false,
  },
  {
    id: 'fleet',
    name: 'Fleet plans',
    blurb: 'Monthly plans for business vehicles.',
    schemaName: 'Fleet plans',
    vehicles: ['hatchback', 'sedan', 'suv'],
    priceFrom: {},
    isWash: false,
  },
];

/** JSON-LD makesOffer list, in the original order (includes pickup, which is not a card). */
export const offerNames = [
  'Car wash and polish',
  'Automatic car wash',
  'Bike wash',
  'Car servicing and maintenance',
  'Car denting',
  'Doorstep pickup and drop',
];

export const pickupSteps = [
  { title: 'Call', text: '92329 23964, share your address' },
  { title: 'Pickup', text: 'Our driver collects your car' },
  { title: 'Wash & service', text: 'Foam, rinse, shine, service' },
  { title: 'Drop back', text: 'Clean car at your door' },
];

/** Hero chips, verbatim from the original site. */
export const heroChips = ['Washes from ₹100', 'Ready in 30 min', 'Doorstep pickup', '★ 5.0 on Google'];

/** The four stages of the hero wash cycle (a real sequence, so numbered). */
export const washStages = [
  { id: 'dust', title: 'Dust', text: 'Road dust and mud come off first.' },
  { id: 'foam', title: 'Snow foam', text: 'Thick foam lifts grime off the paint.' },
  { id: 'rinse', title: 'Rinse', text: 'Pressure rinse, underbody included.' },
  { id: 'shine', title: 'Shine', text: 'Dried, polished and ready in about 30 minutes.' },
];

/** Paint swatches for the 3D car (decorative toy for enthusiasts). */
export const paints = [
  { id: 'red', label: 'Signal red', hex: '#B3122A' },
  { id: 'white', label: 'Pearl white', hex: '#E9ECEF' },
  { id: 'graphite', label: 'Graphite grey', hex: '#3B4048' },
  { id: 'blue', label: 'Deep blue', hex: '#1B3A6B' },
  { id: 'black', label: 'Midnight black', hex: '#0E0F12' },
];

/** Real Google reviews, verbatim. Never edit wording or add reviews that do not exist. */
export const reviews = [
  {
    author: 'Prakhar Asati',
    text: 'Took my XUV700 here and the finishing was seriously impressive. The car looked showroom fresh after the wash, and the detailing quality at this price is hard to find anywhere else in Jabalpur.',
  },
  {
    author: 'Abhijeet Gupta',
    text: 'Very well-managed car wash centre with a proper ramp setup, which makes the whole process smooth and efficient. The service feels professional, fast, and neatly done.',
  },
  {
    author: 'Vikesh Khare',
    text: 'I drove my Kia Seltos all the way from Mumbai… They promised it would be ready in an hour, and they delivered it right on the dot, looking brand new.',
  },
  {
    author: 'Ashish Kumar Srivastava',
    text: 'Timely, thorough cleaning, and great work. Highly recommended!',
  },
];

/** FAQ, verbatim. Also emitted as FAQPage JSON-LD. */
export const faqs = [
  { q: 'Where is Ashu Motors Washing and Servicing Centre?', a: '2015, Ratan Nagar, Gupteshwar Road, in front of Tanishq Grocery, Madan Mahal, Jabalpur, Madhya Pradesh 482001.' },
  { q: 'How much does a car wash cost?', a: 'Washes start at ₹100. Call or WhatsApp 92329 23964 for the price for your vehicle.' },
  { q: 'How long does a car wash take?', a: 'About 25 to 30 minutes.' },
  { q: 'Do I need an appointment?', a: 'No, walk-ins are welcome. You can also WhatsApp 92329 23964 to book a slot and skip the wait.' },
  { q: 'Do you offer doorstep pickup and drop?', a: 'Yes. Call 92329 23964 and our driver collects your car from home, brings it for washing and servicing, and drops it back.' },
  { q: 'Do you wash bikes too?', a: 'Yes, we wash two-wheelers as well as cars.' },
  { q: 'Do you do car servicing and denting?', a: 'Yes: routine servicing, engine oil changes, brake adjustments, and dent and scratch repair.' },
  { q: 'Do you have plans for businesses?', a: 'Yes, monthly fleet plans. WhatsApp 92329 23964 for details.' },
];

export const seo = {
  title: 'Ashu Motors Washing and Servicing Centre | Car Wash & Car Service in Jabalpur',
  description:
    'Car wash, bike wash, car servicing, denting and doorstep pickup & drop at Ashu Motors Washing and Servicing Centre, Gupteshwar Road, Ratan Nagar, Madan Mahal, Jabalpur. Call 92329 23964.',
  ogTitle: 'Ashu Motors Washing and Servicing Centre, Jabalpur',
  ogDescription: 'Car wash from ₹100, servicing, denting and doorstep pickup & drop in Madan Mahal, Jabalpur. 5.0★ on Google.',
};

/** CC BY 4.0 requires this visible credit for the 3D car (see docs/3d-asset-notes.md). */
export const credits = {
  carTitle: 'Car Concept',
  carAuthor: 'Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH',
  carLicense: 'CC BY 4.0',
  carLicenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  carChanges: 'modified (logos removed, plate replaced, compressed)',
  carSource: 'Khronos glTF Sample Assets',
  carUrl: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept',
  photos: 'Photos: Unsplash.',
};

export function jsonLdBusiness() {
  return {
    '@context': 'https://schema.org',
    '@type': ['AutoWash', 'AutoRepair'],
    '@id': `${SITE_URL}#business`,
    name: business.name,
    alternateName: business.alternateName,
    url: SITE_URL,
    logo: `${SITE_URL}logo.png`,
    image: `${SITE_URL}hero.jpg`,
    telephone: business.phoneSchema,
    address: {
      '@type': 'PostalAddress',
      streetAddress: business.address.street,
      addressLocality: business.address.locality,
      addressRegion: business.address.region,
      postalCode: business.address.postalCode,
      addressCountry: business.address.country,
    },
    hasMap: business.links.hasMap,
    areaServed: business.areaServed,
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
        opens: '09:00',
        closes: '20:00',
      },
      { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Wednesday', opens: '09:00', closes: '18:00' },
    ],
    priceRange: `From ₹${business.priceFrom}`,
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: business.rating.display,
      reviewCount: String(business.rating.count),
      bestRating: '5',
    },
    makesOffer: offerNames.map((name) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name } })),
  };
}

export function jsonLdFaq() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };
}
