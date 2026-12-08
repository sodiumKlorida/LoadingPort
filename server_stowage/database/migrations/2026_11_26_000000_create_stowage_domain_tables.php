<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (! Schema::hasTable('ships')) {
            Schema::create('ships', function (Blueprint $table): void {
                $table->id();
                $table->string('name', 150);
                $table->string('code', 50)->nullable();
                $table->timestamps();
                $table->unique(['name', 'code'], 'uq_ship_name_code');
            });
        }

        if (! Schema::hasTable('voyages')) {
            Schema::create('voyages', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('ship_id')->constrained()->restrictOnDelete();
                $table->string('voyage_no', 50);
                $table->date('stowage_date')->nullable();
                $table->string('loading_port', 100)->nullable();
                $table->string('destination_port', 100)->nullable();
                $table->string('status', 20)->default('DRAFT');
                $table->timestamps();
                $table->unique(['ship_id', 'voyage_no'], 'uq_ship_voyage');
            });
        }

        if (! Schema::hasTable('containers')) {
            Schema::create('containers', function (Blueprint $table): void {
                $table->id();
                $table->string('container_no', 20)->unique('uq_container_no');
                $table->unsignedTinyInteger('size_ft');
                $table->string('container_type', 20)->default('DC');
                $table->string('seal_no', 80)->nullable();
                $table->string('description')->nullable();
                $table->decimal('weight_ton', 10, 3)->nullable();
                $table->string('loading_port', 100)->nullable();
                $table->string('destination_port', 100)->nullable();
                $table->text('remarks')->nullable();
                $table->string('source', 20)->default('MANUAL');
                $table->timestamps();
            });
            if (DB::getDriverName() === 'mysql') {
                DB::statement(
                    'ALTER TABLE containers ADD CONSTRAINT chk_size CHECK (size_ft IN (20, 21, 40))'
                );
            }
        }

        if (! Schema::hasTable('stowage_plans')) {
            Schema::create('stowage_plans', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('voyage_id')->constrained()->restrictOnDelete();
                $table->string('application_code', 3)->default('LPC');
                $table->string('plan_name', 120)->default('Main Plan');
                $table->unsignedInteger('version_no')->default(1);
                $table->string('status', 20)->default('DRAFT');
                $table->timestamps();
                $table->index('voyage_id', 'idx_stowage_plans_voyage_id');
                $table->unique(
                    ['application_code', 'voyage_id', 'plan_name', 'version_no'],
                    'uq_plan_version'
                );
            });
        }

        if (! Schema::hasTable('stowage_positions')) {
            Schema::create('stowage_positions', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('stowage_plan_id')->constrained()->cascadeOnDelete();
                $table->foreignId('container_id')->constrained()->restrictOnDelete();
                $table->unsignedSmallInteger('bay');
                $table->unsignedTinyInteger('slot');
                $table->string('cell_no', 20);
                $table->unsignedTinyInteger('row_no');
                $table->unsignedTinyInteger('tier');
                $table->string('dir40', 8)->nullable();
                $table->unsignedTinyInteger('mov')->default(1);
                $table->timestamps();
                $table->unique(['stowage_plan_id', 'bay', 'slot'], 'uq_plan_cell');
                $table->unique(['stowage_plan_id', 'container_id'], 'uq_plan_container');
                $table->index(['stowage_plan_id', 'bay', 'tier'], 'idx_bay_tier');
            });
        }

        if (! Schema::hasTable('stowage_snapshots')) {
            Schema::create('stowage_snapshots', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('stowage_plan_id')->constrained()->cascadeOnDelete();
                $table->unsignedInteger('snapshot_no');
                $table->json('payload');
                $table->timestamp('created_at')->nullable();
                $table->unique(['stowage_plan_id', 'snapshot_no'], 'uq_snapshot');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // These domain tables may have been created by schema.sql before migrations were enabled.
    }
};
