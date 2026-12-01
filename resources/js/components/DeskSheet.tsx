import { Link, useForm } from '@inertiajs/react';
import axios from 'axios';
import { Loader2 } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { Button, buttonClass, cn, Field, Input, Modal, StatusChip } from '@/components/ui';
import { STATUS } from '@/lib/calendar';
import { dateOnly, peso } from '@/lib/format';

export type DeskAction = 'in' | 'out';
type Info = { status: string; rooms: { name: string; housekeeping: string }[]; unpaid: boolean; balance_cents: number | null; pending_cents: number; now: string; can_override: boolean };

export function deskLabel(action: DeskAction, camera: boolean) {
    if (camera) return action === 'in' ? 'Mark picked up' : 'Mark returned';
    return action === 'in' ? 'Check in' : 'Check out';
}

/**
 * Check in or out without leaving the phone calendar. The balance and the rooms are asked for as it opens, because the
 * calendar behind it may be a minute old. The rules are the server's own, the same as on the booking page.
 */
export default function DeskSheet({ stay, action, camera, onClose }: { stay: any; action: DeskAction; camera: boolean; onClose: () => void }) {
    const [info, setInfo] = useState<Info | null>(null);
    const [failed, setFailed] = useState(false);
    const form = useForm<any>({ override: false, override_note: '', unpaid_reason: '', returned_at: '' });
    const e = form.errors as any;
    const label = deskLabel(action, camera);

    useEffect(() => {
        let open = true;
        axios.get(`/admin/bookings/${stay.id}/desk`).then(({ data }) => {
            if (!open) return;
            setInfo(data);
            form.setData('returned_at', data.now);
        }).catch(() => open && setFailed(true));

        return () => { open = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stay.id]);

    const expected = action === 'in' ? 'confirmed' : 'checked_in';
    const changed = !!info && info.status !== expected;
    const notReady = action === 'in' && !camera ? (info?.rooms ?? []).filter((r) => r.housekeeping !== 'ready') : [];
    // Also when the server says so: the balance can change while this is open.
    const owes = action === 'out' && (!!info?.unpaid || !!e.unpaid_reason);
    const blocked = notReady.length > 0 && !(info?.can_override && form.data.override && form.data.override_note.trim());

    function submit(event: FormEvent) {
        event.preventDefault();
        form.transform((d: any) => action === 'in'
            ? (d.override ? { override: true, override_note: d.override_note } : {})
            : { ...(owes ? { unpaid_reason: d.unpaid_reason } : {}), ...(camera ? { returned_at: d.returned_at } : {}) });
        form.post(`/admin/bookings/${stay.id}/check-${action}`, { preserveScroll: true, onSuccess: onClose });
    }

    return (
        <Modal sheet open title={label} onClose={onClose}>
            {failed ? (
                <p role="alert" className="py-6 text-center text-sm text-red-800">This could not load. Check your connection and try again.</p>
            ) : !info ? (
                <p role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-muted"><Loader2 size={16} className="animate-spin" aria-hidden /> Loading…</p>
            ) : (
                <form className="space-y-4" onSubmit={submit}>
                    <div>
                        <p className="text-lg font-semibold break-words">{stay.guest}</p>
                        <p className="text-sm text-muted">{info.rooms.map((r) => r.name).join(', ')} · {dateOnly(stay.start)} to {dateOnly(stay.end)}</p>
                        {info.rooms.length > 1 && <p className="mt-1 text-sm">This {camera ? 'marks' : action === 'in' ? 'checks in' : 'checks out'} all {info.rooms.length} {camera ? 'cameras' : 'rooms'} on the booking.</p>}
                    </div>

                    {changed ? (
                        <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">This booking changed and is now: {STATUS[info.status]?.label ?? info.status.replace(/_/g, ' ')}.</p>
                    ) : (
                        <>
                            {notReady.length > 0 && (
                                <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                                    {notReady.map((r) => <p key={r.name} className="flex items-center justify-between gap-2"><span className="font-medium">{r.name} is not ready</span><StatusChip value={r.housekeeping} /></p>)}
                                    <p className="text-xs">Finish cleaning and inspection first.</p>
                                    {info.can_override && (
                                        <label className="flex min-h-11 items-center gap-3">
                                            <input type="checkbox" checked={form.data.override} onChange={(ev) => form.setData('override', ev.target.checked)} /> Check in anyway
                                        </label>
                                    )}
                                    {info.can_override && form.data.override && (
                                        <Field label="Reason" required error={e.override_note} help="Saved in the booking history."><Input required maxLength={255} value={form.data.override_note} onChange={(ev) => form.setData('override_note', ev.target.value)} /></Field>
                                    )}
                                </div>
                            )}

                            {action === 'out' && camera && (
                                <Field label="Returned at" required error={e.returned_at} help="When the customer handed it back. Check the camera and its accessories first."><Input type="datetime-local" required max={info.now} value={form.data.returned_at} onChange={(ev) => form.setData('returned_at', ev.target.value)} /></Field>
                            )}

                            {owes ? (
                                <>
                                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                                        <p className="text-base font-semibold">{info.balance_cents !== null ? `${peso(info.balance_cents)} still unpaid` : 'This booking still has an unpaid balance.'}</p>
                                        {info.pending_cents > 0 && <p className="mt-1 text-xs">{peso(info.pending_cents)} of that is a payment waiting to be verified.</p>}
                                        <p className="mt-1 text-xs">The balance stays on the booking, and the payment can be recorded any time.</p>
                                    </div>
                                    <Field label="Why is it not fully paid?" required error={e.unpaid_reason} help="For example: paying by bank transfer tomorrow. Saved in the booking history."><Input required maxLength={200} value={form.data.unpaid_reason} onChange={(ev) => form.setData('unpaid_reason', ev.target.value)} /></Field>
                                </>
                            ) : action === 'out' && !camera && <p className="text-sm text-muted">This marks the room dirty and creates turnover work.</p>}

                            <Button type="submit" variant="primary" className="w-full" disabled={form.processing || blocked || (owes && !form.data.unpaid_reason.trim())}>
                                {form.processing ? 'Saving…' : owes ? `${label} with balance` : label}
                            </Button>
                        </>
                    )}
                    <Link href={`/admin/bookings/${stay.id}`} className={cn(buttonClass('secondary'), 'w-full')}>{owes && !changed ? 'Open booking to record a payment' : 'Open booking'}</Link>
                </form>
            )}
        </Modal>
    );
}
