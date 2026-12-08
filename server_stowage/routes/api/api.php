<?php

use App\Http\Controllers\Api\ContainerController;
use App\Http\Controllers\Api\ShipController;
use App\Http\Controllers\Api\StowagePlanController;
use App\Http\Controllers\Api\VoyageController;
use Illuminate\Support\Facades\Route;

Route::get(
    '/voyages/{voyage}/plans',
    [StowagePlanController::class, 'indexByVoyage']
);

Route::get('/plans', [StowagePlanController::class, 'index']);
Route::post('/plans', [StowagePlanController::class, 'storeForApplication']);

// Membuat plan
Route::post(
    '/voyages/{voyage}/plans',
    [StowagePlanController::class, 'store']
);

// Mengambil posisi
Route::get(
    '/plans/{plan}/positions',
    [StowagePlanController::class, 'positions']
);

// Menyimpan posisi
Route::put(
    '/plans/{plan}/positions',
    [StowagePlanController::class, 'savePositions']
);

Route::put('/plans/{plan}', [StowagePlanController::class, 'update']);
Route::delete('/plans/{plan}', [StowagePlanController::class, 'destroy']);

// Riwayat snapshot
Route::get(
    '/plans/{plan}/snapshots',
    [StowagePlanController::class, 'snapshots']
);

Route::get('/plans/{plan}/containers', [ContainerController::class, 'index']);
Route::post('/plans/{plan}/containers', [ContainerController::class, 'store']);
Route::post('/plans/{plan}/containers/import', [ContainerController::class, 'import']);
Route::delete('/plans/{plan}/containers/reset', [ContainerController::class, 'reset']);
Route::get('/plans/{plan}/containers/{id}', [ContainerController::class, 'show']);
Route::put('/plans/{plan}/containers/{id}', [ContainerController::class, 'update']);
Route::delete('/plans/{plan}/containers/{id}', [ContainerController::class, 'destroy']);

Route::get('/voyages', [VoyageController::class, 'index']);
Route::get('/voyages/{id}', [VoyageController::class, 'show']);
Route::post('/voyages', [VoyageController::class, 'store']);
Route::put('/voyages/{id}', [VoyageController::class, 'update']);
Route::delete('/voyages/{id}', [VoyageController::class, 'destroy']);

Route::get('/ships', [ShipController::class, 'index']);
