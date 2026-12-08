<?php

namespace Database\Seeders;

use App\Models\Ship;
use Illuminate\Database\Seeder;

class ShipSeeder extends Seeder
{
    public function run(): void
    {
        Ship::updateOrCreate(
            ['code' => 'PPC'],
            ['name' => 'PRAKASA PACIFIC']
        );
    }
}
