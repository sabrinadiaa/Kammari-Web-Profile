<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class EnsureAdmin
{
    public function handle(Request $request, Closure $next)
    {
        $userId = $request->session()->get('admin_user_id');

        if (!$userId) {
            return $this->unauthorized($request);
        }

        $admin = DB::selectOne("
            SELECT id, full_name, username, email, role,
                   COALESCE(is_primary_admin, 0) AS is_primary_admin
            FROM users
            WHERE id = ?
              AND role = 'ADMIN'
              AND COALESCE(is_active, 1) = 1
            LIMIT 1
        ", [$userId]);

        if (!$admin) {
            $request->session()->forget('admin_user_id');
            return $this->unauthorized($request);
        }

        $request->attributes->set('adminUser', $admin);

        return $next($request);
    }

    private function unauthorized(Request $request)
    {
        if ($request->is('api/*') || $request->expectsJson()) {
            return response()->json(['message' => 'Sesi Admin tidak ditemukan.'], 401);
        }

        return redirect('/admin/login.html');
    }
}
