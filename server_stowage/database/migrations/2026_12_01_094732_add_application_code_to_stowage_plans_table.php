<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (! Schema::hasColumn('stowage_plans', 'application_code')) {
            Schema::table('stowage_plans', function (Blueprint $table) {
                $table->string('application_code', 3)->default('LPC')->after('voyage_id');
            });
        }

        if (! Schema::hasIndex('stowage_plans', 'idx_stowage_plans_voyage_id')) {
            Schema::table('stowage_plans', function (Blueprint $table) {
                $table->index('voyage_id', 'idx_stowage_plans_voyage_id');
            });
        }

        if (Schema::hasIndex('stowage_plans', 'uq_plan_version')) {
            Schema::table('stowage_plans', function (Blueprint $table) {
                $table->dropUnique('uq_plan_version');
            });
        }

        if (! Schema::hasIndex('stowage_plans', 'uq_plan_version')) {
            Schema::table('stowage_plans', function (Blueprint $table) {
                $table->unique(
                    ['application_code', 'voyage_id', 'plan_name', 'version_no'],
                    'uq_plan_version'
                );
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasIndex('stowage_plans', 'uq_plan_version')) {
            Schema::table('stowage_plans', function (Blueprint $table) {
                $table->dropUnique('uq_plan_version');
            });
        }

        if (! Schema::hasIndex('stowage_plans', 'uq_plan_version')) {
            Schema::table('stowage_plans', function (Blueprint $table) {
                $table->unique(
                    ['voyage_id', 'plan_name', 'version_no'],
                    'uq_plan_version'
                );
            });
        }

        if (Schema::hasIndex('stowage_plans', 'idx_stowage_plans_voyage_id')) {
            Schema::table('stowage_plans', function (Blueprint $table) {
                $table->dropIndex('idx_stowage_plans_voyage_id');
            });
        }

        if (Schema::hasColumn('stowage_plans', 'application_code')) {
            Schema::table('stowage_plans', function (Blueprint $table) {
                $table->dropColumn('application_code');
            });
        }
    }
};
