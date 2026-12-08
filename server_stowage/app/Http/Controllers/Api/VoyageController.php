<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Voyage;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class VoyageController extends Controller
{
    // GET: Daftar voyage
    public function index(Request $request)
    {
        $query = Voyage::with('ship:id,name,code');

        if ($request->filled('ship_id')) {
            $query->where('ship_id', $request->ship_id);
        }

        if ($request->filled('search')) {
            $search = $request->search;

            $query->where('voyage_no', 'LIKE', "%{$search}%");
        }

        return response()->json([
            'success' => true,
            'message' => 'Daftar voyage berhasil diambil',
            'data' => $query->orderByDesc('id')->get(),
        ]);
    }

    // GET: Detail voyage
    public function show($id)
    {
        $voyage = Voyage::with('ship:id,name,code')
            ->find($id);

        if (! $voyage) {
            return response()->json([
                'success' => false,
                'message' => 'Voyage tidak ditemukan',
            ], 404);
        }

        return response()->json([
            'success' => true,
            'data' => $voyage,
        ]);
    }

    // POST: Tambah voyage
    public function store(Request $request)
    {
        $validated = $request->validate([
            'ship_id' => ['required', 'exists:ships,id'],
            'voyage_no' => ['required', 'string', 'max:50'],
            'stowage_date' => ['nullable', 'date'],
            'loading_port' => ['nullable', 'string', 'max:100'],
            'destination_port' => ['nullable', 'string', 'max:100'],
            'status' => [
                'nullable',
                Rule::in(['DRAFT', 'ACTIVE', 'CLOSED']),
            ],
        ]);

        $exists = Voyage::where('ship_id', $validated['ship_id'])
            ->where('voyage_no', $validated['voyage_no'])
            ->exists();

        if ($exists) {
            return response()->json([
                'success' => false,
                'message' => 'Nomor voyage sudah terdaftar untuk kapal ini',
            ], 422);
        }

        $voyage = Voyage::create($validated);

        return response()->json([
            'success' => true,
            'message' => 'Voyage berhasil dibuat',
            'data' => $voyage->load('ship:id,name,code'),
        ], 201);
    }

    // PUT: Ubah voyage
    public function update(Request $request, $id)
    {
        $voyage = Voyage::find($id);

        if (! $voyage) {
            return response()->json([
                'success' => false,
                'message' => 'Voyage tidak ditemukan',
            ], 404);
        }

        $validated = $request->validate([
            'ship_id' => ['sometimes', 'required', 'exists:ships,id'],
            'voyage_no' => ['sometimes', 'required', 'string', 'max:50'],
            'stowage_date' => ['nullable', 'date'],
            'loading_port' => ['nullable', 'string', 'max:100'],
            'destination_port' => ['nullable', 'string', 'max:100'],
            'status' => [
                'sometimes',
                Rule::in(['DRAFT', 'ACTIVE', 'CLOSED']),
            ],
        ]);

        $shipId = $validated['ship_id'] ?? $voyage->ship_id;
        $voyageNo = $validated['voyage_no'] ?? $voyage->voyage_no;

        $exists = Voyage::where('ship_id', $shipId)
            ->where('voyage_no', $voyageNo)
            ->where('id', '!=', $voyage->id)
            ->exists();

        if ($exists) {
            return response()->json([
                'success' => false,
                'message' => 'Nomor voyage sudah digunakan',
            ], 422);
        }

        $voyage->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'Voyage berhasil diperbarui',
            'data' => $voyage->load('ship:id,name,code'),
        ]);
    }

    // DELETE: Hapus voyage
    public function destroy($id)
    {
        $voyage = Voyage::find($id);

        if (! $voyage) {
            return response()->json([
                'success' => false,
                'message' => 'Voyage tidak ditemukan',
            ], 404);
        }

        if ($voyage->stowagePlans()->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'Voyage masih memiliki stowage plan',
            ], 409);
        }

        $voyage->delete();

        return response()->json([
            'success' => true,
            'message' => 'Voyage berhasil dihapus',
        ]);
    }
}
