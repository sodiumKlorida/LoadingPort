<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Ship extends Model
{
    protected $table = 'ships';

    protected $fillable = [
        'name',
        'code',
    ];

    public function voyages()
    {
        return $this->hasMany(Voyage::class);
    }
}
