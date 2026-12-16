<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function csrf()
    {
        return response()
            ->json([
                'headerName' => 'X-CSRF-TOKEN',
                'token' => csrf_token(),
            ])
            ->header('Cache-Control', 'no-store');
    }

    public function login(Request $request)
    {
        $identifier = trim((string) $request->input('email', ''));
        $password = (string) $request->input('password', '');

        if ($identifier === '' || $password === '') {
            return response()->json(['message' => 'Username atau email dan password wajib diisi.'], 401);
        }

        $user = DB::selectOne("
            SELECT id, full_name, username, email, password, role,
                   COALESCE(is_primary_admin, 0) AS is_primary_admin
            FROM users
            WHERE (LOWER(email) = LOWER(?) OR LOWER(username) = LOWER(?))
              AND role = 'ADMIN'
              AND COALESCE(is_active, 1) = 1
            LIMIT 1
        ", [$identifier, $identifier]);

        if (!$user || !Hash::check($password, $user->password)) {
            return response()->json(['message' => 'Username/email atau password salah, atau akun tidak aktif.'], 401);
        }

        $request->session()->regenerate();
        $request->session()->put('admin_user_id', (int) $user->id);

        return response()->noContent();
    }

    public function logout(Request $request)
    {
        $request->session()->forget('admin_user_id');
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }

    public function me(Request $request)
    {
        $admin = $request->attributes->get('adminUser');

        return response()
            ->json([
                'id' => (int) $admin->id,
                'fullName' => $admin->full_name,
                'username' => $admin->username,
                'email' => $admin->email,
                'role' => $admin->role,
                'isPrimaryAdmin' => (bool) $admin->is_primary_admin,
            ])
            ->header('Cache-Control', 'no-store');
    }
}
