<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('containers', 'stowage_plan_id')) {
            return;
        }

        DB::table('stowage_positions')->delete();
        DB::table('containers')->delete();

        Schema::table('containers', function (Blueprint $table): void {
            $table->dropUnique('uq_container_no');
            $table->foreignId('stowage_plan_id')
                ->after('id')
                ->constrained('stowage_plans')
                ->cascadeOnDelete();
            $table->unique(
                ['stowage_plan_id', 'container_no'],
                'uq_plan_container_no'
            );
        });
    }

    public function down(): void
    {
        Schema::table('containers', function (Blueprint $table): void {
            $table->dropUnique('uq_plan_container_no');
            $table->dropForeign(['stowage_plan_id']);
            $table->dropColumn('stowage_plan_id');
            $table->unique('container_no', 'uq_container_no');
        });
    }
};
