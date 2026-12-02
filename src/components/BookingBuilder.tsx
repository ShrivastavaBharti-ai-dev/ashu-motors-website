/**
 * WhatsApp booking builder (owner: A5). React island, client:visible.
 * Fully server-rendered with fixed defaults; nothing date-dependent is computed until
 * after mount, so the server HTML and the first client render match. After mount the
 * day choices get their real IST weekday and date, past slots are disabled, and a
 * finished "today" moves the choice to tomorrow. Nothing is stored or sent anywhere:
 * the "Send on WhatsApp" link simply opens wa.me with the message filled in.
 * Styles live in Booking.astro (scoped under .booking).
 */
import { useEffect, useId, useRef, useState } from 'react';
import ClickSpark from './reactbits/ClickSpark';
import { business, hours, services, vehicles, type Vehicle } from '../data/business';
import { bookingMessage, waLink } from '../lib/whatsapp';
import { fmtHour } from '../lib/hours';
import { DAY_CHOICES, SLOT_CHOICES, dayOptions, genericSlots, messageDay, slotsFor, type DayId, type SlotId } from '../lib/slots';

const WA_ICON =
  'M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm4.5 12.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2s.2-1.1.2-1.2-.2-.2-.4-.3Z';
const PHONE_ICON =
  'M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2Z';

const OVER = 'Over for today';
/** Most days close at this hour; a day that closes earlier (Wednesday) gets a note. */
const USUAL_CLOSE = Math.max(...hours.map((h) => h.closes));

/** Water-splash colours for ClickSpark, read from the theme tokens (canvas needs real colours). */
function readSplash(): string[] {
  const css = getComputedStyle(document.documentElement);
  const dark = document.documentElement.dataset.theme !== 'light';
  return ['--wa-500', '--focus', dark ? '--mist-100' : '--maps-600']
    .map((v) => css.getPropertyValue(v).trim())
    .filter(Boolean);
}

