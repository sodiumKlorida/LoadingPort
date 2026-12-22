<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class StowagePosition extends Model
{
    protected $table = 'stowage_positions';

    protected $fillable = [
        'stowage_plan_id',
        'container_id',
        'bay',
        'slot',
        'cell_no',
        'row_no',
        'tier',
        'dir40',
        'mov',
        'created_at',
    ];

    protected $casts = [
        'bay' => 'integer',
        'slot' => 'integer',
        'row_no' => 'integer',
        'tier' => 'integer',
        'mov' => 'integer',
    ];

    public function plan()
    {
        return $this->belongsTo(
            StowagePlan::class,
            'stowage_plan_id'
        );
    }

    public function container()
    {
        return $this->belongsTo(Container::class);
    }
}
