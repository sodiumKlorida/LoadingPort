<?php

namespace App\Http\Controllers;

class container_controller extends Controller
{
    public function api_container()
    {
        return response()->json([
            'success' => true,
            'data' => [
                'nomor_kontainer' => 'kontainer 1',
                'voyage' => '630E',
                'feet' => '20ft',
                'pelabuhan_awal' => 'surabaya',
                'pelabuhan_tujuan' => 'waingapu',
                'berat' => 20.00,
                'muatan' => 'mente',
                'remarks' => '21',
                'is_uc?' => false,
                'is_soc?' => false,
                'create_at' => '',
                'is_import?' => true,
            ],
        ]);
    }

    public function api_position_cell()
    {
        return response()->json([
            'success' => true,
            'data' => [
                'nomor_kontainer' => 'kontainer 1',
                'voyage' => '630E',
                'feet' => '20ft',
                'pelabuhan_awal' => 'surabaya',
                'pelabuhan_tujuan' => 'waingapu',
                'berat' => 20.00,
                'is_uc?' => false,
                'is_soc?' => false,
                'create_at' => '',
                'nomor_cell' => '113',
            ],
        ]);
    }
}
