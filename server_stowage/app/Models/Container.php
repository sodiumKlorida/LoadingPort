<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Container extends Model
{
    protected $table = 'containers';

    protected $fillable = [
        'stowage_plan_id',
        'container_no',
        'size_ft',
        'container_type',
        'seal_no',
        'description',
        'commodity',
        'weight_ton',
        'loading_port',
        'destination_port',
        'remarks',
        'source',
    ];

    protected $casts = [
        'size_ft' => 'integer',
        'weight_ton' => 'decimal:3',
    ];

    public function stowagePositions()
    {
        return $this->hasMany(StowagePosition::class);
    }

    public function stowagePlan()
    {
        return $this->belongsTo(StowagePlan::class);
    }
}
