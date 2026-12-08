<?php

namespace Tests\Feature;

use Database\Seeders\ShipSeeder;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class StowagePlanControllerTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Schema::create('ships', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('code')->nullable();
            $table->timestamps();
        });

        Schema::create('voyages', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('ship_id');
            $table->string('voyage_no', 50);
            $table->date('stowage_date')->nullable();
            $table->string('loading_port', 100)->nullable();
            $table->string('destination_port', 100)->nullable();
            $table->string('status', 20)->default('DRAFT');
            $table->timestamps();
        });

        Schema::create('stowage_plans', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('voyage_id');
            $table->string('application_code', 3)->default('LPC');
            $table->string('plan_name', 120)->default('Main Plan');
            $table->unsignedInteger('version_no')->default(1);
            $table->string('status', 20)->default('DRAFT');
            $table->timestamps();
            $table->unique(
                ['application_code', 'voyage_id', 'plan_name', 'version_no'],
                'uq_plan_version'
            );
        });

        Schema::create('containers', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('stowage_plan_id');
            $table->string('container_no', 20);
            $table->unsignedTinyInteger('size_ft');
            $table->string('container_type', 20)->default('DC');
            $table->timestamps();
        });

        Schema::create('stowage_positions', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('stowage_plan_id');
            $table->unsignedBigInteger('container_id')->nullable();
            $table->timestamps();
        });

        Schema::create('stowage_snapshots', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('stowage_plan_id');
            $table->timestamps();
        });
    }

    protected function tearDown(): void
    {
        Schema::dropIfExists('stowage_snapshots');
        Schema::dropIfExists('stowage_positions');
        Schema::dropIfExists('containers');
        Schema::dropIfExists('stowage_plans');
        Schema::dropIfExists('voyages');
        Schema::dropIfExists('ships');

        parent::tearDown();
    }

    public function test_plan_history_is_separated_by_application_and_paginated_at_fifteen(): void
    {
        $voyageId = $this->createVoyage();

        foreach (range(1, 16) as $version) {
            DB::table('stowage_plans')->insert([
                'voyage_id' => $voyageId,
                'application_code' => 'PPC',
                'plan_name' => "Plan {$version}",
                'version_no' => 1,
                'status' => 'DRAFT',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        DB::table('stowage_plans')->insert([
            'voyage_id' => $voyageId,
            'application_code' => 'LPC',
            'plan_name' => 'Plan LPC',
            'version_no' => 1,
            'status' => 'DRAFT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $firstPage = $this->getJson("/api/voyages/{$voyageId}/plans?application_code=PPC");
        $firstPage->assertOk()
            ->assertJsonPath('data.total', 16)
            ->assertJsonPath('data.per_page', 15)
            ->assertJsonCount(15, 'data.data');

        $secondPage = $this->getJson("/api/voyages/{$voyageId}/plans?application_code=PPC&page=2");
        $secondPage->assertOk()
            ->assertJsonPath('data.total', 16)
            ->assertJsonCount(1, 'data.data');

        $this->getJson("/api/voyages/{$voyageId}/plans?application_code=LPC")
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.data.0.plan_name', 'Plan LPC');
    }

    public function test_plan_creation_uses_application_scope_and_increments_versions(): void
    {
        $voyageId = $this->createVoyage();

        $this->postJson("/api/voyages/{$voyageId}/plans", [
            'application_code' => 'PPC',
            'plan_name' => 'Main Plan',
        ])->assertCreated()
            ->assertJsonPath('data.application_code', 'PPC')
            ->assertJsonPath('data.version_no', 1);

        $this->postJson("/api/voyages/{$voyageId}/plans", [
            'application_code' => 'PPC',
            'plan_name' => 'Main Plan',
            'version_no' => 1,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('version_no');

        $this->postJson("/api/voyages/{$voyageId}/plans", [
            'application_code' => 'PPC',
            'plan_name' => 'Main Plan',
        ])->assertCreated()
            ->assertJsonPath('data.version_no', 2);

        $this->postJson("/api/voyages/{$voyageId}/plans", [
            'application_code' => 'LPC',
            'plan_name' => 'Main Plan',
        ])->assertCreated()
            ->assertJsonPath('data.application_code', 'LPC')
            ->assertJsonPath('data.version_no', 1);
    }

    public function test_plan_creation_creates_a_voyage_for_the_selected_application_ship(): void
    {
        $shipId = DB::table('ships')->insertGetId([
            'name' => 'Prakasa Pacific',
            'code' => 'PPC',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $response = $this->postJson('/api/plans', [
            'application_code' => 'PPC',
            'voyage_no' => 'VOY-2026-12',
            'stowage_date' => '2026-12-10',
            'loading_port' => 'SUB',
            'destination_port' => 'WGP',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.application_code', 'PPC')
            ->assertJsonPath('data.plan_name', 'VOY-2026-12')
            ->assertJsonPath('data.voyage.voyage_no', 'VOY-2026-12')
            ->assertJsonPath('data.voyage.ship.code', 'PPC');

        $this->assertDatabaseHas('voyages', [
            'ship_id' => $shipId,
            'voyage_no' => 'VOY-2026-12',
            'stowage_date' => '2026-12-10',
            'loading_port' => 'SUB',
            'destination_port' => 'WGP',
        ]);
        $this->assertDatabaseCount('stowage_plans', 1);

        $this->postJson('/api/plans', [
            'application_code' => 'PPC',
            'voyage_no' => 'VOY-2026-12',
            'stowage_date' => '2026-12-10',
            'loading_port' => 'SUB',
            'destination_port' => 'WGP',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('voyage_no');

        $this->assertDatabaseCount('voyages', 1);
        $this->assertDatabaseCount('stowage_plans', 1);
    }

    public function test_default_ppc_ship_seed_is_repeatable_and_allows_plan_creation(): void
    {
        $this->seed(ShipSeeder::class);
        $this->seed(ShipSeeder::class);

        $this->assertDatabaseCount('ships', 1);

        $this->postJson('/api/plans', [
            'application_code' => 'PPC',
            'voyage_no' => 'PPC-DEFAULT-TEST',
            'stowage_date' => '2026-12-10',
            'loading_port' => 'SUB',
            'destination_port' => 'WGP',
        ])->assertCreated()
            ->assertJsonPath('data.voyage.ship.code', 'PPC')
            ->assertJsonPath('data.voyage.ship.name', 'PRAKASA PACIFIC');
    }

    public function test_new_plans_start_with_empty_container_pools_for_both_applications(): void
    {
        foreach (['PPC', 'LPC'] as $applicationCode) {
            $shipId = DB::table('ships')->insertGetId([
                'name' => "{$applicationCode} Vessel",
                'code' => $applicationCode,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $response = $this->postJson('/api/plans', [
                'application_code' => $applicationCode,
                'voyage_no' => "{$applicationCode}-EMPTY-PLAN",
                'stowage_date' => '2026-12-10',
                'loading_port' => 'SUB',
                'destination_port' => 'WGP',
            ]);

            $response->assertCreated();
            $planId = $response->json('data.id');

            $this->getJson("/api/plans/{$planId}/containers?application_code={$applicationCode}")
                ->assertOk()
                ->assertJsonPath('data.total', 0)
                ->assertJsonCount(0, 'data.data');

            $this->assertDatabaseHas('ships', [
                'id' => $shipId,
                'code' => $applicationCode,
            ]);
        }

        $this->assertDatabaseCount('containers', 0);
    }

    public function test_plan_list_is_scoped_to_application_and_voyage_date(): void
    {
        $ppcShipId = DB::table('ships')->insertGetId([
            'name' => 'Prakasa Pacific',
            'code' => 'PPC',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $lpcShipId = DB::table('ships')->insertGetId([
            'name' => 'Loading Port',
            'code' => 'LPC',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $ppcVoyageId = $this->createVoyageForShip($ppcShipId, 'PPC-VOY-1', '2026-12-10');
        $lpcVoyageId = $this->createVoyageForShip($lpcShipId, 'LPC-VOY-1', '2026-12-10');

        foreach ([
            [$ppcVoyageId, 'PPC', 'PPC-VOY-1'],
            [$lpcVoyageId, 'LPC', 'LPC-VOY-1'],
        ] as [$voyageId, $applicationCode, $planName]) {
            DB::table('stowage_plans')->insert([
                'voyage_id' => $voyageId,
                'application_code' => $applicationCode,
                'plan_name' => $planName,
                'version_no' => 1,
                'status' => 'DRAFT',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        $this->getJson('/api/plans?application_code=PPC&search=PPC-VOY&stowage_date_from=2026-12-01&stowage_date_to=2026-12-31')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.data.0.voyage.voyage_no', 'PPC-VOY-1')
            ->assertJsonPath('data.data.0.voyage.ship.code', 'PPC');

        $this->getJson('/api/plans?application_code=LPC&stowage_date_from=2026-12-11')
            ->assertOk()
            ->assertJsonPath('data.total', 0);
    }

    public function test_plan_list_includes_loading_list_container_counts(): void
    {
        $shipId = DB::table('ships')->insertGetId([
            'name' => 'Prakasa Pacific',
            'code' => 'PPC',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $emptyVoyageId = $this->createVoyageForShip($shipId, 'PPC-EMPTY', '2026-12-10');
        $loadedVoyageId = $this->createVoyageForShip($shipId, 'PPC-LOADED', '2026-12-11');
        $timestamp = now();

        $emptyPlanId = DB::table('stowage_plans')->insertGetId([
            'voyage_id' => $emptyVoyageId,
            'application_code' => 'PPC',
            'plan_name' => 'PPC-EMPTY',
            'version_no' => 1,
            'status' => 'DRAFT',
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);
        $loadedPlanId = DB::table('stowage_plans')->insertGetId([
            'voyage_id' => $loadedVoyageId,
            'application_code' => 'PPC',
            'plan_name' => 'PPC-LOADED',
            'version_no' => 1,
            'status' => 'DRAFT',
            'created_at' => $timestamp,
            'updated_at' => $timestamp,
        ]);

        DB::table('containers')->insert([
            [
                'stowage_plan_id' => $loadedPlanId,
                'container_no' => 'PPC1234567',
                'size_ft' => 20,
                'container_type' => 'DC',
                'created_at' => $timestamp,
                'updated_at' => $timestamp,
            ],
            [
                'stowage_plan_id' => $loadedPlanId,
                'container_no' => 'PPC7654321',
                'size_ft' => 40,
                'container_type' => 'DC',
                'created_at' => $timestamp,
                'updated_at' => $timestamp,
            ],
        ]);

        $this->getJson('/api/plans?application_code=PPC')
            ->assertOk()
            ->assertJsonPath('data.total', 2)
            ->assertJsonPath('data.data.0.id', $loadedPlanId)
            ->assertJsonPath('data.data.0.containers_count', 2)
            ->assertJsonPath('data.data.1.id', $emptyPlanId)
            ->assertJsonPath('data.data.1.containers_count', 0);
    }

    public function test_plan_can_be_updated_and_deleted_only_from_its_application_gate(): void
    {
        $voyageId = $this->createVoyage();
        $planId = DB::table('stowage_plans')->insertGetId([
            'voyage_id' => $voyageId,
            'application_code' => 'PPC',
            'plan_name' => 'PPC Plan',
            'version_no' => 1,
            'status' => 'DRAFT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('stowage_plans')->insert([
            'voyage_id' => $voyageId,
            'application_code' => 'PPC',
            'plan_name' => 'Another Plan',
            'version_no' => 1,
            'status' => 'DRAFT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->putJson("/api/plans/{$planId}", [
            'application_code' => 'LPC',
            'plan_name' => 'Wrong Gate',
            'status' => 'ARCHIVED',
        ])->assertNotFound();

        $this->getJson("/api/plans/{$planId}/positions?application_code=LPC")
            ->assertNotFound();

        $this->putJson("/api/plans/{$planId}/positions?application_code=LPC", [
            'positions' => [],
        ])->assertNotFound();

        $this->getJson("/api/plans/{$planId}/snapshots?application_code=LPC")
            ->assertNotFound();

        $this->putJson("/api/plans/{$planId}", [
            'application_code' => 'PPC',
            'plan_name' => 'Another Plan',
            'status' => 'DRAFT',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('plan_name');

        $this->putJson("/api/plans/{$planId}", [
            'application_code' => 'PPC',
            'plan_name' => 'PPC Updated',
            'status' => 'PUBLISHED',
        ])->assertOk()
            ->assertJsonPath('data.plan_name', 'PPC Updated')
            ->assertJsonPath('data.status', 'PUBLISHED');

        $this->deleteJson("/api/plans/{$planId}?application_code=LPC")
            ->assertNotFound();

        $this->deleteJson("/api/plans/{$planId}?application_code=PPC")
            ->assertOk();

        $this->assertDatabaseMissing('stowage_plans', ['id' => $planId]);
    }

    public function test_positions_cannot_reference_a_container_from_another_plan(): void
    {
        $voyageId = $this->createVoyage();
        $planId = DB::table('stowage_plans')->insertGetId([
            'voyage_id' => $voyageId,
            'application_code' => 'PPC',
            'plan_name' => 'Target plan',
            'version_no' => 1,
            'status' => 'DRAFT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $otherPlanId = DB::table('stowage_plans')->insertGetId([
            'voyage_id' => $voyageId,
            'application_code' => 'PPC',
            'plan_name' => 'Other plan',
            'version_no' => 1,
            'status' => 'DRAFT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $containerId = DB::table('containers')->insertGetId([
            'stowage_plan_id' => $otherPlanId,
            'container_no' => 'TGHU1234567',
            'size_ft' => 20,
            'container_type' => 'DC',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->putJson("/api/plans/{$planId}/positions?application_code=PPC", [
            'positions' => [[
                'container_id' => $containerId,
                'bay' => 1,
                'slot' => 1,
                'cell_no' => '0101',
                'row_no' => 1,
                'tier' => 2,
            ]],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('positions.0.container_id');

        $this->assertDatabaseCount('stowage_positions', 0);
    }

    public function test_deleting_plan_removes_its_containers_positions_and_snapshots_for_both_applications(): void
    {
        $voyageId = $this->createVoyage();

        foreach (['LPC', 'PPC'] as $applicationCode) {
            $planId = DB::table('stowage_plans')->insertGetId([
                'voyage_id' => $voyageId,
                'application_code' => $applicationCode,
                'plan_name' => "Delete {$applicationCode}",
                'version_no' => 1,
                'status' => 'DRAFT',
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $containerId = DB::table('containers')->insertGetId([
                'stowage_plan_id' => $planId,
                'container_no' => "TEST{$applicationCode}001",
                'size_ft' => 20,
                'container_type' => 'DC',
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $positionId = DB::table('stowage_positions')->insertGetId([
                'stowage_plan_id' => $planId,
                'container_id' => $containerId,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $snapshotId = DB::table('stowage_snapshots')->insertGetId([
                'stowage_plan_id' => $planId,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $this->deleteJson("/api/plans/{$planId}?application_code={$applicationCode}")
                ->assertOk()
                ->assertJsonPath('success', true);

            $this->assertDatabaseMissing('stowage_plans', ['id' => $planId]);
            $this->assertDatabaseMissing('containers', ['id' => $containerId]);
            $this->assertDatabaseMissing('stowage_positions', ['id' => $positionId]);
            $this->assertDatabaseMissing('stowage_snapshots', ['id' => $snapshotId]);
        }
    }

    private function createVoyage(): int
    {
        $shipId = DB::table('ships')->insertGetId([
            'name' => 'Test Vessel',
            'code' => 'TEST',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return (int) DB::table('voyages')->insertGetId([
            'ship_id' => $shipId,
            'voyage_no' => 'TEST-001',
            'status' => 'DRAFT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function createVoyageForShip(int $shipId, string $voyageNo, string $stowageDate): int
    {
        return (int) DB::table('voyages')->insertGetId([
            'ship_id' => $shipId,
            'voyage_no' => $voyageNo,
            'stowage_date' => $stowageDate,
            'loading_port' => 'SUB',
            'destination_port' => 'WGP',
            'status' => 'DRAFT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
