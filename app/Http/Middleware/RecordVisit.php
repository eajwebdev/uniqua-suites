<?php

namespace App\Http\Middleware;

use App\Support\Local;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Counts a view of a public page for the Website Visits report.
 * Staff signed in, search engines, link previews and prefetches are not counted.
 * Counting must never break the page: any failure here is ignored.
 */
class RecordVisit
{
    public const COOKIE = 'uv';

    private const BOTS = '/bot|crawl|spider|slurp|facebookexternalhit|facebot|embedly|preview|monitor|lighthouse|headless|pingdom|uptime|curl|wget|python|java\/|go-http|okhttp|axios|node-fetch|httpclient|scrapy/i';

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if (! $this->counts($request, $response)) {
            return $response;
        }

        $visitor = (string) $request->cookie(self::COOKIE);
        if (! preg_match('/^[a-f0-9]{32}$/', $visitor)) {
            $visitor = bin2hex(random_bytes(16));
            // Two years; first-party only, and holds nothing but this random id.
            $response->headers->setCookie(cookie(self::COOKIE, $visitor, 60 * 24 * 730, '/', null, $request->isSecure(), true, false, 'lax'));
        }

        try {
            $now = Local::now();
            DB::table('page_visits')->insert([
                'visited_on' => $now->toDateString(),
                'hour' => (int) $now->format('G'),
                'path' => substr('/'.ltrim($request->path(), '/'), 0, 191),
                'visitor' => $visitor,
                'created_at' => now(),
            ]);
        } catch (\Throwable $e) {
            report($e);
        }

        return $response;
    }

    private function counts(Request $request, Response $response): bool
    {
        $agent = (string) $request->userAgent();
        $purpose = strtolower($request->header('Purpose', '').' '.$request->header('Sec-Purpose', ''));

        return $request->isMethod('GET')
            && $response->getStatusCode() === 200
            && ! $request->user()
            && ! $request->header('X-Inertia-Partial-Data')
            && ! str_contains($purpose, 'prefetch')
            && $agent !== ''
            && ! preg_match(self::BOTS, $agent);
    }
}
