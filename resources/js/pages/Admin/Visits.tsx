import { router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART, SERIES, ValueBar } from '@/components/charts';
import { Card, ClientPager, cn, Empty, Input, Stat, tableClass, tdClass, thClass, theadClass, usePaged } from '@/components/ui';
import { chartsAnimate } from '@/lib/format';
import AdminLayout from '@/layouts/AdminLayout';

type Period = 'day' | 'week' | 'month' | 'range';
type Show = 'visits' | 'visitors';
type Point = { key: string; label: string; visits: number; visitors: number };

const PERIODS: [Period, string][] = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['range', 'Date range']];

// Each measure keeps its own colour wherever it appears. Both come from the validated chart palette.
const MEASURES: Record<Show, { label: string; short: string; colour: string }> = {
    visits: { label: 'All visits', short: 'Visits', colour: SERIES.collected },
    visitors: { label: 'Unique visitors', short: 'Unique visitors', colour: CHART.occupancy },
};

const AXIS = { fontSize: 11, fill: CHART.axis };

const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const addMonths = (month: string, by: number) => {
    const [y, m] = month.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};
const longDate = (date: string, withYear = true) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });
const count = (n: number) => n.toLocaleString('en-PH');

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
    return (
        <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-line bg-white p-0.5">
            {options.map(([key, text]) => (
                <button key={key} type="button" role="radio" aria-checked={value === key} onClick={() => value !== key && onChange(key)}
                    className={cn('min-h-8 rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors pointer-coarse:min-h-10', value === key ? 'bg-chocolate text-ivory' : 'text-espresso hover:bg-beige')}>
                    {text}
                </button>
            ))}
        </div>
    );
}

