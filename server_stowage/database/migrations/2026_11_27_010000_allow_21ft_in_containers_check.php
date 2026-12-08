<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Izinkan ukuran 21 FT di tabel containers.
     * Constraint lama: CHECK (size_ft IN (20, 40)).
     */
    public function up(): void
    {
        if (DB::getDriverName() !== 'mysql' || ! Schema::hasTable('containers')) {
            return;
        }

        DB::statement('ALTER TABLE containers DROP CHECK chk_size');

        DB::statement(
            'ALTER TABLE containers ADD CONSTRAINT chk_size CHECK (size_ft IN (20, 21, 40))'
        );
    }

    /**
     * Catatan: rollback akan gagal bila masih ada kontainer dengan size_ft = 21.
     */
    public function down(): void
    {
        if (DB::getDriverName() !== 'mysql' || ! Schema::hasTable('containers')) {
            return;
        }

        DB::statement('ALTER TABLE containers DROP CHECK chk_size');

        DB::statement(
            'ALTER TABLE containers ADD CONSTRAINT chk_size CHECK (size_ft IN (20, 40))'
        );
    }
};
