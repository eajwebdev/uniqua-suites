import { Link, router, usePage } from '@inertiajs/react';
import { Ban, BedDouble, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, GanttChart, List, LogIn, LogOut, Plus, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import DeskSheet, { DeskAction, deskLabel } from '@/components/DeskSheet';
import { openNewBooking } from '@/components/NewBooking';
import { buttonClass, cn, confirmDialog, Empty, Input, Modal, Select, StatusChip } from '@/components/ui';
import { addDays, barStyle, blockLabel, CHANNEL, channelOf, dayName, daysBetween, HOUSEKEEPING_DOT, occupies, STATUS, weekday } from '@/lib/calendar';
import { dateOnly, humanize, shortDate } from '@/lib/format';

const VIEWS = [['day', 'Day', CalendarDays], ['timeline', 'Timeline', GanttChart], ['rooms', 'Rooms', List]] as const;
type View = (typeof VIEWS)[number][0];

const VIEW_KEY = 'uniqa.calendar.phoneView';
const WEEK_KEY = 'uniqa.calendar.phoneWeek';
const DAY_KEY = 'uniqa.calendar.day';
const CELL = 44;

// Only conveniences: private windows can refuse storage, and the calendar then opens on its defaults.
function read(store: 'localStorage' | 'sessionStorage', key: string): string | null {
    try {
        return window[store].getItem(key);
    } catch {
        return null;
    }
}
function write(store: 'localStorage' | 'sessionStorage', key: string, value: string) {
    try {
        window[store].setItem(key, value);
    } catch {
        // See above.
    }
}

/** The day last looked at, so coming back from a booking lands where you left. Forgotten when the date rolls over. */
function storedDay(today: string): string | null {
    const [savedOn, day] = (read('sessionStorage', DAY_KEY) ?? '').split('|');
    return savedOn === today && day ? day : null;
}

const iconButton = 'flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors active:bg-beige disabled:opacity-50';
const keyOf = (e: any) => `${e.kind}-${e.id}-${e.room_id}`;
const byStart = (a: any, b: any) => a.start.localeCompare(b.start);

function stayText(e: any, camera: boolean) {
    const n = daysBetween(e.start, e.end);
    const unit = camera ? 'day' : 'night';
    const dates = e.start === e.end ? shortDate(e.start) : `${shortDate(e.start)} to ${shortDate(e.end)}`;
    return `${dates}${n > 0 ? ` · ${n} ${unit}${n === 1 ? '' : 's'}` : ''}`;
}

/** One stay or block as a full-width row, big enough for a thumb. */
function StayRow({ e, title, camera, chip, action, onBlock }: { e: any; title: ReactNode; camera: boolean; chip?: ReactNode; action?: ReactNode; onBlock: (e: any) => void }) {
    const frame = 'flex min-h-14 w-full min-w-0 items-center gap-3 px-3 py-2 text-left active:bg-ivory';
    const swatch = e.kind === 'block' || e.kind === 'tentative' ? STATUS[e.kind].swatch : channelOf(e).swatch;
    const body = (
        <>
            <span className={cn('h-9 w-1.5 shrink-0 rounded-full', swatch)} aria-hidden />
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium break-words">{title}</span>
                <span className="block text-xs text-muted">{stayText(e, camera)}</span>
                <span className="block text-xs text-muted">{e.kind === 'block' ? blockLabel(e) : e.source}</span>
                {action && chip && <span className="mt-1 block">{chip}</span>}
            </span>
            {!action && (chip ?? (e.kind !== 'block' && <StatusChip value={e.kind} label={STATUS[e.kind]?.label} />))}
            {!action && <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden />}
        </>
    );
    if (e.kind === 'block') return <button type="button" className={frame} onClick={() => onBlock(e)}>{body}</button>;
    const link = <Link href={`/admin/bookings/${e.id}`} className={frame}>{body}</Link>;

    return action ? <div className="flex items-center pr-3">{link}{action}</div> : link;
}

function Group({ id, title, count, children }: { id: string; title: string; count: number; children: ReactNode }) {
    if (count === 0) return null;
    return (
        <section id={id} aria-label={title} className="scroll-mt-44">
            <h3 className="mb-1.5 text-sm font-semibold">{title} <span className="font-normal text-muted">{count}</span></h3>
            <ul className="divide-y divide-line/70 overflow-hidden rounded-xl border border-line/80 bg-white shadow-xs">{children}</ul>
        </section>
    );
}

/**
 * The booking calendar on a phone. Pick a day to see who arrives, leaves, stays and which rooms are free;
 * or drag the timeline; or read room by room. Larger screens keep their own layout in Calendar.tsx.
 */
export default function PhoneCalendar({ month, label, prev, next, dates, today, property, properties, rooms, items, departures, overdue, counts, summary, term, setTerm, hidden, setHidden, refreshing, onRefresh, go, canCreate }: any) {
    const { category } = usePage<any>().props as any;
    const camera = category === 'cameras';
    const words = camera
        ? { arriving: 'Pick up', leaving: 'Return', staying: 'Out', overdue: 'Not yet returned', rooms: 'Cameras' }
        : { arriving: 'Arriving', leaving: 'Leaving', staying: 'Staying', overdue: 'Not yet checked out', rooms: 'Rooms' };

    const [view, setViewState] = useState<View>(() => VIEWS.find(([v]) => v === read('localStorage', VIEW_KEY))?.[0] ?? 'day');
    const [weekOnly, setWeekOnlyState] = useState(() => read('localStorage', WEEK_KEY) === '1');
    const [day, setDayState] = useState<string>(() => {
        const saved = storedDay(today);
        return saved?.startsWith(month) ? saved : today.startsWith(month) ? today : `${month}-01`;
    });
    const [searching, setSearching] = useState(false);
    const [filtering, setFiltering] = useState(false);
    const [peek, setPeek] = useState<any>(null);
    const [desk, setDesk] = useState<{ stay: any; action: DeskAction } | null>(null);
    const scroller = useRef<HTMLDivElement>(null);

    const setView = (v: View) => {
        setViewState(v);
        window.scrollTo(0, 0);
        write('localStorage', VIEW_KEY, v);
    };
    const setWeekOnly = (v: boolean) => {
        setWeekOnlyState(v);
        write('localStorage', WEEK_KEY, v ? '1' : '0');
    };
    const setDay = (date: string) => {
        write('sessionStorage', DAY_KEY, `${today}|${date}`);
        if (date.startsWith(month)) setDayState(date);
        else go({ month: date.slice(0, 7) });
    };

    const q = term.trim().toLowerCase();

    // Open the timeline on the chosen day, with the day before it in view for context.
    useEffect(() => {
        if (scroller.current) scroller.current.scrollLeft = Math.max(0, (Number(day.slice(8, 10)) - 2) * CELL);
    }, [view, q === '', day]);

    const roomName = useMemo(() => Object.fromEntries(rooms.map((r: any) => [r.id, r.name])), [rooms]);
    const shown = (e: any) => !hidden.includes(e.kind);
    // Guests leaving on the 1st only ever slept in the month before, so they come separately.
    const all = useMemo(() => [...items, ...departures], [items, departures]);

    // Inquiries do not reserve a room. Everything else does.
    const freeByDate = useMemo(() => Object.fromEntries(dates.map(({ date }: any) => {
        const on = items.filter((e: any) => e.kind !== 'inquiry' && occupies(e, date));
        const held = new Set(on.map((e: any) => e.room_id));
        const closed = new Set(on.filter((e: any) => e.kind === 'block').map((e: any) => e.room_id));
        return [date, { free: rooms.length - held.size, closed: rooms.length > 0 && closed.size === rooms.length }];
    })), [dates, items, rooms]);

    const agenda = useMemo(() => {
        const order = new Map(rooms.map((r: any, i: number) => [r.id, i]));
        const inRoomOrder = (a: any, b: any) => Number(order.get(a.room_id)) - Number(order.get(b.room_id));
        const stays = all.filter((e: any) => e.kind !== 'block').sort(inRoomOrder);
        const holding = all.filter((e: any) => e.kind !== 'inquiry');
        return {
            leaving: stays.filter((e: any) => e.end === day && e.kind !== 'inquiry'),
            arriving: stays.filter((e: any) => e.start === day),
            staying: stays.filter((e: any) => e.start < day && e.end > day),
            blocked: all.filter((e: any) => e.kind === 'block' && occupies(e, day)).sort(inRoomOrder),
            free: rooms.filter((r: any) => !holding.some((e: any) => e.room_id === r.id && occupies(e, day))).map((r: any) => ({
                ...r,
                until: holding.filter((e: any) => e.room_id === r.id && e.start > day).sort(byStart)[0]?.start ?? null,
            })),
        };
    }, [all, rooms, day]);

    const results = q ? all.filter((e: any) => e.kind !== 'block' && shown(e) && `${e.guest} ${e.reference}`.toLowerCase().includes(q)).sort(byStart) : [];
    const roomState = (id: number) => rooms.find((r: any) => r.id === id)?.housekeeping;
    // Cleaning status is about right now, so it only means something on today's page.
    const notReady = (id: number) => day === today && !camera && !!roomState(id) && roomState(id) !== 'ready';
    // Check-in from the arrival date; check-out from the day it is due. Anything earlier is done from the stay's details or the booking.
    const dueAction = (e: any): DeskAction | null => {
        if (!canCreate) return null;
        if (e.kind === 'confirmed' && e.start <= today && e.end >= today) return 'in';
        return e.kind === 'checked_in' && e.end <= today ? 'out' : null;
    };
    // The guest is still there, so this comes first on today's page whatever month they arrived in.
    const late = day === today ? overdue.filter(shown).sort(byStart) : [];
    const agendaRow = (key: string, e: any) => {
        const due = day === today ? dueAction(e) : null;
       return (
            <li key={keyOf(e)}>
                <StayRow e={e} camera={camera} onBlock={setPeek} title={<>{roomName[e.room_id]} <span className="font-normal">· {e.guest}</span></>}
                    chip={e.kind === 'confirmed' && e.start <= today && key !== 'leaving' && notReady(e.room_id) ? <StatusChip value={roomState(e.room_id)} /> : undefined}
                    action={due && <button type="button" aria-label={`${deskLabel(due, camera)}, ${e.guest}, ${roomName[e.room_id]}`} className={cn(buttonClass(due === 'in' ? 'primary' : 'secondary', true), 'shrink-0')} onClick={() => setDesk({ stay: e, action: due })}>{deskLabel(due, camera)}</button>} />
            </li>
        );
    };
    const filtersOn = hidden.length + (property ? 1 : 0);

    const tiles = [
        ['leaving', words.leaving, agenda.leaving.filter(shown).length, LogOut],
        ['arriving', words.arriving, agenda.arriving.filter(shown).length, LogIn],
        ['staying', words.staying, agenda.staying.filter(shown).length, BedDouble],
        ['free', 'Free', agenda.free.length, Plus],
    ] as const;

    const weekStart = addDays(day, -weekday(day));
    const gridDates = weekOnly ? dates.filter((d: any) => d.date >= weekStart && d.date <= addDays(weekStart, 6)) : dates;
    const gridLead = weekday(gridDates[0].date);

    // A guest can leave early, so the details offer check-out as soon as they are in.
    const peekAction: DeskAction | null = peek && (dueAction(peek) ?? (canCreate && peek.kind === 'checked_in' ? 'out' : null));

    async function release(e: any) {
        setPeek(null);
        if (await confirmDialog({ title: 'Release this hold?', message: `${roomName[e.room_id]}, ${dateOnly(e.start)} to ${dateOnly(e.end)}. The dates become free until you enter the real booking, so enter it right away.`, confirmLabel: 'Release hold', danger: true })) {
            router.post(`/admin/blocks/${e.id}/release`, {}, { preserveScroll: true });
        }
    }

    return (
        <div className="md:hidden">
            {/* Month, search and filters stay in reach however far the list is scrolled */}
            <div className="sticky top-14 z-20 -mx-4 mb-3 border-b border-line/70 bg-ivory px-2 py-2 sm:-mx-6 sm:px-4">
                <div className="mb-2 flex items-center">
                    <button type="button" aria-label="Previous month" className={iconButton} onClick={() => go({ month: prev })}><ChevronLeft size={20} aria-hidden /></button>
                    <h2 aria-label={label} className="min-w-[4.75rem] text-center text-base font-semibold tracking-tight whitespace-nowrap">{label.replace(/^(\w{3})\w*/, '$1')}</h2>
                    <button type="button" aria-label="Next month" className={iconButton} onClick={() => go({ month: next })}><ChevronRight size={20} aria-hidden /></button>
                    <div className="ml-auto flex">
                        <button type="button" aria-label={searching ? 'Close search' : 'Find a guest'} aria-expanded={searching} className={iconButton} onClick={() => { if (searching) setTerm(''); setSearching(!searching); window.scrollTo(0, 0); }}>{searching ? <X size={19} aria-hidden /> : <Search size={19} aria-hidden />}</button>
                        <button type="button" aria-label={filtersOn ? `Filters, ${filtersOn} on` : 'Filters'} className={cn(iconButton, 'relative')} onClick={() => setFiltering(true)}>
                            <SlidersHorizontal size={19} aria-hidden />
                            {filtersOn > 0 && <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-chocolate text-[10px] font-semibold text-ivory" aria-hidden>{filtersOn}</span>}
                        </button>
                        {canCreate && (
                            <button type="button" aria-label="New booking" className={cn(buttonClass('primary'), 'mr-2 ml-1 max-[359px]:mr-0 max-[359px]:px-3')} onClick={() => openNewBooking(view === 'day' && !q && day >= today ? { check_in: day } : {})}>
                                <Plus size={17} aria-hidden /> <span className="max-[359px]:hidden">New</span>
                            </button>
                        )}
                    </div>
                </div>
                {searching ? (
                    <label className="relative mx-2 block">
                        <span className="sr-only">Find a guest or booking in {label}</span>
                        <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden />
                        <Input type="search" autoFocus placeholder={`Guest or booking in ${label.split(' ')[0]}`} className="w-full pl-9" value={term} onChange={(e) => setTerm(e.target.value)} />
                    </label>
                ) : (
                    <div className="mx-2 flex gap-2">
                        <div role="group" aria-label="View" className="grid flex-1 grid-cols-3 rounded-lg border border-line bg-white p-0.5 shadow-xs">
                            {VIEWS.map(([v, name, Icon]) => (
                                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn('flex min-h-10 items-center justify-center gap-1.5 rounded-md text-sm font-medium', view === v ? 'bg-chocolate text-ivory' : 'text-muted')}>
                                    <Icon size={15} className="max-[374px]:hidden" aria-hidden /> {v === 'rooms' ? words.rooms : name}
                                </button>
                            ))}
                        </div>
                        {day !== today && <button type="button" className={cn(buttonClass('secondary'), 'max-[374px]:px-2')} onClick={() => setDay(today)}>Today</button>}
                    </div>
                )}
            </div>

            {q ? (
                <section aria-label="Search results">
                    <p aria-live="polite" className="mb-2 text-sm text-muted">{results.length} {results.length === 1 ? 'stay' : 'stays'} in {label}</p>
                    {results.length === 0 ? <Empty>No guest matches in {label}. Try another month.</Empty> : (
                        <ul className="divide-y divide-line/70 overflow-hidden rounded-xl border border-line/80 bg-white shadow-xs">
                            {results.map((e: any) => <li key={keyOf(e)}><StayRow e={e} camera={camera} title={<>{e.guest} <span className="font-normal text-muted">· {roomName[e.room_id]}</span></>} onBlock={setPeek} /></li>)}
                        </ul>
                    )}
                </section>
            ) : view === 'day' ? (
                <>
                    <div className="rounded-xl border border-line/80 bg-white px-1.5 pt-2 shadow-xs">
                        <div className="grid grid-cols-7 text-center text-[11px] text-muted" aria-hidden>
                            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((w) => <span key={w}>{w}</span>)}
                        </div>
                        <div className="mt-1 grid grid-cols-7 gap-0.5">
                            {Array.from({ length: gridLead }, (_, i) => <span key={`lead${i}`} />)}
                            {gridDates.map((d: any) => {
                                const { free, closed } = freeByDate[d.date];
                                const chosen = d.date === day;
                                const past = d.date < today;
                                return (
                                    <button key={d.date} type="button" aria-pressed={chosen} aria-current={d.date === today ? 'date' : undefined} aria-label={`${dayName(d.date)}, ${closed ? 'closed' : `${free} of ${rooms.length} free`}`} onClick={() => setDay(d.date)}
                                        className={cn('flex min-h-12 flex-col items-center justify-center rounded-lg leading-tight transition-colors', chosen ? 'bg-chocolate text-ivory' : d.date === today ? 'bg-emerald-50 ring-1 ring-emerald-400 ring-inset' : d.weekend && 'bg-beige/40')}>
                                        <span className={cn('text-[0.9375rem] tabular-nums', (chosen || d.date === today) && 'font-semibold', past && !chosen && 'text-muted')}>{d.day}</span>
                                        <span className={cn('text-[10px]', chosen ? 'text-beige' : past ? 'text-muted' : closed || free === 0 ? 'text-red-800' : 'text-emerald-800')}>{closed ? 'Closed' : free === 0 ? 'Full' : `${free} free`}</span>
                                    </button>
                                );
                            })}
                        </div>
                        <button type="button" onClick={() => setWeekOnly(!weekOnly)} aria-expanded={!weekOnly} className="flex min-h-11 w-full items-center justify-center gap-1 text-xs font-medium text-muted">
                            {weekOnly ? <><ChevronDown size={15} aria-hidden /> Show whole month</> : <><ChevronUp size={15} aria-hidden /> Show one week</>}
                        </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                        <button type="button" aria-label="Previous day" className={iconButton} onClick={() => setDay(addDays(day, -1))}><ChevronLeft size={20} aria-hidden /></button>
                        <h2 aria-live="polite" className="text-lg font-semibold tracking-tight">{day === today && <span className="text-emerald-800">Today, </span>}{dayName(day)}</h2>
                        <button type="button" aria-label="Next day" className={iconButton} onClick={() => setDay(addDays(day, 1))}><ChevronRight size={20} aria-hidden /></button>
                    </div>

                    <div className="mt-1 mb-4 grid grid-cols-4 gap-2">
                        {tiles.map(([key, name, count, Icon]) => (
                            <button key={key} type="button" disabled={count === 0} onClick={() => document.getElementById(`day-${key}`)?.scrollIntoView({ behavior: 'smooth' })} className="flex min-h-14 flex-col items-center justify-center rounded-xl border border-line/80 bg-white shadow-xs disabled:opacity-60">
                                <span className={cn('flex items-center gap-1 text-lg leading-tight font-semibold tabular-nums', key === 'free' && count > 0 && 'text-emerald-800')}>{key !== 'free' && <Icon size={14} className="text-muted" aria-hidden />}{count}</span>
                                <span className="text-xs text-muted">{name}</span>
                            </button>
                        ))}
                    </div>

                    <div className="space-y-4">
                        <Group id="day-overdue" title={words.overdue} count={late.length}>{late.map((e: any) => agendaRow('overdue', e))}</Group>
                        {(['leaving', 'arriving', 'staying'] as const).map((key) => {
                            const list = agenda[key].filter(shown);
                            return (
                                <Group key={key} id={`day-${key}`} title={words[key]} count={list.length}>
                                    {list.map((e: any) => agendaRow(key, e))}
                                </Group>
                            );
                        })}
                        <Group id="day-free" title="Free" count={agenda.free.length}>
                            {agenda.free.map((r: any) => (
                                <li key={r.id} className="flex min-h-14 items-center gap-3 px-3 py-2">
                                    <span className="h-9 w-1.5 shrink-0 rounded-full border border-emerald-300 bg-emerald-100" aria-hidden />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-medium">{r.name}</span>
                                        <span className="flex items-center gap-1.5 text-xs text-muted">
                                            {notReady(r.id) && <span className={cn('size-2 shrink-0 rounded-full', HOUSEKEEPING_DOT[r.housekeeping] ?? 'bg-muted')} aria-hidden />}
                                            {notReady(r.id) && `${humanize(r.housekeeping)} · `}{late.some((e: any) => e.room_id === r.id) ? 'Guest still checked in · ' : ''}{r.until ? `Free until ${shortDate(r.until)}` : day === dates[dates.length - 1].date ? (camera ? 'Free this day' : 'Free this night') : 'Free the rest of the month'}
                                        </span>
                                    </span>
                                    {canCreate && day >= today && <button type="button" aria-label={`New booking, ${r.name}, ${dayName(day)}`} className={buttonClass('secondary', true)} onClick={() => openNewBooking({ room_id: r.id, check_in: day })}><Plus size={14} aria-hidden /> Book</button>}
                                </li>
                            ))}
                        </Group>
                        <Group id="day-blocked" title="Closed or blocked" count={agenda.blocked.filter(shown).length}>
                            {agenda.blocked.filter(shown).map((e: any) => <li key={keyOf(e)}><StayRow e={e} camera={camera} title={roomName[e.room_id]} onBlock={setPeek} /></li>)}
                        </Group>
                        {rooms.length === 0 && <Empty>No {words.rooms.toLowerCase()} to show.</Empty>}
                    </div>
                </>
            ) : view === 'timeline' ? (
                <>
                    <p className="mb-2 text-xs text-muted">Swipe sideways to move through {label.split(' ')[0]}. Tap a stay for its details{canCreate ? ', or an empty day to book it' : ''}.</p>
                    <div ref={scroller} className="isolate max-h-[calc(100dvh-14rem)] min-h-72 overflow-auto overscroll-x-contain rounded-xl border border-line/80 bg-white shadow-xs">
                        <div style={{ width: `${84 + dates.length * CELL}px` }}>
                            <div className="sticky top-0 z-20 flex border-b border-line bg-ivory text-xs">
                                <div className="sticky left-0 z-10 flex w-[84px] shrink-0 items-center border-r border-line bg-ivory px-2 font-medium">{words.rooms}</div>
                                {dates.map((d: any) => (
                                    <div key={d.date} style={{ width: CELL }} className={cn('flex shrink-0 flex-col items-center py-1', d.weekend && 'bg-beige/60', d.date === today && 'bg-emerald-50')}>
                                        <span className="text-[10px] text-muted">{d.weekday}</span>
                                        <span className={cn('flex size-6 items-center justify-center rounded-full tabular-nums', d.date === today && 'bg-emerald-200 font-semibold text-emerald-950 ring-1 ring-emerald-400')}>{d.day}</span>
                                    </div>
                                ))}
                            </div>
                            {rooms.map((room: any) => (
                                <div key={room.id} className="flex border-b border-line/70 last:border-b-0">
                                    <div className="sticky left-0 z-10 flex w-[84px] shrink-0 items-center gap-1.5 border-r border-line bg-white px-2 text-xs font-medium">
                                        <span className={cn('size-2 shrink-0 rounded-full', HOUSEKEEPING_DOT[room.housekeeping] ?? 'bg-muted')} aria-hidden />
                                        <span className="min-w-0 leading-tight break-words">{room.name}<span className="sr-only">, {humanize(room.housekeeping)}</span></span>
                                    </div>
                                    <div className="relative">
                                        <div className="absolute inset-0 flex">
                                            {dates.map((d: any) => {
                                                const cell = cn('shrink-0 border-l border-line/40', d.weekend && 'bg-beige/40', d.date === today && 'bg-emerald-50');
                                                return canCreate && d.date >= today
                                                    ? <button key={d.date} type="button" style={{ width: CELL }} aria-label={`New booking, ${room.name}, ${dayName(d.date)}`} onClick={() => openNewBooking({ room_id: room.id, check_in: d.date })} className={cn('active:bg-gold/30', cell)} />
                                                    : <div key={d.date} style={{ width: CELL }} className={cell} />;
                                            })}
                                        </div>
                                        <div className="pointer-events-none relative grid min-h-13 content-center gap-y-0.5 py-1" style={{ gridTemplateColumns: `repeat(${dates.length}, ${CELL}px)` }}>
                                            {items.filter((e: any) => e.room_id === room.id && shown(e)).sort(byStart).map((e: any) => {
                                                const from = e.start < dates[0].date ? 1 : Number(e.start.slice(8, 10));
                                                const to = e.end > dates[dates.length - 1].date ? dates.length + 1 : Number(e.end.slice(8, 10));
                                                const name = e.kind === 'block' ? blockLabel(e) : e.guest;
                                                return (
                                                    <button key={keyOf(e)} type="button" onClick={() => setPeek(e)} aria-label={`${room.name}: ${name}, ${STATUS[e.kind].label}, ${dateOnly(e.start)} to ${dateOnly(e.end)}`} style={{ gridColumn: `${from} / ${Math.max(to, from + 1)}` }}
                                                        className={cn('pointer-events-auto mx-0.5 flex min-h-11 items-center overflow-clip rounded-md px-1.5 text-left text-[11px] leading-tight shadow-xs', barStyle(e))}>
                                                        {/* Stays in view while a long bar is scrolled past the room names */}
                                                        <span className="sticky left-[92px] truncate">{name}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </>
            ) : (
                <div className="space-y-3">
                    {rooms.map((room: any) => {
                        const stays = items.filter((e: any) => e.room_id === room.id && shown(e)).sort(byStart);
                        const earlier = stays.filter((e: any) => e.end < today);
                        const current = stays.filter((e: any) => e.end >= today);
                        const row = (e: any) => <li key={keyOf(e)}><StayRow e={e} camera={camera} title={e.kind === 'block' ? (e.block_kind === 'closure' ? 'Closed' : 'Blocked') : e.guest} onBlock={setPeek} /></li>;
                        return (
                            <section key={room.id} aria-label={room.name} className="overflow-hidden rounded-xl border border-line/80 bg-white shadow-xs">
                                <div className="flex items-center justify-between gap-2 border-b border-line/70 px-3 py-2">
                                    <h3 className="min-w-0 truncate font-semibold">{room.name} <span className="text-xs font-normal text-muted">{room.unit}</span></h3>
                                    <span className="flex shrink-0 items-center gap-2">
                                        <StatusChip value={room.housekeeping} />
                                        {canCreate && <button type="button" aria-label={`New booking, ${room.name}`} className={buttonClass('secondary', true)} onClick={() => openNewBooking({ room_id: room.id })}><Plus size={14} aria-hidden /> Book</button>}
                                    </span>
                                </div>
                                {current.length === 0 ? <p className="px-3 py-3 text-sm text-muted">{earlier.length ? 'Nothing more this month.' : 'Nothing this month.'}</p> : <ul className="divide-y divide-line/70">{current.map(row)}</ul>}
                                {earlier.length > 0 && (
                                    <details className="border-t border-line/70">
                                        <summary className="px-3 py-3 text-xs font-medium text-muted">Earlier this month ({earlier.length})</summary>
                                        <ul className="divide-y divide-line/70 border-t border-line/70">{earlier.map(row)}</ul>
                                    </details>
                                )}
                            </section>
                        );
                    })}
                    {rooms.length === 0 && <Empty>No {words.rooms.toLowerCase()} to show.</Empty>}
                </div>
            )}

            <div className="mt-4 flex flex-col items-center text-center text-xs text-muted">
                {!q && <p>{summary}</p>}
                <button type="button" className="inline-flex min-h-11 items-center gap-1.5 px-3 font-medium text-bronze disabled:opacity-50" disabled={refreshing} onClick={onRefresh}><RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} aria-hidden /> Refresh now</button>
            </div>

            <Modal sheet open={filtering} title="Filters" onClose={() => setFiltering(false)}>
                {properties.length > 1 && (
                    <label className="mb-4 block text-sm">
                        <span className="mb-1 block font-medium">Property</span>
                        <Select placeholder="All properties" options={properties.map((p: any) => ({ value: p.id, label: p.name }))} value={property ?? ''} onChange={(e) => go({ property: e.target.value || undefined })} />
                    </label>
                )}
                <fieldset>
                    <legend className="mb-1 text-sm font-medium">Show these stays</legend>
                    <div className="divide-y divide-line/70">
                        {Object.entries(STATUS).map(([key, s]) => {
                            const on = !hidden.includes(key);
                            return (
                                <label key={key} className="flex min-h-11 items-center gap-3 text-sm">
                                    <input type="checkbox" checked={on} onChange={() => setHidden(on ? [...hidden, key] : hidden.filter((h: string) => h !== key))} />
                                    <span className={cn('size-3.5 rounded-sm', s.swatch)} aria-hidden />
                                    <span className="flex-1">{s.label}</span>
                                    <span className="text-muted tabular-nums">{counts[key] ?? 0}</span>
                                </label>
                            );
                        })}
                    </div>
                </fieldset>
                <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                    {Object.values(CHANNEL).map((c) => <span key={c.label} className="inline-flex items-center gap-1.5"><span className={cn('size-3 rounded-sm', c.swatch)} aria-hidden /> {c.label}</span>)}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                    <button type="button" className={buttonClass('secondary')} disabled={filtersOn === 0} onClick={() => { setHidden([]); if (property) go({ property: undefined }); }}>Clear filters</button>
                    <button type="button" className={buttonClass('primary')} onClick={() => setFiltering(false)}>Done</button>
                </div>
            </Modal>

            <Modal sheet open={!!peek} title={peek ? roomName[peek.room_id] : ''} onClose={() => setPeek(null)}>
                {peek && (
                    <div className="space-y-4">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-lg font-semibold break-words">{peek.kind === 'block' ? blockLabel(peek) : peek.guest}</p>
                                {peek.reference && <p className="text-xs text-muted">{peek.reference}</p>}
                            </div>
                            {peek.kind === 'block' ? <Ban size={18} className="mt-1 shrink-0 text-red-800" aria-hidden /> : <StatusChip value={peek.kind} label={STATUS[peek.kind]?.label} />}
                        </div>
                        <dl className="grid grid-cols-2 gap-3 rounded-lg bg-ivory p-3 text-sm">
                            <div><dt className="text-xs text-muted">{peek.kind === 'block' ? 'From' : camera ? 'Pick up' : 'Check-in'}</dt><dd className="font-medium">{dateOnly(peek.start)}</dd></div>
                            <div><dt className="text-xs text-muted">{peek.kind === 'block' ? 'Free again' : camera ? 'Return' : 'Check-out'}</dt><dd className="font-medium">{dateOnly(peek.end)}</dd></div>
                            {peek.source && <div><dt className="text-xs text-muted">Source</dt><dd className="font-medium">{peek.source}</dd></div>}
                            {daysBetween(peek.start, peek.end) > 0 && <div><dt className="text-xs text-muted">{camera ? 'Days' : 'Nights'}</dt><dd className="font-medium">{daysBetween(peek.start, peek.end)}</dd></div>}
                        </dl>
                        {peekAction && <button type="button" className={cn(buttonClass('primary'), 'w-full')} onClick={() => { setPeek(null); setDesk({ stay: peek, action: peekAction }); }}>{deskLabel(peekAction, camera)}</button>}
                        {peek.kind !== 'block' && <Link href={`/admin/bookings/${peek.id}`} className={cn(buttonClass(peekAction ? 'secondary' : 'primary'), 'w-full')}>Open booking</Link>}
                        {peek.kind === 'block' && peek.block_kind === 'workbook' && canCreate && <button type="button" className={cn(buttonClass('danger'), 'w-full')} onClick={() => release(peek)}>Release this hold</button>}
                    </div>
                )}
            </Modal>

            {desk && <DeskSheet key={`${desk.stay.id}-${desk.action}`} stay={desk.stay} action={desk.action} camera={camera} onClose={() => setDesk(null)} />}
        </div>
    );
}
