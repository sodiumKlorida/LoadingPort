<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Aplikasi stowage hanya memakai tabel domain (ships, voyages, plans,
     * containers, positions, snapshots). Tabel bawaan Laravel untuk login,
     * cache, session, dan queue tidak dipakai dan dihapus agar database ramping.
     *
     * @var list<string>
     */
    private array $unusedTables = [
        'import_batches',
        'cache_locks',
        'cache',
        'failed_jobs',
        'job_batches',
        'jobs',
        'password_reset_tokens',
        'sessions',
        'users',
    ];

    public function up(): void
    {
        Schema::disableForeignKeyConstraints();

        foreach ($this->unusedTables as $table) {
            Schema::dropIfExists($table);
        }

        Schema::enableForeignKeyConstraints();
    }

    /**
     * Tabel login/cache/queue sengaja tidak dibuat ulang karena memang
     * tidak digunakan oleh aplikasi ini.
     */
    public function down(): void
    {
        //
    }
};
