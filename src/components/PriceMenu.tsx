/**
 * OWNER: A4. Price menu island (client:visible, fully server-rendered).
 * - Vehicle selector on NATIVE radio inputs (arrow keys work as in any radio group).
 * - All 6 services always render, so every name and blurb is in the static HTML.
 *   Services that don't apply to the chosen vehicle are dimmed and say "Cars only" / "Bikes only".
 * - Prices come only from business.ts: a number shows "From ₹X"; null or missing shows
 *   "Ask on WhatsApp". Nothing is guessed.
 * - Cards sit in React Bits GlareHover for a clearcoat glare on hover (pointer devices).
 * Styles live in Services.astro (scoped under #services).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import GlareHover from './reactbits/GlareHover';
import { services, vehicles, type Service, type Vehicle } from '../data/business';
import { waLink, serviceMessage } from '../lib/whatsapp';

type Kind = 'wash' | 'workshop' | 'fleet';
const kindOf = (s: Service): Kind => (s.isWash ? 'wash' : s.id === 'fleet' ? 'fleet' : 'workshop');

const CARS: Vehicle[] = ['hatchback', 'sedan', 'suv'];
/** Shown on a dimmed card: which vehicles it is for. */
function onlyFor(s: Service): string {
  if (s.vehicles.every((v) => v === 'bike')) return 'Bikes only';
  if (s.vehicles.every((v) => CARS.includes(v))) return 'Cars only';
  return `For ${s.vehicles.map((v) => vehicles.find((x) => x.id === v)?.label ?? v).join(', ')}`;
}

const inr = new Intl.NumberFormat('en-IN');
/** null or missing price = not published yet: never guess one. */
function price(s: Service, v: Vehicle): number | null {
  const p = s.priceFrom[v];
  return typeof p === 'number' ? p : null;
}

/** Wording used inside the WhatsApp message ("book a car service", not "book a car servicing"). */
const bookAs: Partial<Record<string, string>> = {
  servicing: 'car service',
  denting: 'dent and scratch repair',
  fleet: 'fleet plan',
};
/** Fleet plans are for any vehicle, and "a bike wash for my bike" says bike twice: no vehicle in those messages. */
const namesVehicle = (s: Service): boolean => s.id !== 'fleet' && !s.vehicles.every((v) => v === 'bike');

/* ---------- icons (adapted from the original site's service icons) ---------- */
const svc: Record<string, ReactNode> = {
  'wash-polish': (
    <>
      <path d="M4 21v-4l3-6h18l3 6v4H4Z" />
      <circle cx="9" cy="22" r="2.5" />
      <circle cx="23" cy="22" r="2.5" />
      <circle cx="10" cy="5" r="1.5" />
      <circle cx="16" cy="3.5" r="2" />
      <circle cx="22" cy="6" r="1.2" />
    </>
  ),
  'automatic-wash': (
    <>
      <path d="M4 28V6h24v22" />
      <path d="M9 6v6M16 6v8M23 6v6" />
      <path d="M8 26v-3l2-4h12l2 4v3Z" />
    </>
  ),
  'bike-wash': (
    <>
      <circle cx="7" cy="21" r="5" />
      <circle cx="25" cy="21" r="5" />
      <path d="M7 21l5-9h8l5 9M12 12l-2-4H7M20 12l2-5h3" />
    </>
  ),
  servicing: (
    <path d="M20 4a6 6 0 0 0-5.6 8.2L4.5 22.1a2.5 2.5 0 0 0 3.5 3.5l9.9-9.9A6 6 0 0 0 26 10l-3.5 3.5-3-1-1-3L22 6a6 6 0 0 0-2-2Z" />
  ),
  denting: (
    <>
      <path d="M5 22h22M7 22l3-8h12l3 8" />
      <path d="M14 14c1 2 3 2 4 0" />
      <path d="M24 4l4 4-6 6-4-4z" />
    </>
  ),
  fleet: (
    <>
      <rect x="4" y="12" width="10" height="7" rx="2" />
      <rect x="18" y="12" width="10" height="7" rx="2" />
      <circle cx="7" cy="20" r="1.8" />
      <circle cx="11" cy="20" r="1.8" />
      <circle cx="21" cy="20" r="1.8" />
      <circle cx="25" cy="20" r="1.8" />
      <path d="M8 8h16" />
    </>
  ),
};

/* Side profiles for the selector, all facing right. */
const veh: Record<Vehicle, ReactNode> = {
  hatchback: (
    <>
      <path d="M5 15H3.2a1 1 0 0 1-1-1v-3.4c0-.5.3-.9.8-1L5 6.3C5.3 5.5 6 5 6.9 5H17c.6 0 1.2.3 1.5.8l3 4.2 6.3 1.2c.7.1 1.2.7 1.2 1.4V14a1 1 0 0 1-1 1H27M11 15h10" />
      <circle cx="8" cy="15" r="2.6" />
      <circle cx="24" cy="15" r="2.6" />
    </>
  ),
  sedan: (
    <>
      <path d="M5 15H3a1 1 0 0 1-1-1v-2.6c0-.6.4-1 1-1.1L7.2 10l3-4.2c.4-.5 1-.8 1.6-.8h6.6c.6 0 1.1.3 1.5.7L23.6 10l4.5.8c.6.1 1 .6 1 1.2V14a1 1 0 0 1-1 1H27M11 15h10" />
      <circle cx="8" cy="15" r="2.6" />
      <circle cx="24" cy="15" r="2.6" />
    </>
  ),
  suv: (
    <>
      <path d="M5 15H3a1 1 0 0 1-1-1V6c0-.8.7-1.5 1.5-1.5H19c.6 0 1.1.3 1.4.7L24 10l4 .8c.6.1 1 .6 1 1.2V14a1 1 0 0 1-1 1H27M11 15h10" />
      <circle cx="8" cy="15" r="2.6" />
      <circle cx="24" cy="15" r="2.6" />
    </>
  ),
  bike: (
    <>
      <circle cx="6.5" cy="14" r="4" />
      <circle cx="25.5" cy="14" r="4" />
      <path d="M6.5 14 11 8h8.5l6 6M14 8l-1.6-3H9.5M19.5 8l2.2-4.5h3" />
    </>
  ),
};

const WaIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm4.5 12.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2s.2-1.1.2-1.2-.2-.2-.4-.3Z" />
  </svg>
);

const GLARE: Record<Kind, { variant: 'streak' | 'twin' | 'sheen'; radius: string; opacity: number; size: number; angle: number }> = {
  wash: { variant: 'streak', radius: 'var(--r-panel)', opacity: 0.5, size: 34, angle: -38 },
  workshop: { variant: 'sheen', radius: 'var(--r-tile)', opacity: 0.32, size: 46, angle: -30 },
  fleet: { variant: 'twin', radius: 'var(--r-tile)', opacity: 0.38, size: 22, angle: -24 },
};

/** children: the static lead paragraph from Services.astro (sits beside the selector). */
export default function PriceMenu({ children }: { children?: ReactNode }) {
  const [vehicle, setVehicle] = useState<Vehicle>('hatchback');
  const rootRef = useRef<HTMLDivElement>(null);
  const label = vehicles.find((v) => v.id === vehicle)?.label ?? 'Hatchback';

  // If a radio was changed before this island hydrated, pick that choice up.
  useEffect(() => {
    const checked = rootRef.current?.querySelector<HTMLInputElement>('input[name="pm-vehicle"]:checked');
    if (checked && checked.value !== vehicle) setVehicle(checked.value as Vehicle);
  }, []);

  const available = services.filter((s) => s.vehicles.includes(vehicle)).length;

  return (
    <div className="pm" ref={rootRef}>
      {children ? <div className="pm-intro">{children}</div> : null}
      <fieldset className="pm-seg">
        <legend className="pm-legend">Your vehicle</legend>
        <div className="pm-seg-track">
          <span className="pm-seg-thumb" aria-hidden="true" />
          {vehicles.map((v) => (
            <label className="pm-opt" key={v.id}>
              <input
                type="radio"
                name="pm-vehicle"
                value={v.id}
                defaultChecked={v.id === 'hatchback'}
                onChange={(e) => {
                  if (!e.currentTarget.checked) return;
                  setVehicle(v.id);
                  // The booking builder below picks up the same vehicle.
                  window.dispatchEvent(new CustomEvent('ashu:vehicle', { detail: { id: v.id } }));
                }}
              />
              <span className="pm-opt-face">
                <svg className="pm-opt-ico" viewBox="0 0 32 20" aria-hidden="true" focusable="false">{veh[v.id]}</svg>
                <span className="pm-opt-label">{v.label}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="sr-only" aria-live="polite">{`${label}: ${available} of ${services.length} services available.`}</p>

      <ul className="pm-list" role="list">
        {services.map((s) => {
          const kind = kindOf(s);
          const on = s.vehicles.includes(vehicle);
          const g = GLARE[kind];
          const p = price(s, vehicle);
          const msg = serviceMessage(bookAs[s.id] ?? s.name, namesVehicle(s) ? label : undefined);
          return (
            <li key={s.id} className={`pm-item pm-item--${kind}`} data-off={on ? undefined : ''}>
              <GlareHover
                className="pm-glare"
                width="100%"
                height="100%"
                background="var(--pm-bg)"
                borderColor="var(--pm-line)"
                borderRadius={g.radius}
                glareColor="var(--pm-glare)"
                glareOpacity={g.opacity}
                glareSize={g.size}
                glareAngle={g.angle}
                variant={g.variant}
                transitionDuration={700}
              >
                <article className="pm-card" aria-labelledby={`pm-${s.id}`}>
                  <span className="pm-ico" aria-hidden="true">
                    <svg viewBox="0 0 32 32" focusable="false">{svc[s.id]}</svg>
                  </span>
                  <div className="pm-text">
                    <h3 className="pm-name" id={`pm-${s.id}`}>{s.name}</h3>
                    <p className="pm-blurb">{s.blurb}</p>
                  </div>
                  <div className="pm-foot">
                    {on ? (
                      <>
                        <p className="pm-price" data-ask={p === null ? '' : undefined}>
                          {p === null ? 'Ask on WhatsApp' : `From ₹${inr.format(p)}`}
                        </p>
                        <a className="btn btn--wa pm-book" href={waLink(msg)}>
                          <WaIcon />
                          Book this
                          <span className="sr-only">{`: ${s.name}${namesVehicle(s) ? `, ${label}` : ''}, on WhatsApp`}</span>
                        </a>
                      </>
                    ) : (
                      <p className="pm-only">{onlyFor(s)}</p>
                    )}
                  </div>
                </article>
              </GlareHover>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
