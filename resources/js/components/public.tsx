import { Link, usePage } from '@inertiajs/react';
import { AirVent, ArrowRight, Bath, BedDouble, BriefcaseMedical, CalendarCheck, CalendarX, Check, ChevronLeft, ChevronRight, CookingPot, Dices, Dumbbell, Loader2, MessageCircle, Shirt, Sun, Tv, Users, Waves, Wifi, Wind } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn, Input, Modal, Select } from '@/components/ui';
import { reportBookClick } from '@/lib/bookClick';
import { pesoWhole, shortDate, time12 } from '@/lib/format';

export const PAGE_WIDTH = 'mx-auto w-full max-w-7xl px-5 sm:px-8';

/** On a phone: a swipeable row that shows the next card peeking in. From tablet width: an ordinary grid. */
// Relative, so the row also clips absolutely placed pieces inside it (such as screen-reader text); otherwise they escape and widen the whole page on a phone.
export const SWIPE_ROW = 'relative -mx-5 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-3 sm:mx-0 sm:grid sm:snap-none sm:overflow-visible sm:px-0 sm:pb-0';
export const SWIPE_CARD = 'w-[85%] max-w-[22rem] shrink-0 snap-start sm:w-auto sm:max-w-none';

export function SwipeHint({ count }: { count: number }) {
    if (count < 2) return null;

    return <p className="mt-2 flex items-center gap-1.5 text-xs text-muted sm:hidden">Swipe to see all {count} suites <ArrowRight size={13} strokeWidth={1.5} aria-hidden /></p>;
}

const AMENITY_ICONS: Record<string, any> = {
    'Wi-Fi': Wifi,
    Netflix: Tv,
    'Board games': Dices,
    'Hair dryer': Wind,
    Iron: Shirt,
    'First aid kit': BriefcaseMedical,
    'Cooking facilities': CookingPot,
    'Swimming pool': Waves,
    Gym: Dumbbell,
};

export function AmenityIcon({ name, size = 22, className }: { name: string; size?: number; className?: string }) {
    const Icon = AMENITY_ICONS[name] ?? Check;

    return <Icon size={size} strokeWidth={1.25} className={className} aria-hidden />;
}

export function Eyebrow({ children, light, className }: { children: React.ReactNode; light?: boolean; className?: string }) {
    return <p className={cn('text-sm font-medium', light ? 'text-gold' : 'text-bronze', className)}>{children}</p>;
}

/** Suite names are stored in capitals; on the page they read as ordinary words, like "New York". */
export const suiteName = (name: string) => String(name ?? '').toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase());

/** Guests cannot book on this site: booking happens in a Messenger chat with staff. Null until the owner supplies the link. */
export function useChatLink(): string | null {
    const { contact } = usePage<any>().props as any;

    return contact.messenger_url || contact.facebook_url || null;
}

/** Only m.me links can carry a first message, and the guest can still edit it before sending. */
function chatAboutDates(url: string, room: string, checkIn: string, checkOut: string, guests?: string, parking?: string): string {
    if (!/^https:\/\/(www\.)?m\.me\//.test(url)) return url;
    const text = `Hi! I would like to book ${room}, check-in ${shortDate(checkIn)}, check-out ${shortDate(checkOut)}.${parking ? ` ${parking}` : ''} Number of guests: ${Number(guests) > 0 ? Number(guests) : ''}`;

    return `${url}${url.includes('?') ? '&' : '?'}text=${encodeURIComponent(text)}`;
}

const BUTTON = 'inline-flex items-center justify-center gap-2 rounded-lg text-[0.9375rem] font-semibold whitespace-nowrap transition-colors duration-200';

const BUTTON_TONES = {
    gold: 'bg-gold text-chocolate hover:bg-ivory active:bg-ivory',
    dark: 'bg-chocolate text-ivory hover:bg-espresso active:bg-espresso',
    outline: 'border border-ivory/60 text-ivory hover:border-gold hover:bg-gold hover:text-chocolate active:bg-gold active:text-chocolate',
    line: 'border border-chocolate/40 text-chocolate hover:bg-chocolate hover:text-ivory active:bg-chocolate active:text-ivory',
};

export function linkButton(tone: keyof typeof BUTTON_TONES = 'gold', small?: boolean) {
    return cn(BUTTON, BUTTON_TONES[tone], small ? 'min-h-10 px-4 pointer-coarse:min-h-11' : 'min-h-12 px-7');
}

/**
 * With no suite chosen yet, Book Now leads to the taken dates. Only a suite's own panel opens the chat, and only with free dates.
 * A page that has its own date picker passes `onClick`, so Book Now opens it in place instead of leaving the guest's spot.
 */
export function MessageButton({ label = 'Book Now', tone = 'gold', small, hideIfMissing, className, onClick }: { label?: string; tone?: keyof typeof BUTTON_TONES; small?: boolean; hideIfMissing?: boolean; className?: string; onClick?: () => void }) {
    const url = useChatLink();

    if (!url) {
        return hideIfMissing ? null : <p className={cn('text-sm opacity-80', className)}>Our official Facebook Messenger link will be published here soon.</p>;
    }

    return (
        <a
            href="/#availability"
            aria-label="Book now: choose a suite and dates"
            aria-haspopup={onClick ? 'dialog' : undefined}
            onClick={onClick && ((e) => {
                // Modified clicks keep their usual meaning, such as opening a new tab.
                if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                onClick();
            })}
            className={cn(linkButton(tone, small), className)}
        >
            <MessageCircle size={small ? 15 : 17} strokeWidth={1.5} aria-hidden /> {label}
        </a>
    );
}

export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

export const todayInManila = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());

