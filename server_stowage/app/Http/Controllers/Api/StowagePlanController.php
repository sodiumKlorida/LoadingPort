<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Ship;
use App\Models\StowagePlan;
use App\Models\StowageSnapshot;
use App\Models\Voyage;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class StowagePlanController extends Controller
{
    public function storeForApplication(Request $request): JsonResponse
    {
        $scope = $request->validate([
            'application_code' => ['required', Rule::in(['PPC', 'LPC'])],
        ]);
        $ships = Ship::query()
            ->where('code', $scope['application_code'])
            ->limit(2)
            ->get();

        if ($ships->count() !== 1) {
            return response()->json([
                'success' => false,
                'message' => $ships->isEmpty()
                    ? "Kapal dengan kode {$scope['application_code']} tidak ditemukan"
                    : "Kode kapal {$scope['application_code']} tidak unik",
            ], 422);
        }

        $ship = $ships->firstOrFail();
        $validated = $request->validate([
            'voyage_no' => [
                'required',
                'string',
                'max:50',
                Rule::unique('voyages', 'voyage_no')->where('ship_id', $ship->id),
            ],
            'stowage_date' => ['required', 'date'],
            'loading_port' => ['required', 'string', 'max:100'],
            'destination_port' => ['required', 'string', 'max:100'],
        ]);

        $plan = DB::transaction(function () use ($ship, $scope, $validated): StowagePlan {
            $voyage = Voyage::create([
                'ship_id' => $ship->id,
                'voyage_no' => $validated['voyage_no'],
                'stowage_date' => $validated['stowage_date'],
                'loading_port' => $validated['loading_port'],
                'destination_port' => $validated['destination_port'],
                'status' => 'DRAFT',
            ]);

            return StowagePlan::create([
                'voyage_id' => $voyage->id,
                'application_code' => $scope['application_code'],
                'plan_name' => $voyage->voyage_no,
                'version_no' => 1,
                'status' => 'DRAFT',
            ]);
        });

        return response()->json([
            'success' => true,
            'message' => 'Stowage plan berhasil dibuat',
            'data' => $plan->load('voyage.ship:id,name,code'),
        ], 201);
    }

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'application_code' => ['required', Rule::in(['PPC', 'LPC'])],
            'search' => ['nullable', 'string', 'max:120'],
            'stowage_date_from' => ['nullable', 'date'],
            'stowage_date_to' => ['nullable', 'date', 'after_or_equal:stowage_date_from'],
        ]);

        $plans = StowagePlan::query()
            ->where('application_code', $validated['application_code'])
            ->whereHas('voyage.ship', function (Builder $query) use ($validated): void {
                $query->where('code', $validated['application_code']);
            })
            ->with('voyage.ship:id,name,code')
            ->when($validated['search'] ?? null, function (Builder $query, string $search): void {
                $query->whereHas('voyage', function (Builder $voyageQuery) use ($search): void {
                    $voyageQuery->where('voyage_no', 'LIKE', "%{$search}%");
                });
            })
            ->when($validated['stowage_date_from'] ?? null, function (Builder $query, string $date): void {
                $query->whereHas('voyage', function (Builder $voyageQuery) use ($date): void {
                    $voyageQuery->whereDate('stowage_date', '>=', $date);
                });
            })
            ->when($validated['stowage_date_to'] ?? null, function (Builder $query, string $date): void {
                $query->whereHas('voyage', function (Builder $voyageQuery) use ($date): void {
                    $voyageQuery->whereDate('stowage_date', '<=', $date);
                });
            })
            ->withCount(['positions', 'snapshots', 'containers'])
            ->orderByDesc('updated_at')
            ->orderByDesc('id')
            ->paginate(15);

        return response()->json([
            'success' => true,
            'message' => 'Daftar Stowage Plan berhasil diambil',
            'data' => $plans,
        ]);
    }

    /**
     * POST: Membuat stowage plan untuk voyage.
     */
    public function store(Request $request, int $voyage): JsonResponse
    {
        $voyageData = Voyage::find($voyage);

        if (! $voyageData) {
            return response()->json([
                'success' => false,
                'message' => 'Voyage tidak ditemukan',
            ], 404);
        }

        $validated = $request->validate([
            'application_code' => ['required', Rule::in(['PPC', 'LPC'])],
            'plan_name' => ['nullable', 'string', 'max:120'],
            'version_no' => [
                'nullable',
                'integer',
                'min:1',
                Rule::unique('stowage_plans', 'version_no')
                    ->where('application_code', $request->input('application_code'))
                    ->where('voyage_id', $voyageData->id)
                    ->where('plan_name', $request->input('plan_name') ?: 'Main Plan'),
            ],
        ]);

        $planName = $validated['plan_name'] ?? 'Main Plan';
        $versionNo = $validated['version_no'] ?? (
            (int) StowagePlan::query()
                ->where('voyage_id', $voyageData->id)
                ->where('application_code', $validated['application_code'])
                ->where('plan_name', $planName)
                ->max('version_no') + 1
        );

        $plan = StowagePlan::create([
            'voyage_id' => $voyageData->id,
            'application_code' => $validated['application_code'],
            'plan_name' => $planName,
            'version_no' => $versionNo,
            'status' => 'DRAFT',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Stowage plan berhasil dibuat',
            'data' => $plan,
        ], 201);
    }

    /**
     * GET: Mengambil seluruh posisi kontainer.
     */
    public function positions(Request $request, int $plan): JsonResponse
    {
        $validated = $request->validate([
            'application_code' => ['required', Rule::in(['PPC', 'LPC'])],
        ]);

        $stowagePlan = StowagePlan::query()
            ->with([
                'voyage.ship:id,name,code',
                'positions.container',
            ])
            ->where('application_code', $validated['application_code'])
            ->find($plan);

        if (! $stowagePlan) {
            return response()->json([
                'success' => false,
                'message' => 'Stowage plan tidak ditemukan',
            ], 404);
        }

        return response()->json([
            'success' => true,
            'message' => 'Posisi kontainer berhasil diambil',
            'data' => [
                'plan' => [
                    'id' => $stowagePlan->id,
                    'plan_name' => $stowagePlan->plan_name,
                    'version_no' => $stowagePlan->version_no,
                    'status' => $stowagePlan->status,
                ],
                'voyage' => $stowagePlan->voyage,
                'positions' => $stowagePlan->positions,
            ],
        ]);
    }

    /**
     * PUT: Menyimpan seluruh posisi kontainer.
     *
     * Menggunakan transaksi agar data lama tidak hilang
     * apabila proses penyimpanan gagal.
     */
    public function savePositions(Request $request, int $plan): JsonResponse
    {
        $scope = $request->validate([
            'application_code' => ['required', Rule::in(['PPC', 'LPC'])],
        ]);

        $stowagePlan = StowagePlan::query()
            ->where('application_code', $scope['application_code'])
            ->find($plan);

        if (! $stowagePlan) {
            return response()->json([
                'success' => false,
                'message' => 'Stowage plan tidak ditemukan',
            ], 404);
        }

        $validated = $request->validate([
            'meta' => ['nullable', 'array'],

            'meta.ship_name' => ['nullable', 'string'],
            'meta.voyage' => ['nullable', 'string'],
            'meta.stowage_date' => ['nullable', 'date'],
            'meta.loading_port' => ['nullable', 'string'],
            'meta.destination_port' => ['nullable', 'string'],

            'positions' => ['present', 'array'],

            'positions.*.container_id' => [
                'required',
                'integer',
                'distinct',
                Rule::exists('containers', 'id')
                    ->where('stowage_plan_id', $stowagePlan->id),
            ],

            'positions.*.bay' => [
                'required',
                'integer',
                'min:1',
            ],

            'positions.*.slot' => [
                'required',
                'integer',
                'min:1',
                'max:18',
            ],

            'positions.*.cell_no' => [
                'required',
                'string',
                'max:20',
            ],

            'positions.*.row_no' => [
                'required',
                'integer',
                'min:1',
            ],

            'positions.*.tier' => [
                'required',
                'integer',
                Rule::in([2, 4, 6, 8, 10]),
            ],

            'positions.*.dir40' => [
                'nullable',
                Rule::in(['forward', 'backward']),
            ],

            'positions.*.mov' => [
                'nullable',
                'integer',
                'min:1',
            ],

            'positions.*.placed_at' => [
                'nullable',
                'date',
            ],
        ]);

        $positions = $validated['positions'];

        // Validasi tidak boleh ada dua kontainer
        // menempati Bay dan Slot yang sama.
        $occupiedCells = [];

        foreach ($positions as $position) {
            $cellKey = $position['bay'].'-'.$position['slot'];

            if (isset($occupiedCells[$cellKey])) {
                throw ValidationException::withMessages([
                    'positions' => [
                        "Bay {$position['bay']} Slot {$position['slot']} ditempati lebih dari satu kontainer.",
                    ],
                ]);
            }

            $occupiedCells[$cellKey] = true;
        }

        try {
            $result = DB::transaction(function () use (
                $stowagePlan,
                $positions,
                $validated
            ) {
                // Kunci plan selama proses penyimpanan.
                $lockedPlan = StowagePlan::whereKey($stowagePlan->id)
                    ->lockForUpdate()
                    ->firstOrFail();

                // Tentukan nomor snapshot berikutnya.
                $lastSnapshot = StowageSnapshot::where(
                    'stowage_plan_id',
                    $lockedPlan->id
                )->max('snapshot_no');

                $snapshotNo = ($lastSnapshot ?? 0) + 1;

                // Simpan kondisi sebelum perubahan.
                $oldPositions = $lockedPlan->positions()
                    ->with('container')
                    ->get()
                    ->toArray();

                // Hapus posisi lama hanya di dalam transaksi.
                $lockedPlan->positions()->delete();

                // Masukkan posisi terbaru.
                $previousPlacedAt = [];
                foreach ($oldPositions as $oldPosition) {
                    if (! empty($oldPosition['container_id']) && ! empty($oldPosition['created_at'])) {
                        $previousPlacedAt[(int) $oldPosition['container_id']] = $oldPosition['placed_at'] ?? $oldPosition['created_at'];
                    }
                }

                foreach ($positions as $position) {
                    $position['stowage_plan_id'] = $lockedPlan->id;
                    $position['mov'] = $position['mov'] ?? 1;
                    $containerId = (int) ($position['container_id'] ?? 0);
                    $placedAt = $position['placed_at'] ?? ($previousPlacedAt[$containerId] ?? null);
                    unset($position['placed_at']);

                    // Kolom placed_at belum tersedia di semua database lama. Simpan
                    // waktu peletakan pada created_at posisi agar tidak menggagalkan save.
                    if ($placedAt) {
                        $position['created_at'] = Carbon::parse($placedAt);
                    }

                    $lockedPlan->positions()->create($position);
                }

                // Simpan snapshot posisi baru.
                StowageSnapshot::create([
                    'stowage_plan_id' => $lockedPlan->id,
                    'snapshot_no' => $snapshotNo,
                    'payload' => [
                        'meta' => $validated['meta'] ?? [],
                        'previous_positions' => $oldPositions,
                        'positions' => $positions,
                    ],
                    'created_at' => now(),
                ]);

                return [
                    'snapshot_no' => $snapshotNo,
                    'total_positions' => count($positions),
                ];
            });

            return response()->json([
                'success' => true,
                'message' => 'Posisi kontainer berhasil disimpan',
                'data' => $result,
            ]);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'success' => false,
                'message' => 'Gagal menyimpan posisi kontainer',
            ], 500);
        }
    }

    /**
     * GET: Melihat riwayat snapshot.
     */
    public function snapshots(Request $request, int $plan): JsonResponse
    {
        $validated = $request->validate([
            'application_code' => ['required', Rule::in(['PPC', 'LPC'])],
        ]);

        $stowagePlan = StowagePlan::query()
            ->where('application_code', $validated['application_code'])
            ->find($plan);

        if (! $stowagePlan) {
            return response()->json([
                'success' => false,
                'message' => 'Stowage plan tidak ditemukan',
            ], 404);
        }

        $snapshots = StowageSnapshot::where(
            'stowage_plan_id',
            $plan
        )
            ->orderByDesc('snapshot_no')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $snapshots,
        ]);
    }

    public function indexByVoyage(Request $request, int $voyage): JsonResponse
    {
        $voyageData = Voyage::find($voyage);

        if (! $voyageData) {
            return response()->json([
                'success' => false,
                'message' => 'Voyage tidak ditemukan',
            ], 404);
        }

        $validated = $request->validate([
            'application_code' => ['required', Rule::in(['PPC', 'LPC'])],
            'search' => ['nullable', 'string', 'max:120'],
            'created_from' => ['nullable', 'date'],
            'created_to' => ['nullable', 'date', 'after_or_equal:created_from'],
        ]);

        $plans = StowagePlan::query()
            ->where('voyage_id', $voyage)
            ->where('application_code', $validated['application_code'])
            ->when($validated['search'] ?? null, function (Builder $query, string $search): void {
                $query->where('plan_name', 'LIKE', "%{$search}%");
            })
            ->when($validated['created_from'] ?? null, function (Builder $query, string $date): void {
                $query->whereDate('created_at', '>=', $date);
            })
            ->when($validated['created_to'] ?? null, function (Builder $query, string $date): void {
                $query->whereDate('created_at', '<=', $date);
            })
            ->withCount(['positions', 'snapshots'])
            ->orderByDesc('updated_at')
            ->orderByDesc('id')
            ->paginate(15);

        return response()->json([
            'success' => true,
            'message' => 'Daftar Stowage Plan berhasil diambil',
            'data' => $plans,
        ]);
    }

    public function update(Request $request, int $plan): JsonResponse
    {
        $validated = $request->validate([
            'application_code' => ['required', Rule::in(['PPC', 'LPC'])],
        ]);

        $stowagePlan = StowagePlan::query()
            ->whereKey($plan)
            ->where('application_code', $validated['application_code'])
            ->first();

        if (! $stowagePlan) {
            return response()->json([
                'success' => false,
                'message' => 'Stowage plan tidak ditemukan',
            ], 404);
        }

        $validated = $request->validate([
            'plan_name' => [
                'required',
                'string',
                'max:120',
                Rule::unique('stowage_plans', 'plan_name')
                    ->where('application_code', $validated['application_code'])
                    ->where('voyage_id', $stowagePlan->voyage_id)
                    ->where('version_no', $stowagePlan->version_no)
                    ->ignore($stowagePlan->id),
            ],
            'status' => ['required', Rule::in(['DRAFT', 'PUBLISHED', 'ARCHIVED'])],
        ]);

        $stowagePlan->update([
            'plan_name' => $validated['plan_name'],
            'status' => $validated['status'],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Stowage plan berhasil diperbarui',
            'data' => $stowagePlan->fresh(),
        ]);
    }

    public function destroy(Request $request, int $plan): JsonResponse
    {
        $validated = $request->validate([
            'application_code' => ['required', Rule::in(['PPC', 'LPC'])],
        ]);

        $stowagePlan = StowagePlan::query()
            ->whereKey($plan)
            ->where('application_code', $validated['application_code'])
            ->first();

        if (! $stowagePlan) {
            return response()->json([
                'success' => false,
                'message' => 'Stowage plan tidak ditemukan',
            ], 404);
        }

        try {
            DB::transaction(function () use ($stowagePlan): void {
                // Hapus posisi lebih dulu karena stowage_positions.container_id
                // masih membatasi penghapusan containers pada database lama.
                $stowagePlan->positions()->delete();
                $stowagePlan->containers()->delete();
                $stowagePlan->snapshots()->delete();
                $stowagePlan->delete();
            });
        } catch (\Throwable $exception) {
            report($exception);

            return response()->json([
                'success' => false,
                'message' => 'Stowage plan gagal dihapus. Silakan coba lagi.',
            ], 500);
        }

        return response()->json([
            'success' => true,
            'message' => 'Stowage plan berhasil dihapus',
        ]);
    }
}
