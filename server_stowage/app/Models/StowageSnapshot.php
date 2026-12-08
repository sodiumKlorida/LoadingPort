<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class StowageSnapshot extends Model
{
    protected $table = 'stowage_snapshots';

    public $timestamps = false;

    protected $fillable = [
        'stowage_plan_id',
        'snapshot_no',
        'payload',
        'created_at',
    ];

    protected $casts = [
        'payload' => 'array',
        'created_at' => 'datetime',
    ];

    public function plan()
    {
        return $this->belongsTo(
            StowagePlan::class,
            'stowage_plan_id'
        );
    }
}
