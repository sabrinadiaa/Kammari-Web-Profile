<?php

use App\Http\Controllers\Api\AdminAccountController;
use App\Http\Controllers\Api\AdminDashboardController;
use App\Http\Controllers\Api\AdminEventController;
use App\Http\Controllers\Api\AdminFacilityController;
use App\Http\Controllers\Api\AdminMenuCategoryController;
use App\Http\Controllers\Api\AdminMenuController;
use App\Http\Controllers\Api\AdminPasswordResetController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\PublicController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->file(public_path('index.html'));
});

Route::prefix('api')->group(function () {
    // Publik
    Route::get('/branches', [PublicController::class, 'branches']);
    Route::get('/menu', [PublicController::class, 'menu']);
    Route::get('/facilities', [PublicController::class, 'facilities']);
    Route::get('/events', [PublicController::class, 'events']);
    Route::get('/audio/{file}', function (string $file) {
        $path = public_path('assets/audio/' . basename($file));
        if (!is_file($path)) {
            abort(404);
        }
        return response()->file($path, [
            'Content-Type' => 'audio/mpeg',
            'Cache-Control' => 'public, max-age=86400',
        ]);
    })->where('file', '[A-Za-z0-9._-]+');

    // Autentikasi, CSRF, & Pemulihan Password
    Route::get('/auth/csrf', [AuthController::class, 'csrf']);
    Route::post('/auth/login', [AuthController::class, 'login']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::post('/auth/password/forgot', [AdminPasswordResetController::class, 'forgot']);
    Route::post('/auth/password/reset', [AdminPasswordResetController::class, 'reset']);

    // Portal Admin (wajib login role ADMIN)
    Route::prefix('admin')->middleware('admin')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::get('/dashboard/summary', [AdminDashboardController::class, 'summary']);

        // Kelola Menu
        Route::get('/menus', [AdminMenuController::class, 'index']);
        Route::get('/menus/{id}', [AdminMenuController::class, 'show']);
        Route::post('/menus', [AdminMenuController::class, 'store']);
        Route::patch('/menus/{id}', [AdminMenuController::class, 'updatePrice']);
        Route::put('/menus/{id}', [AdminMenuController::class, 'update']);
        Route::delete('/menus/{id}', [AdminMenuController::class, 'destroy']);
        Route::post('/menu-images', [AdminMenuController::class, 'uploadImage']);

        // Kelola Kategori Menu
        Route::get('/menu-categories', [AdminMenuCategoryController::class, 'index']);
        Route::get('/menu-categories/{id}', [AdminMenuCategoryController::class, 'show']);
        Route::post('/menu-categories', [AdminMenuCategoryController::class, 'store']);
        Route::put('/menu-categories/{id}', [AdminMenuCategoryController::class, 'update']);
        Route::delete('/menu-categories/{id}', [AdminMenuCategoryController::class, 'destroy']);

        // Kelola Event & Media
        Route::get('/events', [AdminEventController::class, 'index']);
        Route::get('/events/{id}', [AdminEventController::class, 'show']);
        Route::post('/events', [AdminEventController::class, 'store']);
        Route::put('/events/{id}', [AdminEventController::class, 'update']);
        Route::delete('/events/{id}', [AdminEventController::class, 'destroy']);
        Route::post('/event-media', [AdminEventController::class, 'uploadMedia']);

        // Kelola Fasilitas & Foto
        Route::get('/facility-management', [AdminFacilityController::class, 'index']);
        Route::get('/facility-management/{id}', [AdminFacilityController::class, 'show']);
        Route::post('/facility-management', [AdminFacilityController::class, 'store']);
        Route::put('/facility-management/{id}', [AdminFacilityController::class, 'update']);
        Route::delete('/facility-management/{id}', [AdminFacilityController::class, 'destroy']);
        Route::post('/facility-images', [AdminFacilityController::class, 'uploadImage']);

        // Manajemen Akun Admin (Khusus Admin Utama)
        Route::prefix('accounts')->middleware('primary.admin')->group(function () {
            Route::get('/', [AdminAccountController::class, 'index']);
            Route::post('/', [AdminAccountController::class, 'store']);
            Route::put('/{id}', [AdminAccountController::class, 'update']);
            Route::put('/{id}/password', [AdminAccountController::class, 'resetPassword']);
            Route::delete('/{id}', [AdminAccountController::class, 'destroy']);
        });
    });
});
