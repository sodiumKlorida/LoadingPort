<?php

namespace Tests\Feature;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ContainerControllerTest extends TestCase
{
    private int $planId;

    protected function setUp(): void
    {
        parent::setUp();

        Schema::dropIfExists('stowage_positions');
        Schema::dropIfExists('containers');
        Schema::dropIfExists('stowage_plans');
        Schema::dropIfExists('voyages');
        Schema::dropIfExists('ships');
        Schema::create('ships', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('code')->nullable();
            $table->timestamps();
        });
        Schema::create('voyages', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('ship_id');
            $table->string('voyage_no');
            $table->timestamps();
        });
        Schema::create('stowage_plans', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('voyage_id');
            $table->string('application_code', 3);
            $table->string('plan_name');
            $table->unsignedInteger('version_no')->default(1);
            $table->string('status', 20)->default('DRAFT');
            $table->timestamps();
        });
        Schema::create('containers', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('stowage_plan_id');
            $table->string('container_no', 20);
            $table->unsignedTinyInteger('size_ft');
            $table->string('container_type', 20)->default('DC');
            $table->string('seal_no', 80)->nullable();
            $table->string('description', 255)->nullable();
            $table->decimal('weight_ton', 10, 3)->nullable();
            $table->string('loading_port', 100)->nullable();
            $table->string('destination_port', 100)->nullable();
            $table->text('remarks')->nullable();
            $table->string('source', 20)->default('MANUAL');
            $table->timestamps();
            $table->unique(['stowage_plan_id', 'container_no']);
        });
        Schema::create('stowage_positions', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('stowage_plan_id');
            $table->unsignedBigInteger('container_id');
            $table->timestamps();
        });
        $this->planId = $this->createPlan('PPC');
    }

    protected function tearDown(): void
    {
        Schema::dropIfExists('stowage_positions');
        Schema::dropIfExists('containers');
        Schema::dropIfExists('stowage_plans');
        Schema::dropIfExists('voyages');
        Schema::dropIfExists('ships');

        parent::tearDown();
    }

    public function test_container_form_inputs_are_saved_to_the_database(): void
    {
        $payload = [
            'container_no' => 'TGHU1234567',
            'size_ft' => 21,
            'container_type' => 'RF',
            'seal_no' => 'SEAL-123',
            'description' => 'Reefer cargo',
            'weight_ton' => 12.345,
            'loading_port' => 'SURABAYA',
            'destination_port' => 'MAKASSAR',
            'remarks' => 'Keep chilled',
        ];

        $response = $this->postJson($this->containersPath(), $payload);

        $response->assertCreated()
            ->assertJsonPath('data.container_no', 'TGHU1234567')
            ->assertJsonPath('data.size_ft', 21)
            ->assertJsonPath('data.container_type', 'RF')
            ->assertJsonPath('data.seal_no', 'SEAL-123')
            ->assertJsonPath('data.description', 'Reefer cargo')
            ->assertJsonPath('data.weight_ton', '12.345')
            ->assertJsonPath('data.loading_port', 'SURABAYA')
            ->assertJsonPath('data.destination_port', 'MAKASSAR')
            ->assertJsonPath('data.remarks', 'Keep chilled');

        $this->assertDatabaseHas('containers', [
            'container_no' => 'TGHU1234567',
            'size_ft' => 21,
            'container_type' => 'RF',
            'seal_no' => 'SEAL-123',
            'description' => 'Reefer cargo',
            'weight_ton' => '12.345',
            'loading_port' => 'SURABAYA',
            'destination_port' => 'MAKASSAR',
            'remarks' => 'Keep chilled',
            'source' => 'MANUAL',
        ]);
    }

    #[DataProvider('containerTypes')]
    public function test_editing_a_container_type_persists_each_supported_type(string $type): void
    {
        $containerId = DB::table('containers')->insertGetId([
            'stowage_plan_id' => $this->planId,
            'container_no' => 'TGHU1234567',
            'size_ft' => 20,
            'container_type' => 'DC',
        ]);

        $response = $this->putJson($this->containersPath("/{$containerId}"), [
            'container_type' => $type,
        ]);

        $response->assertOk()
            ->assertJsonPath('data.container_type', $type)
            ->assertJsonPath('data.size_ft', 20);

        $this->assertDatabaseHas('containers', [
            'id' => $containerId,
            'container_type' => $type,
            'size_ft' => 20,
        ]);
    }

    public function test_editing_number_weight_and_ports_is_persisted_immediately(): void
    {
        $containerId = DB::table('containers')->insertGetId([
            'stowage_plan_id' => $this->planId,
            'container_no' => 'TGHU1234567',
            'size_ft' => 20,
            'container_type' => 'DC',
            'weight_ton' => 10.5,
            'loading_port' => 'SURABAYA',
            'destination_port' => 'MAKASSAR',
        ]);

        $response = $this->putJson($this->containersPath("/{$containerId}"), [
            'container_no' => 'MSKU7654321',
            'container_type' => 'HC',
            'weight_ton' => 18.75,
            'loading_port' => 'JAKARTA',
            'destination_port' => 'SEMARANG',
        ]);

        $response->assertOk()
            ->assertJsonPath('data.container_no', 'MSKU7654321')
            ->assertJsonPath('data.container_type', 'HC')
            ->assertJsonPath('data.weight_ton', '18.750')
            ->assertJsonPath('data.loading_port', 'JAKARTA')
            ->assertJsonPath('data.destination_port', 'SEMARANG');

        $this->assertDatabaseHas('containers', [
            'id' => $containerId,
            'container_no' => 'MSKU7654321',
            'container_type' => 'HC',
            'weight_ton' => '18.750',
            'loading_port' => 'JAKARTA',
            'destination_port' => 'SEMARANG',
        ]);

        // Daftar kontainer harus langsung mengembalikan data terbaru tanpa reload plan.
        $this->getJson($this->containersPath())
            ->assertOk()
            ->assertJsonPath('data.data.0.container_no', 'MSKU7654321')
            ->assertJsonPath('data.data.0.weight_ton', '18.750')
            ->assertJsonPath('data.data.0.loading_port', 'JAKARTA')
            ->assertJsonPath('data.data.0.destination_port', 'SEMARANG');
    }

    public function test_invalid_container_type_is_rejected_without_changing_the_database(): void
    {
        $containerId = DB::table('containers')->insertGetId([
            'stowage_plan_id' => $this->planId,
            'container_no' => 'TGHU1234567',
            'size_ft' => 20,
            'container_type' => 'DC',
        ]);

        $response = $this->putJson($this->containersPath("/{$containerId}"), [
            'container_type' => str_repeat('X', 21),
        ]);

        $response->assertUnprocessable()
            ->assertJsonValidationErrors('container_type');

        $this->assertDatabaseHas('containers', [
            'id' => $containerId,
            'container_type' => 'DC',
        ]);
    }

    public static function containerTypes(): array
    {
        return [
            'dry container' => ['DC'],
            'high cube' => ['HC'],
            'reefer' => ['RF'],
            'open top' => ['OD'],
            'flat rack' => ['FR'],
            'tank' => ['TK'],
        ];
    }

    public function test_identical_container_numbers_are_allowed_in_different_plans_and_lists_are_isolated(): void
    {
        $otherPlanId = $this->createPlan('LPC');

        $this->postJson($this->containersPath(), [
            'container_no' => 'TGHU1234567',
            'size_ft' => 20,
        ])->assertCreated();

        $this->getJson($this->containersPath())
            ->assertOk()
            ->assertJsonCount(1, 'data.data');

        $this->getJson($this->containersPath('', $otherPlanId, 'LPC'))
            ->assertOk()
            ->assertJsonCount(0, 'data.data');

        $this->postJson($this->containersPath('', $otherPlanId, 'LPC'), [
            'container_no' => 'TGHU1234567',
            'size_ft' => 20,
        ])->assertCreated();

        $this->assertDatabaseCount('containers', 2);
    }

    public function test_plan_reset_deletes_only_that_plans_containers_and_positions(): void
    {
        $otherPlanId = $this->createPlan('PPC');
        $containerId = DB::table('containers')->insertGetId([
            'stowage_plan_id' => $this->planId,
            'container_no' => 'TGHU1234567',
            'size_ft' => 20,
        ]);
        $otherContainerId = DB::table('containers')->insertGetId([
            'stowage_plan_id' => $otherPlanId,
            'container_no' => 'ABCU1234567',
            'size_ft' => 40,
        ]);
        DB::table('stowage_positions')->insert([
            ['stowage_plan_id' => $this->planId, 'container_id' => $containerId],
            ['stowage_plan_id' => $otherPlanId, 'container_id' => $otherContainerId],
        ]);

        $this->deleteJson($this->containersPath('/reset'))
            ->assertOk()
            ->assertJsonPath('data.deleted_containers', 1)
            ->assertJsonPath('data.deleted_positions', 1);

        $this->assertDatabaseCount('containers', 1);
        $this->assertDatabaseHas('containers', ['id' => $otherContainerId]);
        $this->assertDatabaseCount('stowage_positions', 1);
    }

    private function createPlan(string $applicationCode): int
    {
        $shipId = DB::table('ships')->insertGetId([
            'name' => "{$applicationCode} Vessel",
            'code' => $applicationCode,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $voyageId = DB::table('voyages')->insertGetId([
            'ship_id' => $shipId,
            'voyage_no' => "{$applicationCode}-VOY",
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return (int) DB::table('stowage_plans')->insertGetId([
            'voyage_id' => $voyageId,
            'application_code' => $applicationCode,
            'plan_name' => "{$applicationCode} Plan",
            'version_no' => 1,
            'status' => 'DRAFT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function containersPath(
        string $suffix = '',
        ?int $planId = null,
        string $applicationCode = 'PPC'
    ): string {
        return '/api/plans/'.($planId ?? $this->planId)
            ."/containers{$suffix}?application_code={$applicationCode}";
    }
}
