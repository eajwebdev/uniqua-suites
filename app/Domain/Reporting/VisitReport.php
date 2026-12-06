<?php

namespace App\Domain\Reporting;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Public website visits. A visit is one page view; a unique visitor is one browser, counted once
 * however many pages or days it visits within the chosen period.
 */
class VisitReport
{
    public const PAGES = ['/' => 'Landing page', '/suites' => 'All suites', '/policies' => 'Policies & FAQ', '/grabcam' => 'Grab Cam'];

    public function summary(string $from, string $to): array
    {
        $row = DB::table('page_visits')->whereBetween('visited_on', [$from, $to])
            ->selectRaw('COUNT(*) as visits, COUNT(DISTINCT visitor) as visitors')->first();
        $days = CarbonImmutable::parse($from)->diffInDays(CarbonImmutable::parse($to)) + 1;

        return [
            'visits' => (int) $row->visits,
            'visitors' => (int) $row->visitors,
            'days' => (int) $days,
        ];
    }

    /** Every day of the period, empty days included, so the chart shows quiet days as zero. */
    public function byDay(string $from, string $to): array
    {
        $rows = DB::table('page_visits')->whereBetween('visited_on', [$from, $to])
            ->groupBy('visited_on')
            ->selectRaw('visited_on, COUNT(*) as visits, COUNT(DISTINCT visitor) as visitors')
            ->get()->keyBy(fn ($r) => substr((string) $r->visited_on, 0, 10));

        $out = [];
        for ($day = CarbonImmutable::parse($from); $day->toDateString() <= $to; $day = $day->addDay()) {
            $key = $day->toDateString();
            $out[] = ['key' => $key, 'label' => $day->format('D M j'), 'visits' => (int) ($rows[$key]->visits ?? 0), 'visitors' => (int) ($rows[$key]->visitors ?? 0)];
        }

        return $out;
    }

    /** One day, hour by hour. */
    public function byHour(string $date): array
    {
        $rows = DB::table('page_visits')->where('visited_on', $date)
            ->groupBy('hour')
            ->selectRaw('hour, COUNT(*) as visits, COUNT(DISTINCT visitor) as visitors')
            ->get()->keyBy('hour');

        return array_map(fn ($h) => [
            'key' => (string) $h,
            'label' => CarbonImmutable::parse('2000-01-01')->setTime($h, 0)->format('g A'),
            'visits' => (int) ($rows[$h]->visits ?? 0),
            'visitors' => (int) ($rows[$h]->visitors ?? 0),
        ], range(0, 23));
    }

    public function topPages(string $from, string $to, int $limit = 10): array
    {
        $suites = DB::table('rooms')->whereNotNull('slug')->pluck('name', 'slug');

        return DB::table('page_visits')->whereBetween('visited_on', [$from, $to])
            ->groupBy('path')
            ->selectRaw('path, COUNT(*) as visits, COUNT(DISTINCT visitor) as visitors')
            ->orderByDesc('visits')->limit($limit)->get()
            ->map(fn ($r) => [
                'path' => $r->path,
                'label' => self::PAGES[$r->path] ?? (str_starts_with($r->path, '/suites/') ? 'Suite: '.($suites[substr($r->path, 8)] ?? substr($r->path, 8)) : $r->path),
                'visits' => (int) $r->visits,
                'visitors' => (int) $r->visitors,
            ])->all();
    }
}
