<?php

namespace Tests\Feature;

use App\Http\Middleware\RecordVisit;
use App\Models\Room;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Tests\DomainTestCase;

class WebsiteVisitsTest extends DomainTestCase
{
    private function props(string $query): array
    {
        return $this->get('/admin/visits?'.$query)->assertOk()->original->getData()['page']['props'];
    }

    private function visit(string $day, string $visitor, string $path = '/', int $hour = 10): void
    {
        DB::table('page_visits')->insert(['visited_on' => $day, 'hour' => $hour, 'path' => $path, 'visitor' => str_pad($visitor, 32, '0'), 'created_at' => now()]);
    }

    public function test_public_page_views_are_counted_and_one_browser_is_one_unique_visitor(): void
    {
        Room::query()->update(['is_published' => true, 'catalog_status' => 'approved']);
        auth()->logout();

        $first = $this->get('/')->assertOk();
        $cookie = collect($first->headers->getCookies())->firstWhere(fn ($c) => $c->getName() === RecordVisit::COOKIE);
        $this->assertNotNull($cookie, 'a new visitor gets an id');
        $id = decrypt($cookie->getValue(), false);
        $id = str_contains($id, '|') ? explode('|', $id, 2)[1] : $id; // Laravel prefixes encrypted cookie values

        $this->withCookie(RecordVisit::COOKIE, $id)->get('/suites/venice')->assertOk();
        $this->withCookie(RecordVisit::COOKIE, $id)->get('/policies')->assertOk();

        $this->assertSame(3, DB::table('page_visits')->count());
        $this->assertSame(1, DB::table('page_visits')->distinct()->count('visitor'));
        $this->assertSame(['/', '/policies', '/suites/venice'], DB::table('page_visits')->orderBy('path')->pluck('path')->all());
    }

    public function test_staff_bots_link_previews_and_date_checks_are_not_counted(): void
    {
        Room::query()->update(['is_published' => true, 'catalog_status' => 'approved']);

        $this->get('/')->assertOk(); // the owner is signed in
        auth()->logout();
        $this->withHeader('User-Agent', 'Mozilla/5.0 (compatible; Googlebot/2.1)')->get('/')->assertOk();
        $this->flushHeaders()->withHeader('User-Agent', 'facebookexternalhit/1.1')->get('/')->assertOk();
        $this->flushHeaders()->withHeader('Purpose', 'prefetch')->get('/policies')->assertOk();
        $this->flushHeaders()->get('/suites/venice/check-dates?check_in=2031-03-03&check_out=2031-03-05');
        $this->get('/sitemap.xml');

        $this->assertSame(0, DB::table('page_visits')->count());

        $this->get('/policies')->assertOk(); // an ordinary guest still counts
        $this->assertSame(1, DB::table('page_visits')->count());
    }

    public function test_the_report_filters_by_day_week_month_and_range_with_unique_visitors(): void
    {
        $this->visit('2031-03-02', 'a'); // Sunday, the week before
        $this->visit('2031-03-03', 'a'); // Monday
        $this->visit('2031-03-03', 'a', '/suites/venice', 14);
        $this->visit('2031-03-04', 'b');
        $this->visit('2031-03-09', 'c'); // Sunday, the last day of the week
        $this->visit('2031-04-01', 'a');

        $day = $this->props('period=day&date=2031-03-03');
        $this->assertSame(['visits' => 2, 'visitors' => 1, 'days' => 1], $day['summary']);
        $this->assertCount(24, $day['series']);
        $this->assertSame(1, $day['series'][14]['visits']);

        $week = $this->props('period=week&date=2031-03-05');
        $this->assertSame(['2031-03-03', '2031-03-09'], [$week['from'], $week['to']]);
        $this->assertSame(['visits' => 4, 'visitors' => 3, 'days' => 7], $week['summary']);
        $this->assertCount(7, $week['series']);

        $month = $this->props('period=month&month=2031-03');
        $this->assertSame(['2031-03-01', '2031-03-31'], [$month['from'], $month['to']]);
        $this->assertSame(['visits' => 5, 'visitors' => 3, 'days' => 31], $month['summary']);

        $range = $this->props('period=range&from=2031-03-02&to=2031-04-01&show=visitors');
        $this->assertSame(['visits' => 6, 'visitors' => 3, 'days' => 31], $range['summary']);
        $this->assertSame('visitors', $range['show']);
        $this->assertSame('Landing page', $range['pages'][0]['label']);
        $this->assertSame(['visits' => 5, 'visitors' => 3], array_intersect_key($range['pages'][0], ['visits' => 0, 'visitors' => 0]));
    }

    public function test_a_range_must_run_forwards_and_stay_within_a_year(): void
    {
        $this->get('/admin/visits?period=range&from=2031-03-10&to=2031-03-01')->assertSessionHasErrors('to');
        $this->get('/admin/visits?period=range&from=2030-01-01&to=2031-03-01')->assertSessionHasErrors('to');
    }

    public function test_only_people_who_see_reports_can_open_it(): void
    {
        $desk = User::factory()->create();
        $desk->assignRole('Booking / Reception');

        $this->actingAs($desk)->get('/admin/visits')->assertForbidden();
    }
}
