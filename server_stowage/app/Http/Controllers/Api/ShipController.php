<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Ship;
use Illuminate\Http\Request;

class ShipController extends Controller
{
    /**
     * Menampilkan seluruh daftar kapal.
     */
    public function index(Request $request)
    {
        try {
            $query = Ship::query();

            // Pencarian berdasarkan nama atau kode kapal
            if ($request->filled('search')) {
                $search = $request->search;

                $query->where(function ($q) use ($search) {
                    $q->where('name', 'LIKE', "%{$search}%")
                        ->orWhere('code', 'LIKE', "%{$search}%");
                });
            }

            $ships = $query
                ->select('id', 'name', 'code')
                ->orderBy('name', 'asc')
                ->get();

            return response()->json([
                'success' => true,
                'message' => 'Daftar kapal berhasil diambil',
                'data' => $ships,
            ], 200);

        } catch (\Exception $e) {

            return response()->json([
                'success' => false,
                'message' => 'Gagal mengambil daftar kapal',
                'error' => $e->getMessage(),
            ], 500);
        }
    }
}