export function takenNights(room: any): Set<string> {
    const nights = new Set<string>();
    (room.unavailable ?? []).forEach((r: any) => {
        for (let night = r.from; night < r.to; night = addDays(night, 1)) nights.add(night);
    });

    return nights;
}

/** True when every night from check-in up to, but not including, check-out is free. */
export function datesAreFree(room: any, checkIn: string, checkOut: string): boolean {
    if (room.closed || checkOut <= checkIn) return false;
    const taken = takenNights(room);
    for (let night = checkIn; night < checkOut; night = addDays(night, 1)) {
        if (taken.has(night)) return false;
    }

    return true;
}

export function useStayDates() {
    const [checkIn, setIn] = useState('');
    const [checkOut, setCheckOut] = useState('');

    return {
        checkIn,
        checkOut,
        setCheckOut,
        setCheckIn: (value: string) => {
            setIn(value);
            if (checkOut && value >= checkOut) setCheckOut('');
        },
        clear: () => {
            setIn('');
            setCheckOut('');
        },
        chosen: !!checkIn && checkOut > checkIn,
    };
}

/** The guest's dates. Whatever lists suites beside it filters itself as soon as both are chosen. */
export function DateFilter({ stay, className, bare }: { stay: ReturnType<typeof useStayDates>; className?: string; bare?: boolean }) {
    const today = todayInManila();
    const label = 'flex flex-col gap-1.5 text-xs font-semibold text-chocolate';
    const input = 'w-full min-w-0 font-normal tracking-normal normal-case sm:w-44';

    return (
        // Bare: the fields join a parent's own layout, as on the Suites filter panel.
        <div className={cn(bare ? 'contents' : 'grid grid-cols-2 items-end gap-x-3 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-4', className)}>
            <label className={cn(label, 'min-w-0')}>Your check-in
                <Input type="date" min={today} className={input} value={stay.checkIn} onChange={(e) => stay.setCheckIn(e.target.value)} />
            </label>
            <label className={cn(label, 'min-w-0')}>Your check-out
                <Input type="date" min={stay.checkIn ? addDays(stay.checkIn, 1) : today} className={input} value={stay.checkOut} onChange={(e) => stay.setCheckOut(e.target.value)} />
            </label>
            {(stay.checkIn || stay.checkOut) && <button type="button" onClick={stay.clear} className="col-span-2 min-h-11 justify-self-start text-sm font-medium text-bronze hover:underline">Clear dates</button>}
        </div>
    );
}

