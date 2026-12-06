<?php

namespace App\Http\Controllers\Admin;

use App\Domain\Reporting\VisitReport;
use App\Http\Controllers\Controller;
use App\Support\Local;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/** Website Visits: page views and unique visitors on the public site, for a day, week, month or date range. */
class VisitController extends Controller
{
    private const LONGEST_RANGE_DAYS = 366;

    public function __construct(private VisitReport $visits)
    {
    }

    public function index(Request $request)
    {
        $f = $request->validate([
            'period' => 'nullable|in:day,week,month,range',
            'date' => 'nullable|date_format:Y-m-d',
            'month' => 'nullable|date_format:Y-m',
            'from' => 'nullable|date_format:Y-m-d',
            'to' => 'nullable|date_format:Y-m-d',
            'show' => 'nullable|in:visits,visitors',
        ]);
        $period = $f['period'] ?? 'week';
        $today = CarbonImmutable::parse(Local::today());
        $date = CarbonImmutable::parse($f['date'] ?? $today->toDateString());

        [$from, $to] = match ($period) {
            'day' => [$date, $date],
            // Weeks run Monday to Sunday.
            'week' => [$date->startOfWeek(CarbonImmutable::MONDAY), $date->startOfWeek(CarbonImmutable::MONDAY)->addDays(6)],
            'month' => [($m = CarbonImmutable::parse(($f['month'] ?? $date->format('Y-m')).'-01')), $m->endOfMonth()->startOfDay()],
            'range' => [CarbonImmutable::parse($f['from'] ?? $today->subDays(29)->toDateString()), CarbonImmutable::parse($f['to'] ?? $today->toDateString())],
        };
        if ($to->lt($from)) {
            throw ValidationException::withMessages(['to' => 'The end date must be on or after the start date.']);
        }
        if ($from->diffInDays($to) + 1 > self::LONGEST_RANGE_DAYS) {
            throw ValidationException::withMessages(['to' => 'Choose a range of at most one year.']);
        }
        [$from, $to] = [$from->toDateString(), $to->toDateString()];

        return Inertia::render('Admin/Visits', [
            'period' => $period,
            'date' => $date->toDateString(),
            'month' => substr($from, 0, 7),
            'from' => $from,
            'to' => $to,
            'today' => $today->toDateString(),
            'show' => $f['show'] ?? 'visits',
            'summary' => $this->visits->summary($from, $to),
            'series' => $period === 'day' ? $this->visits->byHour($from) : $this->visits->byDay($from, $to),
            'pages' => $this->visits->topPages($from, $to),
        ]);
    }
}
