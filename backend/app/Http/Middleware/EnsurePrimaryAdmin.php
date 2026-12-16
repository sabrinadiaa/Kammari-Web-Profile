<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class EnsurePrimaryAdmin
{
    public function handle(Request $request, Closure $next)
    {
        $admin = $request->attributes->get('adminUser');

        if (!$admin || !((bool) $admin->is_primary_admin)) {
            return response()->json([
                'message' => 'Hanya Admin Utama yang dapat mengelola akun Admin.',
            ], 403);
        }

        return $next($request);
    }
}