export default function Visits({ period, date, month, from, to, today, show, summary, series, pages }: { period: Period; date: string; month: string; from: string; to: string; today: string; show: Show; summary: { visits: number; visitors: number; days: number }; series: Point[]; pages: any[] }) {
    const measure = MEASURES[show];
    const go = (changes: Record<string, string | undefined>) => router.get('/admin/visits', { period, show, ...(period === 'month' ? { month } : period === 'range' ? { from, to } : { date }), ...changes }, { preserveState: true, preserveScroll: true, replace: true });

    // The arrows step one whole period; the future has no visits, so it stops at today.
    const step = (by: number) => {
        if (period === 'day') go({ date: addDays(date, by) });
        if (period === 'week') go({ date: addDays(date, by * 7) });
        if (period === 'month') go({ month: addMonths(month, by) });
    };
    const atLatest = period === 'month' ? month >= today.slice(0, 7) : to >= today;
    const heading = period === 'day' ? longDate(from) : period === 'month' ? new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : `${longDate(from, false)} to ${longDate(to)}`;
    const perVisitor = summary.visitors ? (summary.visits / summary.visitors).toFixed(1) : '—';
    // Unique visitors per day averages each day's own count: one person on three days is a visitor on each of them.
    const perDay = summary.days ? Math.round(series.reduce((sum, p) => sum + p[show], 0) / summary.days) : 0;
    const max = Math.max(...pages.map((p) => p[show]), 1);
    const rows = period === 'day' ? series : [...series].reverse();
    const pager = usePaged(rows, { size: 31, id: 'visits' });
    const empty = summary.visits === 0;

    return (
        <AdminLayout title="Website Visits">
            <div className="sticky top-14 z-20 -mx-4 mb-4 flex flex-wrap items-end gap-x-3 gap-y-2 border-b border-line bg-ivory px-4 py-2 sm:-mx-6 sm:px-6 lg:top-16">
                <Segmented label="Period" value={period} options={PERIODS} onChange={(p) => go({ period: p, date, month: undefined, from: undefined, to: undefined })} />
                {period === 'day' && <label className="text-xs">Date<Input type="date" max={today} value={date} onChange={(e) => e.target.value && go({ date: e.target.value })} /></label>}
                {period === 'week' && <label className="text-xs">Any day in the week<Input type="date" max={today} value={date} onChange={(e) => e.target.value && go({ date: e.target.value })} /></label>}
                {period === 'month' && <label className="text-xs">Month<Input type="month" max={today.slice(0, 7)} value={month} onChange={(e) => e.target.value && go({ month: e.target.value })} /></label>}
                {period === 'range' && (
                    <>
                        <label className="text-xs">From<Input type="date" max={to} value={from} onChange={(e) => e.target.value && go({ from: e.target.value })} /></label>
                        <label className="text-xs">To<Input type="date" min={from} max={today} value={to} onChange={(e) => e.target.value && go({ to: e.target.value })} /></label>
                    </>
                )}
                <div className="ml-auto">
                    <Segmented label="Count" value={show} options={[['visits', MEASURES.visits.label], ['visitors', MEASURES.visitors.label]]} onChange={(s) => go({ show: s })} />
                </div>
            </div>

            <div className="mb-4 flex items-center gap-1">
                {period !== 'range' && <button type="button" aria-label={`Previous ${period}`} onClick={() => step(-1)} className="flex size-10 items-center justify-center rounded-lg hover:bg-beige"><ChevronLeft size={18} strokeWidth={1.5} /></button>}
                <h2 className="text-base font-semibold" aria-live="polite">{heading}</h2>
                {period !== 'range' && <button type="button" aria-label={`Next ${period}`} disabled={atLatest} onClick={() => step(1)} className="flex size-10 items-center justify-center rounded-lg hover:bg-beige disabled:opacity-30"><ChevronRight size={18} strokeWidth={1.5} /></button>}
            </div>

            <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="Visits" value={count(summary.visits)} hint="Every page opened on the website." />
                <Stat label="Unique visitors" value={count(summary.visitors)} hint="Each person (browser) counted once in this period." />
                <Stat label="Pages per visitor" value={perVisitor} hint="Visits divided by unique visitors." />
                {period === 'day'
                    ? <Stat label="Busiest hour" value={empty ? '—' : series.reduce((a, b) => (b[show] > a[show] ? b : a)).label} hint={`Most ${measure.short.toLowerCase()} in one hour.`} />
                    : <Stat label={`${measure.short} per day`} value={count(perDay)} hint={`Average over ${summary.days} days.`} />}
            </div>

            <Card title={`${measure.label} ${period === 'day' ? 'by hour' : 'by day'}`} className="mb-5">
                {empty ? <Empty>No website visits in this period.</Empty> : (
                    <div className="h-64" role="img" aria-label={`Bar chart of ${measure.label.toLowerCase()} ${period === 'day' ? 'for each hour' : 'for each day'} of ${heading}. The same figures are in the table below.`}>
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={series} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} accessibilityLayer>
                                <CartesianGrid stroke={CHART.grid} vertical={false} />
                                <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: CHART.grid }} interval="preserveStartEnd" minTickGap={16} tickFormatter={(l: string) => (period === 'day' ? l : l.slice(4))} />
                                <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} width={32} />
                                <Tooltip
                                    cursor={{ fill: CHART.grid }}
                                    content={({ active, payload }: any) => {
                                        const p: Point | undefined = payload?.[0]?.payload;
                                        if (!active || !p) return null;

                                        return (
                                            <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-md">
                                                <p className="mb-1 font-semibold">{period === 'day' ? `${longDate(from, false)}, ${p.label}` : longDate(p.key)}</p>
                                                {(['visits', 'visitors'] as Show[]).map((k) => (
                                                    <p key={k} className="flex items-center justify-between gap-4">
                                                        <span className="flex items-center gap-1.5 text-muted"><span className="size-2 rounded-full" style={{ background: MEASURES[k].colour }} aria-hidden />{MEASURES[k].short}</span>
                                                        <span className="font-medium tabular-nums">{count(p[k])}</span>
                                                    </p>
                                                ))}
                                            </div>
                                        );
                                    }}
                                />
                                <Bar dataKey={show} fill={measure.colour} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={chartsAnimate} />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
                <Card title={period === 'day' ? 'Hour by hour' : 'Day by day'}>
                    <div className="overflow-hidden rounded-lg border border-line/70">
                        <table className={tableClass}>
                            <thead className={theadClass}><tr><th scope="col" className={thClass}>{period === 'day' ? 'Hour' : 'Day'}</th><th scope="col" className={`${thClass} text-right`}>Visits</th><th scope="col" className={`${thClass} text-right`}>Unique visitors</th></tr></thead>
                            <tbody>
                                {pager.rows.map((p) => (
                                    <tr key={p.key} className={cn('border-t border-line/70', p.visits === 0 && 'text-muted')}>
                                        <td className={tdClass}>{period === 'day' ? p.label : longDate(p.key, false)}</td>
                                        <td className={`${tdClass} text-right tabular-nums`}>{count(p.visits)}</td>
                                        <td className={`${tdClass} text-right tabular-nums`}>{count(p.visitors)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {pager.lastPage > 1 && <div className="mt-2"><ClientPager pager={pager} /></div>}
                </Card>

                <Card title="Most visited pages">
                    {pages.length === 0 ? <Empty>No pages visited in this period.</Empty> : (
                        <ul className="space-y-3">
                            {pages.map((p) => (
                                <li key={p.path}>
                                    <div className="flex items-baseline justify-between gap-3 text-sm">
                                        <span className="min-w-0 truncate" title={p.path}>{p.label}</span>
                                        <span className="shrink-0 tabular-nums"><strong className="font-semibold">{count(p[show])}</strong> <span className="text-xs text-muted">{show === 'visits' ? `${count(p.visitors)} unique` : `${count(p.visits)} visits`}</span></span>
                                    </div>
                                    <ValueBar share={(p[show] / max) * 100} colour={measure.colour} className="mt-1" />
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>
            </div>

            <p className="mt-4 max-w-3xl text-xs text-muted">Counts the public website only. Staff who are signed in, search engines and link previews are left out. A unique visitor is one browser: the same person on a phone and a laptop counts twice, and someone who clears their cookies counts again.</p>
        </AdminLayout>
    );
}
