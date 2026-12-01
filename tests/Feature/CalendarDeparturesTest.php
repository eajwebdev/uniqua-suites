<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\User;
use App\Support\Local;
use Tests\DomainTestCase;

/** The phone's day view lists who leaves on the 1st, though that guest holds no night of the month. */
class CalendarDeparturesTest extends DomainTestCase
{
    private function props(string $month): array
    {
        return $this->get("/admin/calendar?month={$month}")->assertOk()->original->getData()['page']['props'];
    }

    public function test_a_guest_leaving_on_the_first_is_a_departure_and_not_a_stay_of_the_new_month(): void
    {
        $leaving = $this->confirmed('venice', '2031-03-29', '2031-04-01');
        $crossing = $this->confirmed('bali', '2031-03-30', '2031-04-02');

        $april = $this->props('2031-04');
        $this->assertSame([$leaving->id], collect($april['departures'])->pluck('id')->all());
        $this->assertSame([$crossing->id], collect($april['events'])->pluck('id')->all());

        $march = $this->props('2031-03');
        $this->assertCount(0, $march['departures']);
        $this->assertEqualsCanonicalizing([$leaving->id, $crossing->id], collect($march['events'])->pluck('id')->all());
    }

    public function test_a_cancelled_stay_is_not_a_departure(): void
    {
        $this->bookings->cancel($this->confirmed('venice', '2031-03-29', '2031-04-01'), 'Synthetic reason');

        $this->assertCount(0, $this->props('2031-04')['departures']);
    }

    private function inHouse(string $slug, int $from, int $to): Booking
    {
        $booking = $this->confirmed($slug, Local::now()->addDays(20)->toDateString(), Local::now()->addDays(22)->toDateString());
        $dates = ['check_in' => Local::now()->addDays($from)->toDateString(), 'check_out' => Local::now()->addDays($to)->toDateString()];
        $booking->update($dates + ['status' => Booking::CHECKED_IN]);
        $booking->activeRooms()->update($dates);

        return $booking->fresh();
    }

    public function test_a_guest_past_check_out_and_still_in_is_overdue_in_every_month(): void
    {
        $late = $this->inHouse('venice', -40, -35);
        $this->inHouse('bali', -1, 0); // due today: leaving, not overdue
        $gone = $this->inHouse('tokyo', -5, -2);
        $gone->update(['status' => Booking::CHECKED_OUT]);

        foreach ([Local::now()->format('Y-m'), '2031-04'] as $month) {
            $this->assertSame([$late->id], collect($this->props($month)['overdue'])->pluck('id')->all());
        }
    }

    public function test_the_desk_tells_staff_what_is_owed_and_which_rooms_are_not_ready(): void
    {
        $booking = $this->inHouse('venice', -1, 0);
        $this->room('venice')->update(['housekeeping_status' => 'dirty']);
        $owed = app(\App\Domain\Finance\FinanceService::class)->balance($booking)['balance_cents'];
        $this->assertGreaterThan(0, $owed);

        $this->getJson("/admin/bookings/{$booking->id}/desk")->assertOk()
            ->assertJsonPath('status', 'checked_in')->assertJsonPath('unpaid', true)->assertJsonPath('balance_cents', $owed)
            ->assertJsonPath('rooms.0.housekeeping', 'dirty')->assertJsonPath('can_override', true);

        // Told there is a balance, but not how much: the same as on the booking page.
        $manager = User::factory()->create();
        $manager->assignRole('Operations Manager');
        $this->assertFalse($manager->can('payments.view'));
        $this->actingAs($manager)->getJson("/admin/bookings/{$booking->id}/desk")->assertOk()->assertJsonPath('unpaid', true)->assertJsonPath('balance_cents', null);

        $cleaner = User::factory()->create();
        $cleaner->assignRole('Housekeeping / Laundry');
        $this->actingAs($cleaner)->getJson("/admin/bookings/{$booking->id}/desk")->assertForbidden();
    }
}