export default function BookingBuilder() {
  const uid = useId();
  const [serviceId, setServiceId] = useState(services[0].id);
  const [vehicle, setVehicle] = useState<Vehicle>(services[0].vehicles[0]);
  const [dayId, setDayId] = useState<DayId>('today');
  const [slotId, setSlotId] = useState<SlotId>('morning');
  const [pickup, setPickup] = useState(false);
  const [area, setArea] = useState('');
  const [now, setNow] = useState<Date | null>(null);
  const [splash, setSplash] = useState<string[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const name = (group: string) => `${uid}-${group}`;

  /** A vehicle chosen elsewhere (the price menu): take it, and a service that suits it. */
  const adoptVehicle = (id: string) => {
    const v = vehicles.find((x) => x.id === id)?.id;
    if (!v) return;
    setVehicle(v);
    setServiceId((cur) =>
      services.find((s) => s.id === cur)?.vehicles.includes(v) ? cur : (services.find((s) => s.vehicles.includes(v))?.id ?? cur),
    );
  };

  // Taps made before this island hydrated are still in the DOM (hydration keeps the checked
  // state): adopt them before the first re-render would reset them to the defaults.
  // Otherwise start from the vehicle picked in the price menu, and follow later changes there.
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const picked = (group: string) =>
      [...form.querySelectorAll<HTMLInputElement>('input[type="radio"]')].find((r) => r.name === name(group) && r.checked)?.value;
    const sid = picked('service');
    if (sid && services.some((s) => s.id === sid)) setServiceId(sid);
    const vid = picked('vehicle');
    const menuVehicle = document.querySelector<HTMLInputElement>('input[name="pm-vehicle"]:checked')?.value;
    if (vid && vid !== services[0].vehicles[0]) adoptVehicle(vid);
    else if (menuVehicle && (!sid || sid === services[0].id)) adoptVehicle(menuVehicle);
    const did = picked('day');
    if (did && DAY_CHOICES.some((d) => d.id === did)) setDayId(did as DayId);
    const tid = picked('slot');
    if (tid && SLOT_CHOICES.some((t) => t.id === tid)) setSlotId(tid as SlotId);
    const pick = picked('pickup');
    if (pick) setPickup(pick === 'yes');
    const typed = form.querySelector<HTMLInputElement>('input[name="area"]')?.value;
    if (typed) setArea(typed);

    const onVehicle = (e: WindowEventMap['ashu:vehicle']) => adoptVehicle(e.detail.id);
    window.addEventListener('ashu:vehicle', onVehicle);
    return () => window.removeEventListener('ashu:vehicle', onVehicle);
  }, []);

  // Time-dependent parts only after mount; refresh each minute and when the tab comes back.
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = window.setInterval(tick, 60_000);
    const onVisible = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    const read = () => requestAnimationFrame(() => setSplash(readSplash()));
    read();
    window.addEventListener('ashu:theme', read);
    return () => window.removeEventListener('ashu:theme', read);
  }, []);

  // Derived choices: never leave the visitor on an option that does not apply.
  const service = services.find((s) => s.id === serviceId) ?? services[0];
  const vehicleOptions = vehicles.filter((v) => service.vehicles.includes(v.id));
  const vehicleNow = service.vehicles.includes(vehicle) ? vehicle : service.vehicles[0];
  const vehicleLabel = vehicles.find((v) => v.id === vehicleNow)?.label ?? '';

  const days = now ? dayOptions(now) : null;
  let dayIndex = DAY_CHOICES.findIndex((d) => d.id === dayId);
  if (days && !days[dayIndex].available) dayIndex = days.findIndex((d) => d.available);
  const dayChoice = DAY_CHOICES[dayIndex];
  const day = days?.[dayIndex];

  const slots = day ? slotsFor(day.hours, day.offset === 0 && now ? now : undefined) : genericSlots();
  const slot = slots.find((s) => s.id === slotId && !s.disabled) ?? slots.find((s) => !s.disabled) ?? slots[0];

  const message = bookingMessage({
    service: service.name,
    vehicle: vehicleLabel,
    day: messageDay(dayChoice, day),
    slot: slot.range.replace(/^From/, 'from'),
    pickup,
    area,
  });
  const href = waLink(message);

  const shortHours = day && day.hours.closes < USUAL_CLOSE ? day : undefined;

  return (
    <form
      className="bb"
      aria-label="Booking details"
      ref={formRef}
      onSubmit={(e) => {
        // Enter (or "Send" on a phone keyboard) in the area field opens the same WhatsApp message.
        e.preventDefault();
        window.open(href, '_blank', 'noopener');
      }}
    >
      <div className="bb-fields">
        <fieldset className="bb-set">
          <legend className="bb-legend">Service</legend>
          <div className="bb-chips">
            {services.map((s) => (
              <label className="bb-opt bb-chip" key={s.id}>
                <input
                  className="bb-input"
                  type="radio"
                  name={name('service')}
                  value={s.id}
                  checked={s.id === service.id}
                  onChange={() => setServiceId(s.id)}
                />
                <span className="bb-face">{s.name}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="bb-set">
          <legend className="bb-legend">Vehicle</legend>
          <div className="bb-seg">
            {vehicleOptions.map((v) => (
              <label className="bb-opt" key={v.id}>
                <input
                  className="bb-input"
                  type="radio"
                  name={name('vehicle')}
                  value={v.id}
                  checked={v.id === vehicleNow}
                  onChange={() => setVehicle(v.id)}
                />
                <span className="bb-face">{v.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="bb-set">
          <legend className="bb-legend">Day</legend>
          <div className="bb-tiles">
            {DAY_CHOICES.map((c, i) => {
              const opt = days?.[i];
              const off = opt ? !opt.available : false;
              return (
                <label className="bb-opt bb-tile" key={c.id}>
                  <input
                    className="bb-input"
                    type="radio"
                    name={name('day')}
                    value={c.id}
                    checked={i === dayIndex}
                    disabled={off}
                    onChange={() => setDayId(c.id)}
                  />
                  <span className="bb-face">
                    <span className="bb-main">{c.label}</span>
                    <span className="bb-sub">{opt ? (off ? OVER : opt.short) : ' '}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="bb-set" aria-describedby={`${uid}-hours`}>
          <legend className="bb-legend">Time</legend>
          <div className="bb-tiles">
            {slots.map((s) => (
              <label className="bb-opt bb-tile" key={s.id}>
                <input
                  className="bb-input"
                  type="radio"
                  name={name('slot')}
                  value={s.id}
                  checked={s.id === slot.id}
                  disabled={s.disabled}
                  onChange={() => setSlotId(s.id)}
                />
                <span className="bb-face">
                  <span className="bb-main">{s.label}</span>
                  <span className="bb-sub">{s.disabled ? OVER : s.range}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="bb-note" id={`${uid}-hours`} aria-live="polite">
            {shortHours
              ? `${shortHours.weekday}: open ${fmtHour(shortHours.hours.opens)} – ${fmtHour(shortHours.hours.closes)}.`
              : ''}
          </p>
        </fieldset>

        <fieldset className="bb-set">
          <legend className="bb-legend">Doorstep pickup</legend>
          <div className="bb-pickup">
            <div className="bb-seg">
              <label className="bb-opt">
                <input className="bb-input" type="radio" name={name('pickup')} value="yes" checked={pickup} onChange={() => setPickup(true)} />
                <span className="bb-face">Yes, pick up my car</span>
              </label>
              <label className="bb-opt">
                <input className="bb-input" type="radio" name={name('pickup')} value="no" checked={!pickup} onChange={() => setPickup(false)} />
                <span className="bb-face">No, I’ll drive in</span>
              </label>
            </div>
            <div className="bb-area" hidden={!pickup}>
              <label className="bb-area-label" htmlFor={`${uid}-area`}>
                Your area or landmark <span className="bb-optional">(optional)</span>
              </label>
              <input
                id={`${uid}-area`}
                className="bb-text"
                type="text"
                name="area"
                autoComplete="address-level3"
                enterKeyHint="send"
                maxLength={80}
                value={area}
                onChange={(e) => setArea(e.target.value)}
              />
            </div>
          </div>
        </fieldset>
      </div>

      <div className="bb-side">
        <section className="bb-chat" aria-labelledby={`${uid}-to`}>
          <header className="bb-chat-head">
            <span className="bb-avatar" aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false"><path d={WA_ICON} /></svg>
            </span>
            <span className="bb-who">
              <span className="bb-who-name" id={`${uid}-to`}>
                Message to {business.shortName}
              </span>
              <span className="bb-who-num">{business.phoneDisplay}</span>
            </span>
          </header>
          <p className="bb-bubble" id={`${uid}-msg`}>
            {message}
          </p>
        </section>

        <ClickSpark
          className="bb-spark"
          style={{ height: 'auto' }}
          sparkColor={splash}
          shape="dot"
          sparkCount={18}
          sparkRadius={64}
          sparkWidth={4}
          duration={760}
          spread={160}
          gravity={1}
          randomness={0.75}
          easing="ease-out"
          ring
        >
          <a className="btn btn--wa btn--lg btn--block bb-send" href={href} target="_blank" rel="noopener" aria-describedby={`${uid}-hint`}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d={WA_ICON} /></svg>
            Send on WhatsApp
          </a>
        </ClickSpark>
        <p className="bb-hint" id={`${uid}-hint`}>
          Opens WhatsApp with this message ready. Nothing is sent until you tap send there.
        </p>
        <a className="btn btn--ghost btn--block bb-call" href={business.links.tel}>
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d={PHONE_ICON} /></svg>
          Call instead
        </a>
      </div>
    </form>
  );
}