/** Each range as the nights actually taken, so the last date shown is the last one nobody can have. */
export function TakenDates({ room, limit }: { room: any; limit?: number }) {
    const ranges = room.unavailable ?? [];
    const shown = limit ? ranges.slice(0, limit) : ranges;

    if (room.closed) return <p className="text-sm text-muted">Not available right now.</p>;
    if (ranges.length === 0) return <p className="text-sm text-muted">No dates taken yet.</p>;

    return (
        <ul aria-label={`Dates not available for ${room.name}`} className="flex flex-wrap gap-1.5">
            {shown.map((r: any) => {
                const last = addDays(r.to, -1);

                return <li key={r.from} className="rounded-sm border border-line bg-white px-2 py-0.5 text-xs whitespace-nowrap text-espresso">{shortDate(r.from)}{last !== r.from && ` to ${shortDate(last)}`}</li>;
            })}
            {limit && ranges.length > limit && <li className="px-1 py-0.5 text-xs text-muted">and {ranges.length - limit} more</li>}
        </ul>
    );
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function monthDays(month: string): (string | null)[] {
    const [y, m] = month.split('-').map(Number);
    const blanks = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const count = new Date(Date.UTC(y, m, 0)).getUTCDate();

    return [...Array(blanks).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
}

export function shiftMonth(month: string, by: number): string {
    const [y, m] = month.split('-').map(Number);

    return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

export const monthLabel = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** One suite's month at a glance, for reading only: booking happens in the panel, with its live check. */
export function MonthGrid({ room, month, checkIn, checkOut }: { room: any; month: string; checkIn?: string; checkOut?: string }) {
    const today = todayInManila();
    const taken = useMemo(() => takenNights(room), [room]);

    return (
        <div role="group" aria-label={`${room.name}, ${monthLabel(month)}`}>
            <div className="grid grid-cols-7 text-center text-[11px] text-muted" aria-hidden>{WEEKDAYS.map((d) => <span key={d} className="py-1">{d}</span>)}</div>
            <div className="grid grid-cols-7 gap-y-0.5 text-center text-sm tabular-nums">
                {monthDays(month).map((date, i) => {
                    if (!date) return <span key={`blank-${i}`} />;
                    const past = date < today;
                    const isTaken = room.closed || taken.has(date);
                    const chosen = !!checkIn && !!checkOut && date >= checkIn && date <= checkOut;

                    return (
                        // Relative, so the hidden "not available" text stays inside the day instead of escaping a sideways-scrolling row.
                        <span key={date} className={cn('relative py-1.5', past ? 'text-muted/40' : isTaken ? 'bg-beige text-muted line-through' : chosen ? 'bg-gold/40 font-medium' : '', date === today && 'font-semibold')}>
                            {Number(date.slice(8))}
                            {!past && isTaken && <span className="sr-only"> not available</span>}
                        </span>
                    );
                })}
            </div>
        </div>
    );
}

/**
 * Three checks stand between a guest and the chat: taken dates cannot be picked here, the server
 * re-reads live inventory before Book Now unlocks, and staff are still refused any overlap when they enter it.
 */
// Written out in full so Tailwind finds both classes.
const PINNED_HIDE = { md: 'max-md:hidden', lg: 'max-lg:hidden' } as const;

export type BookingStatus = { checkIn: string; checkOut: string; state: 'idle' | 'checking' | 'free' | 'taken'; href: string | null; track: () => void };

/** `pinnedButton`: below this width a pinned bar already carries Book Now, so the panel's own button would only repeat it. */
export function BookingPanel({ room, initialIn = '', initialOut = '', guests, onStatus, pinnedButton }: { room: any; initialIn?: string; initialOut?: string; guests?: string; onStatus?: (status: BookingStatus) => void; pinnedButton?: 'md' | 'lg' }) {
    const today = todayInManila();
    const chat = useChatLink();
    const taken = useMemo(() => takenNights(room), [room]);
    const [checkIn, setCheckIn] = useState(initialIn);
    const [checkOut, setCheckOut] = useState(initialOut);
    const [month, setMonth] = useState((initialIn || today).slice(0, 7));
    const [result, setResult] = useState<{ state: 'idle' | 'checking' | 'free' | 'taken'; message?: string }>({ state: 'idle' });
    const [parking, setParking] = useState(false);
    const parkingRate: number | null = room.parking_rate ?? null; // centavos, like room.rate
    const nights = checkIn && checkOut ? Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86400000) : 0;
    const parkingTotal = parking && parkingRate && nights > 0 ? nights * parkingRate : 0;
    const parkingLine = parkingTotal ? `Parking: yes, ${nights} night${nights === 1 ? '' : 's'}.` : '';

    // While choosing check-out, the first taken night is the last possible date: leaving that morning is fine.
    const limit = useMemo(() => {
        if (!checkIn || checkOut) return null;
        const nights = [...taken].filter((n) => n > checkIn).sort();

        return nights[0] ?? null;
    }, [checkIn, checkOut, taken]);

    useEffect(() => {
        if (!checkIn || !checkOut) {
            setResult({ state: 'idle' });
            return;
        }
        const request = new AbortController();
        setResult({ state: 'checking' });
        fetch(`/suites/${room.slug}/check-dates?check_in=${checkIn}&check_out=${checkOut}`, { headers: { Accept: 'application/json' }, signal: request.signal })
            .then((response) => (response.ok ? response.json() : Promise.reject(new Error('check failed'))))
            .then((body) => setResult(body.available ? { state: 'free' } : { state: 'taken', message: body.message }))
            .catch((error) => {
                // If the check cannot run, Book Now stays locked rather than trusting the page.
                if (error.name !== 'AbortError') setResult({ state: 'taken', message: 'We could not check those dates. Please try again.' });
            });

        return () => request.abort();
    }, [checkIn, checkOut, room.slug]);

    // The chat opens only for dates the server has just confirmed free, wherever the button that opens it sits.
    const href = result.state === 'free' && chat ? chatAboutDates(chat, room.name, checkIn, checkOut, guests, parkingLine) : null;
    const track = () => reportBookClick({ kind: 'suite', slug: room.slug, from: checkIn, to: checkOut, guests: Number(guests) > 0 ? Number(guests) : undefined, parking: parkingTotal > 0 ? true : undefined });

    useEffect(() => {
        onStatus?.({ checkIn, checkOut, state: result.state, href, track });
    }, [checkIn, checkOut, result.state, href, parkingTotal]);

    const pick = (date: string) => {
        if (!checkIn || checkOut || date <= checkIn) {
            setCheckIn(date);
            setCheckOut('');
        } else {
            setCheckOut(date);
        }
    };

    if (room.closed) return <p className="text-sm text-muted">{room.name} is not available right now. Please look at our other suites.</p>;

    const choosingOut = !!checkIn && !checkOut;

    return (
        <div>
            <div className="mb-2 flex items-center justify-between">
                <button type="button" aria-label="Previous month" disabled={month <= today.slice(0, 7)} onClick={() => setMonth(shiftMonth(month, -1))} className="flex size-11 items-center justify-center disabled:opacity-30"><ChevronLeft size={18} strokeWidth={1.5} /></button>
                <p className="text-sm font-medium" aria-live="polite">{monthLabel(month)}</p>
                <button type="button" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))} className="flex size-11 items-center justify-center"><ChevronRight size={18} strokeWidth={1.5} /></button>
            </div>
            <div className="grid grid-cols-7 text-center text-xs text-muted" aria-hidden>{WEEKDAYS.map((d) => <span key={d} className="py-1">{d}</span>)}</div>
            <div className="grid grid-cols-7 gap-y-0.5">
                {monthDays(month).map((date, i) => {
                    if (!date) return <span key={`blank-${i}`} />;
                    const isTaken = taken.has(date);
                    const past = date < today;
                    const canLeave = choosingOut && date > checkIn && (!limit || date <= limit);
                    const disabled = past || (choosingOut ? date > checkIn && !canLeave : false) || (isTaken && !canLeave);
                    const chosen = date === checkIn || date === checkOut;
                    const between = !!checkIn && !!checkOut && date > checkIn && date < checkOut;
                    const status = past ? 'past' : isTaken && !canLeave ? 'not available' : 'available';

                    return (
                        <button key={date} type="button" disabled={disabled} aria-pressed={chosen} aria-label={`${shortDate(date)}, ${status}`} onClick={() => pick(date)}
                            className={cn('h-11 text-sm tabular-nums transition-colors', chosen ? 'bg-chocolate font-semibold text-ivory' : between ? 'bg-gold/30' : isTaken && !canLeave ? 'cursor-not-allowed bg-beige text-muted line-through' : past ? 'cursor-not-allowed text-muted/40' : disabled ? 'cursor-not-allowed text-muted/40' : 'hover:bg-gold/30')}>
                            {Number(date.slice(8))}
                        </button>
                    );
                })}
            </div>
            <p className="mt-2 text-xs text-muted">{choosingOut ? 'Now choose your check-out date.' : checkIn && checkOut ? `${shortDate(checkIn)} to ${shortDate(checkOut)}` : 'Choose your check-in date. Crossed-out dates are already taken.'}</p>

            <div className="mt-4" role="status">
                {result.state === 'checking' && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={15} className="animate-spin" aria-hidden /> Checking those dates…</p>}
                {result.state === 'free' && <p className="flex items-center gap-2 text-sm font-medium text-emerald-900"><CalendarCheck size={16} aria-hidden /> Those dates are free right now.</p>}
                {result.state === 'taken' && <p className="flex items-start gap-2 text-sm font-medium text-red-900"><CalendarX size={16} className="mt-0.5 shrink-0" aria-hidden /> {result.message}</p>}
            </div>

            {parkingRate ? (
                <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-line px-3 py-2.5 text-sm">
                    <input type="checkbox" checked={parking} onChange={(e) => setParking(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-chocolate" />
                    <span className="flex-1">
                        <span className="font-medium text-chocolate">Add parking</span> <span className="text-muted">{pesoWhole(parkingRate)} / night</span>
                        {parkingTotal > 0 && <span className="mt-0.5 block text-muted">{nights} night{nights === 1 ? '' : 's'} × {pesoWhole(parkingRate)} = <strong className="font-semibold text-chocolate tabular-nums">{pesoWhole(parkingTotal)}</strong></span>}
                        {parking && nights === 0 && <span className="mt-0.5 block text-muted">Choose your dates to see the parking total.</span>}
                        <span className="mt-0.5 block text-xs text-muted">Subject to space; our staff confirm it in Messenger.</span>
                    </span>
                </label>
            ) : null}

            {href ? (
                <a href={href} target="_blank" rel="noreferrer" aria-label={`Book ${room.name} now on Messenger`} onClick={track} className={cn(linkButton('dark'), 'mt-3 w-full', pinnedButton && PINNED_HIDE[pinnedButton])}>
                    <MessageCircle size={17} strokeWidth={1.5} aria-hidden /> Book Now
                </a>
            ) : (
                <button type="button" disabled className={cn(linkButton('dark'), 'mt-3 w-full cursor-not-allowed opacity-40', pinnedButton && PINNED_HIDE[pinnedButton])}><MessageCircle size={17} strokeWidth={1.5} aria-hidden /> Book Now</button>
            )}
            <p className="mt-3 text-xs leading-relaxed text-muted">Book Now opens a Messenger chat with us. Your dates are reserved only when our staff confirm them there. No payment happens on this website.</p>
        </div>
    );
}

export function BookNow({ room, initialIn, initialOut, guests, small = true, tone = 'dark', className }: { room: any; initialIn?: string; initialOut?: string; guests?: string; small?: boolean; tone?: keyof typeof BUTTON_TONES; className?: string }) {
    const [open, setOpen] = useState(false);

    if (!useChatLink() || room.closed) return null;

    return (
        <>
            <button type="button" aria-label={`Book ${room.name} now: choose your dates`} onClick={() => setOpen(true)} className={cn(linkButton(tone, small), className)}>
                <MessageCircle size={small ? 15 : 17} strokeWidth={1.5} aria-hidden /> Book Now
            </button>
            {open && <Modal open title={`Book ${suiteName(room.name)}`} onClose={() => setOpen(false)}><BookingPanel room={room} initialIn={initialIn} initialOut={initialOut} guests={guests} /></Modal>}
        </>
    );
}

export function roomFacts(room: any): { icon: any; label: string }[] {
    return [
        { icon: Users, label: `Up to ${room.max_guests} guests` },
        { icon: BedDouble, label: room.bedrooms === 0 ? 'Studio' : `${room.bedrooms} bedroom${room.bedrooms > 1 ? 's' : ''}` },
        { icon: Bath, label: `${room.bathrooms} bath${room.bathrooms > 1 ? 's' : ''}` },
        { icon: AirVent, label: `${room.ac_count} AC` },
        ...(room.has_balcony ? [{ icon: Sun, label: 'Balcony' }] : []),
    ];
}

/** The suite's facts, each with its icon. */
export function RoomFacts({ room, className, itemClassName }: { room: any; className?: string; itemClassName?: string }) {
    return (
        <ul className={cn('flex flex-wrap gap-x-4 gap-y-2 text-sm', className)}>
            {roomFacts(room).map(({ icon: Icon, label }) => (
                <li key={label} className={cn('inline-flex items-center gap-1.5', itemClassName)}>
                    <Icon size={16} strokeWidth={1.5} className="shrink-0 text-bronze" aria-hidden /> {label}
                </li>
            ))}
        </ul>
    );
}

/** The posted nightly rate. Staff confirm the final amount for the dates in Messenger. */
export function RoomRate({ room, large, className }: { room: any; large?: boolean; className?: string }) {
    const rate = room.rate;
    if (!rate) return null;
    const low = Math.min(rate.weekday, rate.weekend);

    return (
        <div className={cn('flex flex-wrap items-baseline gap-x-2 gap-y-0.5', className)}>
            {rate.weekday !== rate.weekend && <span className="text-sm text-muted">From</span>}
            <span className={cn('font-semibold text-chocolate', large ? 'text-3xl' : 'text-xl')}>{pesoWhole(low)}</span>
            <span className="text-sm text-muted">/ night</span>
            {rate.weekday !== rate.weekend && (
                <span className="w-full text-xs text-muted">Weekdays {pesoWhole(rate.weekday)} · Weekends {pesoWhole(rate.weekend)}</span>
            )}
        </div>
    );
}

/** The largest crop that hides the white rounded corners baked into the supplied photos. */
export function SuitePhoto({ image, name, className, eager }: { image?: { url: string; alt: string }; name: string; className?: string; eager?: boolean }) {
    if (!image) {
        return (
            <div className={cn('flex items-center justify-center bg-chocolate', className)}>
                <span className="text-2xl font-semibold text-ivory">{suiteName(name)}</span>
            </div>
        );
    }

    return (
        <div className={cn('overflow-hidden bg-espresso', className)}>
            <img src={image.url} alt={image.alt} loading={eager ? 'eager' : 'lazy'} className="size-full scale-110 object-cover transition-transform duration-700 ease-out group-hover:scale-[1.15]" />
        </div>
    );
}

export type SuiteFilters = { location: string; type: string; guests: string; bathrooms: string; balcony: boolean };

const NO_FILTERS: SuiteFilters = { location: '', type: '', guests: '', bathrooms: '', balcony: false };

export function roomMatches(room: any, f: SuiteFilters): boolean {
    return (!f.location || room.location_slug === f.location)
        && (!f.type || room.type_slug === f.type)
        && (!f.guests || room.max_guests >= Number(f.guests))
        && (!f.bathrooms || room.bathrooms >= Number(f.bathrooms))
        && (!f.balcony || !!room.has_balcony);
}

/** Starts from the address, so a menu link or a shared link can open the list already narrowed. Filtering never reloads the page. */
export function useSuiteFilters() {
    const [filters, setFilters] = useState<SuiteFilters>(() => {
        const q = new URLSearchParams(window.location.search);

        return { location: q.get('location') ?? '', type: q.get('type') ?? '', guests: q.get('guests') ?? '', bathrooms: q.get('bathrooms') ?? '', balcony: q.get('balcony') === '1' };
    });

    useEffect(() => {
        const q = new URLSearchParams();
        Object.entries(filters).forEach(([key, value]) => {
            if (value) q.set(key, value === true ? '1' : String(value));
        });
        const search = q.toString();
        window.history.replaceState(window.history.state, '', `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`);
    }, [filters]);

    return {
        filters,
        setFilter: (key: keyof SuiteFilters, value: string | boolean) => setFilters((current) => ({ ...current, [key]: value })),
        clearFilters: () => setFilters(NO_FILTERS),
        active: Object.values(filters).some(Boolean),
    };
}

const FILTER_LABEL = 'flex min-w-0 flex-col gap-1.5 text-xs font-semibold text-chocolate [&>*]:font-normal';

/** The suites' addresses as tabs, so The Loop or Mesaverte is one tap from the list. */
/** `extra` joins the end of the row, such as a Filters button, and wraps along with the tabs. */
export function LocationTabs({ value, onChange, properties, counts, className, extra }: { value: string; onChange: (slug: string) => void; properties: any[]; counts: Record<string, number>; className?: string; extra?: React.ReactNode }) {
    const options = [{ slug: '', name: 'All locations' }, ...properties.filter((p: any) => counts[p.slug])];

    return (
        // Wraps instead of scrolling sideways, so every location is visible without hunting for it.
        <div role="group" aria-label="Location" className={cn('flex flex-wrap gap-2', className)}>
            {options.map((p: any) => {
                const on = value === p.slug;

                return (
                    <button key={p.slug || 'all'} type="button" aria-pressed={on} onClick={() => onChange(p.slug)} className={cn('flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors pointer-coarse:min-h-11', on ? 'border-chocolate bg-chocolate text-ivory' : 'border-line bg-white text-chocolate hover:border-chocolate')}>
                        {p.name}
                        <span className={cn('text-xs font-normal', on ? 'text-gold' : 'text-muted')}>{p.slug ? counts[p.slug] : counts['']}</span>
                    </button>
                );
            })}
            {extra}
        </div>
    );
}

export function SuiteFilterPanel({ stay, filters, setFilter, types, className }: { stay: ReturnType<typeof useStayDates>; filters: SuiteFilters; setFilter: (key: keyof SuiteFilters, value: string | boolean) => void; types: any[]; className?: string }) {
    return (
        <div className={cn('grid grid-cols-2 items-end gap-x-3 gap-y-4 rounded-xl border border-line bg-white p-4 sm:flex sm:flex-wrap sm:gap-x-5 sm:p-5', className)}>
            <DateFilter stay={stay} bare />
            <label className={FILTER_LABEL}>Type
                <Select className="w-full sm:w-auto sm:min-w-36" placeholder="Any" options={types.map((t: any) => ({ value: t.slug, label: t.name }))} value={filters.type} onChange={(e) => setFilter('type', e.target.value)} />
            </label>
            <label className={FILTER_LABEL}>Guests
                <Input type="number" min={1} max={20} inputMode="numeric" className="w-full sm:w-20" value={filters.guests} onChange={(e) => setFilter('guests', e.target.value)} />
            </label>
            <label className={FILTER_LABEL}>Bathrooms
                <Select className="w-full sm:w-auto sm:min-w-24" placeholder="Any" options={[{ value: 1, label: '1+' }, { value: 2, label: '2+' }]} value={filters.bathrooms} onChange={(e) => setFilter('bathrooms', e.target.value)} />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={filters.balcony} onChange={(e) => setFilter('balcony', e.target.checked)} /> Balcony</label>
        </div>
    );
}

const SWIPE_PHOTO_PX = 40;

function PhotoViewer({ images, name }: { images: { url: string; alt: string }[]; name: string }) {
    const [index, setIndex] = useState(0);
    const touchStart = useRef<number | null>(null);
    const many = images.length > 1;
    const step = (by: number) => setIndex((current) => (current + by + images.length) % images.length);

    if (images.length === 0) return <SuitePhoto name={name} className="aspect-[3/2]" />;

    return (
        <div>
            <div
                className="relative"
                onTouchStart={(e) => { touchStart.current = e.touches[0].clientX; }}
                onTouchEnd={(e) => {
                    if (touchStart.current === null) return;
                    const moved = e.changedTouches[0].clientX - touchStart.current;
                    touchStart.current = null;
                    if (many && Math.abs(moved) > SWIPE_PHOTO_PX) step(moved < 0 ? 1 : -1);
                }}
            >
                <SuitePhoto key={images[index].url} image={images[index]} name={name} eager className="aspect-[3/2] rounded-xl" />
                {many && (
                    <>
                        <button type="button" onClick={() => step(-1)} aria-label="Previous photo" className="absolute top-1/2 left-2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-chocolate/70 text-ivory transition-colors hover:bg-chocolate"><ChevronLeft size={22} strokeWidth={1.5} aria-hidden /></button>
                        <button type="button" onClick={() => step(1)} aria-label="Next photo" className="absolute top-1/2 right-2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-chocolate/70 text-ivory transition-colors hover:bg-chocolate"><ChevronRight size={22} strokeWidth={1.5} aria-hidden /></button>
                        <p className="absolute right-2 bottom-2 rounded-full bg-chocolate/70 px-2.5 py-0.5 text-xs text-ivory" aria-live="polite">{index + 1} of {images.length}</p>
                    </>
                )}
            </div>
            {many && (
                <ul className="mt-2 flex gap-2 overflow-x-auto pb-1">
                    {images.map((image, n) => (
                        <li key={image.url} className="shrink-0">
                            <button type="button" onClick={() => setIndex(n)} aria-label={`Show photo ${n + 1}: ${image.alt}`} aria-current={n === index ? 'true' : undefined} className={cn('block w-20 overflow-hidden border-2 transition-opacity', n === index ? 'border-gold-dark' : 'border-transparent opacity-70 hover:opacity-100')}>
                                <SuitePhoto image={image} name={name} className="aspect-[4/3]" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

/**
 * The bar a booking site keeps pinned under a listing on a phone: the price, the dates chosen so far, and Book Now.
 * Book Now opens the chat once the panel has confirmed the dates are free; until then it brings the calendar into view.
 */
export function PinnedBook({ room, status, onChoose, className }: { room: any; status: BookingStatus | null; onChoose: () => void; className?: string }) {
    const low = room.rate ? Math.min(room.rate.weekday, room.rate.weekend) : null;
    const dated = !!status?.checkIn && !!status?.checkOut;

    return (
        <div className={cn('flex items-center justify-between gap-3 bg-white', className)}>
            <div className="min-w-0 leading-tight">
                {low !== null && <p className="truncate"><span className="text-base font-semibold">{pesoWhole(low)}</span> <span className="text-sm text-muted">/ night</span></p>}
                <button type="button" onClick={onChoose} className="max-w-full truncate text-xs font-medium underline underline-offset-2 pointer-coarse:min-h-8">
                    {dated ? `${shortDate(status!.checkIn)} – ${shortDate(status!.checkOut)}` : 'Choose your dates'}
                </button>
                {status?.state === 'taken' && <p className="truncate text-xs text-red-900">Not free, please change dates</p>}
            </div>
            {status?.href ? (
                <a href={status.href} target="_blank" rel="noreferrer" aria-label={`Book ${room.name} now on Messenger`} onClick={status.track} className={cn(linkButton('dark', true), 'shrink-0')}>
                    <MessageCircle size={15} strokeWidth={1.5} aria-hidden /> Book Now
                </a>
            ) : (
                <button type="button" onClick={onChoose} disabled={status?.state === 'checking'} className={cn(linkButton('dark', true), 'shrink-0 disabled:opacity-60')}>
                    {status?.state === 'checking' ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <MessageCircle size={15} strokeWidth={1.5} aria-hidden />} Book Now
                </button>
            )}
        </div>
    );
}

/** Everything about a suite, without leaving the list. */
function SuiteDetails({ room, checkIn, checkOut, guests, onClose }: { room: any; checkIn?: string; checkOut?: string; guests?: string; onClose: () => void }) {
    const { policy } = usePage<any>().props as any;
    const chat = useChatLink();
    const [status, setStatus] = useState<BookingStatus | null>(null);
    const panel = useRef<HTMLElement>(null);

    // On a phone the booking panel sits below the photos and details, so its calendar is brought into view on demand.
    const toPanel = () => {
        const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        panel.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    };

    const footer = chat && !room.closed && (
        // Pinned under the details: the price and Book Now never scroll away. From tablet width the panel sits beside the details instead.
        <PinnedBook room={room} status={status} onChoose={toPanel} className="border-t border-line/70 px-5 py-3 md:hidden" />
    );

    return (
        <Modal open wide title={suiteName(room.name)} onClose={onClose} footer={footer}>
            <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_20rem]">
                <div className="min-w-0 space-y-5">
                    <PhotoViewer images={room.images ?? []} name={room.name} />
                    <div>
                        <Eyebrow className="mb-1">{room.location}</Eyebrow>
                        {room.description && <p className="text-base leading-relaxed">{room.description}</p>}
                    </div>
                    <RoomRate room={room} />
                    <RoomFacts room={room} className="gap-x-5 border-y border-line py-3" />
                    {room.inclusions && (
                        <section>
                            <h3 className="mb-1 text-base font-semibold">Beds and inclusions</h3>
                            <p className="text-sm leading-relaxed whitespace-pre-line text-muted">{room.inclusions}</p>
                        </section>
                    )}
                    {room.amenities?.length > 0 && (
                        <section>
                            <h3 className="mb-2 text-base font-semibold">Amenities</h3>
                            <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                                {room.amenities.map((name: string) => <li key={name} className="flex items-center gap-2"><AmenityIcon name={name} size={18} className="shrink-0 text-bronze" /> {name}</li>)}
                            </ul>
                        </section>
                    )}
                    {policy && (
                        <section>
                            <h3 className="mb-1 text-base font-semibold">Check-in</h3>
                            <p className="text-sm leading-relaxed text-muted">Standard check-in: {time12(policy.standard_check_in)}{policy.standard_check_out ? ` · Check-out: ${time12(policy.standard_check_out)}` : ''}. Need to arrive earlier? Please ask us.</p>
                            {room.policies && <p className="mt-1 text-sm whitespace-pre-line text-muted">{room.policies}</p>}
                        </section>
                    )}
                </div>
                <aside ref={panel} className="min-w-0 scroll-mt-2 md:sticky md:top-0 md:self-start">
                    <div className="rounded-xl border border-line bg-ivory/40 p-4">
                        <h3 className="mb-2 text-lg font-semibold">Check dates and book</h3>
                        <BookingPanel room={room} initialIn={checkIn} initialOut={checkOut} guests={guests} onStatus={setStatus} pinnedButton={footer ? 'md' : undefined} />
                    </div>
                </aside>
            </div>
        </Modal>
    );
}

export function RoomCard({ room, feature, checkIn, checkOut, guests }: { room: any; feature?: boolean; checkIn?: string; checkOut?: string; guests?: string }) {
    const [viewing, setViewing] = useState(false);

    return (
        <article className={cn('group flex flex-1 flex-col', feature && 'lg:grid lg:grid-cols-12 lg:items-center lg:gap-14')}>
            <button type="button" onClick={() => setViewing(true)} aria-label={`See ${room.name} photos and details`} className={cn('block w-full text-left', feature && 'lg:col-span-8')}>
                <SuitePhoto image={room.images?.[0]} name={room.name} className={cn('rounded-xl', feature ? 'aspect-[3/2] lg:aspect-[16/9]' : 'aspect-[3/2]')} />
            </button>
            <div className={cn('flex flex-1 flex-col pt-4', feature && 'lg:col-span-4 lg:pt-0')}>
                <Eyebrow className="mb-0.5">{room.location}</Eyebrow>
                <h3 className={cn('font-semibold tracking-tight', feature ? 'text-2xl sm:text-3xl' : 'text-lg')}>
                    <button type="button" onClick={() => setViewing(true)} className="text-left transition-colors hover:text-bronze pointer-coarse:py-1">{suiteName(room.name)}</button>
                </h3>
                {/* The whole description is one tap away in View room, so the list stays short. */}
                {room.description && <p className={cn('mt-1.5 text-muted', feature ? 'text-base leading-relaxed' : 'line-clamp-2 text-sm leading-relaxed')}>{room.description}</p>}
                <RoomFacts room={room} className="mt-3 text-muted" />
                <RoomRate room={room} className="mt-3 border-t border-line pt-3" />
                <div className="mt-auto flex flex-wrap items-center gap-x-6 gap-y-2 pt-4">
                    <BookNow key={`${checkIn}-${checkOut}`} room={room} initialIn={checkIn} initialOut={checkOut} guests={guests} />
                    <button type="button" onClick={() => setViewing(true)} aria-label={`View ${room.name} room`} className="inline-flex items-center gap-1.5 text-[0.9375rem] font-semibold underline underline-offset-4 transition-colors hover:text-bronze pointer-coarse:min-h-11">
                        View room <ArrowRight size={14} strokeWidth={1.5} aria-hidden />
                    </button>
                </div>
            </div>
            {viewing && <SuiteDetails room={room} checkIn={checkIn} checkOut={checkOut} guests={guests} onClose={() => setViewing(false)} />}
        </article>
    );
}
