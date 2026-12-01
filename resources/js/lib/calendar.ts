import { Ban, BedDouble, CheckCircle2, Clock, HelpCircle, LogOut } from 'lucide-react';

export const STATUS: Record<string, { style: string; swatch: string; icon: any; label: string }> = {
    inquiry: { style: 'bg-white border border-dashed border-muted text-chocolate', swatch: 'bg-white border border-dashed border-muted', icon: HelpCircle, label: 'Inquiry' },
    tentative: { style: 'bg-amber-100 border border-amber-400 text-amber-950', swatch: 'bg-amber-100 border border-amber-400', icon: Clock, label: 'On hold' },
    confirmed: { style: 'bg-espresso text-ivory', swatch: 'bg-gradient-to-r from-pink-200 to-sky-200 border border-line', icon: CheckCircle2, label: 'Confirmed' },
    checked_in: { style: 'bg-teal-800 text-white', swatch: 'bg-gradient-to-r from-pink-200 to-sky-200 border border-line border-l-4 border-l-espresso', icon: BedDouble, label: 'Checked in' },
    checked_out: { style: 'bg-beige text-espresso border border-line', swatch: 'bg-gradient-to-r from-pink-50 to-sky-50 border border-line', icon: LogOut, label: 'Checked out' },
    block: { style: 'bg-red-100 border border-red-300 text-red-950', swatch: 'bg-red-100 border border-red-300', icon: Ban, label: 'Blocked' },
};

// Stays that are already committed. Active holds also block inventory, but remain visually distinct.
export const BOOKED = ['confirmed', 'checked_in', 'checked_out'];

/**
 * Booked stays are coloured by where they came from: pink for Airbnb, blue for every other source.
 * The status still shows in the icon and the bar style: a solid bar is confirmed, a dark left edge is
 * a guest in the room, a faded bar has checked out. Inquiries keep a dashed outline in the source colour.
 */
export const CHANNEL = {
    airbnb: { label: 'Airbnb', swatch: 'bg-pink-200 border border-pink-300', confirmed: 'bg-pink-200 border border-pink-300 text-pink-950', checked_in: 'bg-pink-200 border border-pink-300 border-l-4 border-l-pink-600 text-pink-950', checked_out: 'bg-pink-50 border border-pink-200 text-pink-900/70', inquiry: 'bg-white border border-dashed border-pink-400 text-chocolate' },
    other: { label: 'Other sources', swatch: 'bg-sky-200 border border-sky-300', confirmed: 'bg-sky-200 border border-sky-300 text-sky-950', checked_in: 'bg-sky-200 border border-sky-300 border-l-4 border-l-sky-700 text-sky-950', checked_out: 'bg-sky-50 border border-sky-200 text-sky-900/70', inquiry: 'bg-white border border-dashed border-sky-400 text-chocolate' },
} as const;
export const channelOf = (e: any) => (e.source_code === 'airbnb' ? CHANNEL.airbnb : CHANNEL.other);
export const barStyle = (e: any) => (e.kind === 'block' || e.kind === 'tentative' ? STATUS[e.kind].style : (channelOf(e) as any)[e.kind] ?? STATUS[e.kind].style);

export const HOUSEKEEPING_DOT: Record<string, string> = { ready: 'bg-emerald-600', dirty: 'bg-red-700', cleaning: 'bg-amber-500', assigned: 'bg-amber-500', for_inspection: 'bg-sky-600', under_maintenance: 'bg-red-700' };

export const blockLabel = (e: any) => `${e.block_kind === 'closure' ? 'Closed' : 'Blocked'}: ${e.reason}`;

/** Half-open: the check-out date is free again. A same-day camera rental still uses its one day. */
export const occupies = (e: any, date: string) => e.start <= date && (e.end > date || (e.start === date && e.end === date));

export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
/** 0 is Sunday. */
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
export const dayName = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
