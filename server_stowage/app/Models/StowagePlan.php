<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class StowagePlan extends Model
{
    protected $table = 'stowage_plans';

    protected $fillable = [
        'voyage_id',
        'application_code',
        'plan_name',
        'version_no',
        'status',
    ];

    public function voyage()
    {
        return $this->belongsTo(Voyage::class);
    }

    public function positions()
    {
        return $this->hasMany(
            StowagePosition::class,
            'stowage_plan_id'
        );
    }

    public function containers()
    {
        return $this->hasMany(Container::class);
    }

    public function snapshots()
    {
        return $this->hasMany(
            StowageSnapshot::class,
            'stowage_plan_id'
        );
    }
}
