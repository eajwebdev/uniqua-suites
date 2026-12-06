<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * One row per public page view. No IP address, name or browser details are kept: a visitor is only
 * a random id from a first-party cookie, so the same person counts once as a unique visitor.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('page_visits', function (Blueprint $t) {
            $t->id();
            $t->date('visited_on'); // property-local date
            $t->unsignedTinyInteger('hour'); // property-local hour, 0-23
            $t->string('path', 191);
            $t->char('visitor', 32);
            $t->timestamp('created_at')->nullable();
            $t->index(['visited_on', 'visitor']);
            $t->index(['visited_on', 'path']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('page_visits');
    }
};
