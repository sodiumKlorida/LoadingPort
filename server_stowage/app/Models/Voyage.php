<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Voyage extends Model
{
    protected $table = 'voyages';

    protected $fillable = [
        'ship_id',
        'voyage_no',
        'stowage_date',
        'loading_port',
        'destination_port',
        'status',
    ];

    protected $casts = [
        'stowage_date' => 'date:Y-m-d',
    ];

    public function ship()
    {
        return $this->belongsTo(Ship::class);
    }

    public function stowagePlans()
    {
        return $this->hasMany(StowagePlan::class);
    }
}
