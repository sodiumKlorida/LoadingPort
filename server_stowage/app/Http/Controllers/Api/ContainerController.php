<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\StowagePlan;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ContainerController extends Controller
{
    public function index(Request $request, int $plan)
    {
        $stowagePlan = $this->resolvePlan($request, $plan);
        $query = $stowagePlan->containers();

        if ($request->filled('search')) {
            $search = strtoupper(trim($request->search));
            $query->where(function ($q) use ($search): void {
                $q->where('container_no', 'LIKE', "%{$search}%")
                    ->orWhere('description', 'LIKE', "%{$search}%");
            });
        }

        if ($request->filled('size_ft')) {
            $query->where('size_ft', $request->size_ft);
        }

        return response()->json([
            'success' => true,
            'message' => 'Daftar kontainer berhasil diambil',
            'data' => $query->orderBy('container_no')
                ->paginate(min(max((int) $request->input('per_page', 500), 1), 500)),
        ]);
    }

    public function show(Request $request, int $plan, int $id)
    {
        $stowagePlan = $this->resolvePlan($request, $plan);
        $container = $stowagePlan->containers()->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $container,
        ]);
    }

    public function store(Request $request, int $plan)
    {
        $stowagePlan = $this->resolvePlan($request, $plan);
        $validated = $request->validate([
            'container_no' => [
                'required',
                'string',
                'max:20',
                Rule::unique('containers', 'container_no')
                    ->where('stowage_plan_id', $stowagePlan->id),
            ],
            'size_ft' => ['required', 'integer', Rule::in([20, 21, 40])],
            'container_type' => ['nullable', 'string', 'max:20'],
            'seal_no' => ['nullable', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:255'],
            'commodity' => ['nullable', 'string', 'max:255'],
            'weight_ton' => ['nullable', 'numeric', 'min:0'],
            'loading_port' => ['nullable', 'string', 'max:100'],
            'destination_port' => ['nullable', 'string', 'max:100'],
            'remarks' => ['nullable', 'string'],
        ]);

        $validated['container_no'] = strtoupper(
            preg_replace('/\s+/', '', $validated['container_no'])
        );

        if ($stowagePlan->containers()
            ->where('container_no', $validated['container_no'])
            ->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'Nomor kontainer sudah terdaftar pada plan ini',
            ], 422);
        }

        $validated['source'] = 'MANUAL';
        $container = $stowagePlan->containers()->create($validated);

        return response()->json([
            'success' => true,
            'message' => 'Kontainer berhasil ditambahkan',
            'data' => $container,
        ], 201);
    }

    public function update(Request $request, int $plan, int $id)
    {
        $stowagePlan = $this->resolvePlan($request, $plan);
        $container = $stowagePlan->containers()->findOrFail($id);
        $currentSize = (int) $container->size_ft;

        $validated = $request->validate([
            'container_no' => [
                'sometimes',
                'required',
                'string',
                'max:20',
                Rule::unique('containers', 'container_no')
                    ->where('stowage_plan_id', $stowagePlan->id)
                    ->ignore($id),
            ],
            'size_ft' => [
                'sometimes',
                'required',
                'integer',
                Rule::in([20, 21, 40]),
                function ($attribute, $value, $fail) use ($currentSize): void {
                    $requestedSize = (int) $value;
                    if ($requestedSize === $currentSize) {
                        return;
                    }

                    if (! in_array($currentSize, [20, 21], true)
                        || ! in_array($requestedSize, [20, 21], true)) {
                        $fail('Ukuran 40 FT tidak dapat diubah lewat update. Buat/hapus sebagai penempatan 2 bay dengan arah Depan/Belakang.');
                    }
                },
            ],
            'container_type' => ['nullable', 'string', 'max:20'],
            'seal_no' => ['nullable', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:255'],
            'commodity' => ['nullable', 'string', 'max:255'],
            'weight_ton' => ['nullable', 'numeric', 'min:0'],
            'loading_port' => ['nullable', 'string', 'max:100'],
            'destination_port' => ['nullable', 'string', 'max:100'],
            'remarks' => ['nullable', 'string'],
        ]);

        if (isset($validated['container_no'])) {
            $validated['container_no'] = strtoupper(
                preg_replace('/\s+/', '', $validated['container_no'])
            );

            if ($stowagePlan->containers()
                ->where('container_no', $validated['container_no'])
                ->where('id', '!=', $id)
                ->exists()) {
                return response()->json([
                    'success' => false,
                    'message' => 'Nomor kontainer sudah digunakan pada plan ini',
                ], 422);
            }
        }

        $container->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'Kontainer berhasil diperbarui',
            'data' => $container->fresh(),
        ]);
    }

    public function destroy(Request $request, int $plan, int $id)
    {
        $stowagePlan = $this->resolvePlan($request, $plan);
        $container = $stowagePlan->containers()->findOrFail($id);

        if ($container->stowagePositions()->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'Kontainer masih digunakan dalam stowage plan',
            ], 409);
        }

        $container->delete();

        return response()->json([
            'success' => true,
            'message' => 'Kontainer berhasil dihapus',
        ]);
    }

    public function import(Request $request, int $plan)
    {
        $stowagePlan = $this->resolvePlan($request, $plan);
        $validated = $request->validate([
            'containers' => ['required', 'array', 'min:1'],
            'containers.*.container_no' => ['required', 'string', 'max:20'],
            'containers.*.size_ft' => ['required', 'integer', Rule::in([20, 21, 40])],
            'containers.*.container_type' => ['nullable', 'string', 'max:20'],
            'containers.*.weight_ton' => ['nullable', 'numeric', 'min:0'],
            'containers.*.description' => ['nullable', 'string', 'max:255'],
            'containers.*.commodity' => ['nullable', 'string', 'max:255'],
            'containers.*.seal_no' => ['nullable', 'string', 'max:80'],
            'containers.*.remarks' => ['nullable', 'string'],
            'containers.*.loading_port' => ['nullable', 'string', 'max:100'],
            'containers.*.destination_port' => ['nullable', 'string', 'max:100'],
        ]);

        $inserted = 0;
        $skipped = 0;
        $failed = 0;

        DB::transaction(function () use ($validated, $stowagePlan, &$inserted, &$skipped, &$failed): void {
            foreach ($validated['containers'] as $row) {
                $number = strtoupper(preg_replace('/[^A-Z0-9]/', '', $row['container_no']));

                if (! preg_match('/^[A-Z]{4}\d{7}$/', $number)) {
                    $failed++;

                    continue;
                }

                if ($stowagePlan->containers()->where('container_no', $number)->exists()) {
                    $skipped++;

                    continue;
                }

                $row['container_no'] = $number;
                $row['source'] = 'IMPORT';
                $stowagePlan->containers()->create($row);
                $inserted++;
            }
        });

        return response()->json([
            'success' => true,
            'message' => 'Import kontainer selesai',
            'data' => [
                'total_rows' => count($validated['containers']),
                'inserted' => $inserted,
                'skipped_duplicates' => $skipped,
                'failed' => $failed,
            ],
        ]);
    }

    public function reset(Request $request, int $plan)
    {
        $stowagePlan = $this->resolvePlan($request, $plan);
        $result = DB::transaction(function () use ($stowagePlan): array {
            $deletedPositions = $stowagePlan->positions()->delete();
            $deletedContainers = $stowagePlan->containers()->delete();

            return [
                'deleted_positions' => $deletedPositions,
                'deleted_containers' => $deletedContainers,
            ];
        });

        return response()->json([
            'success' => true,
            'message' => 'Daftar kontainer plan berhasil dikosongkan.',
            'data' => $result,
        ]);
    }

    private function resolvePlan(Request $request, int $plan): StowagePlan
    {
        $scope = $request->validate([
            'application_code' => ['required', Rule::in(['PPC', 'LPC'])],
        ]);

        return StowagePlan::query()
            ->where('application_code', $scope['application_code'])
            ->findOrFail($plan);
    }
}
