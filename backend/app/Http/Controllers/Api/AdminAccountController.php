<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class AdminAccountController extends Controller
{
    public function index()
    {
        $rows = DB::select("
            SELECT id, full_name AS fullName, username, email, role,
                   COALESCE(is_active, 1) AS isActive,
                   COALESCE(is_primary_admin, 0) AS isPrimaryAdmin,
                   created_at AS createdAt
            FROM users
            WHERE role = 'ADMIN'
            ORDER BY is_primary_admin DESC, full_name, id
        ");

        $result = array_map(fn ($r) => [
            'id' => (int) $r->id,
            'fullName' => $r->fullName,
            'username' => $r->username,
            'email' => $r->email,
            'role' => $r->role,
            'isActive' => (bool) $r->isActive,
            'isPrimaryAdmin' => (bool) $r->isPrimaryAdmin,
            'createdAt' => $r->createdAt,
        ], $rows);

        return response()->json($result);
    }

    public function store(Request $request)
    {
        [$error, $data] = $this->validateInput($request, true);
        if ($error) {
            return $error;
        }

        $dup = DB::selectOne("
            SELECT id FROM users
            WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)
            LIMIT 1
        ", [$data['username'], $data['email']]);

        if ($dup) {
            return response()->json(['message' => 'Username atau email sudah digunakan.'], 409);
        }

        DB::insert("
            INSERT INTO users (full_name, username, email, password, role, is_active, is_primary_admin)
            VALUES (?, ?, ?, ?, 'ADMIN', ?, 0)
        ", [
            $data['fullName'],
            $data['username'],
            $data['email'],
            Hash::make($data['password']),
            $data['isActive'],
        ]);

        $id = DB::getPdo()->lastInsertId();

        return response()->json([
            'id' => (int) $id,
            'message' => 'Akun Admin berhasil dibuat.',
        ], 201);
    }

    public function update(Request $request, int $id)
    {
        $existing = DB::selectOne("
            SELECT id, COALESCE(is_primary_admin, 0) AS is_primary_admin
            FROM users WHERE id = ? AND role = 'ADMIN' LIMIT 1
        ", [$id]);

        if (!$existing) {
            return response()->json(['message' => 'Akun Admin tidak ditemukan.'], 404);
        }

        [$error, $data] = $this->validateInput($request, false);
        if ($error) {
            return $error;
        }

        if ((int) $existing->is_primary_admin === 1 && $data['isActive'] === 0) {
            return response()->json(['message' => 'Admin Utama tidak dapat dinonaktifkan.'], 409);
        }

        $dup = DB::selectOne("
            SELECT id FROM users
            WHERE (LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)) AND id <> ?
            LIMIT 1
        ", [$data['username'], $data['email'], $id]);

        if ($dup) {
            return response()->json(['message' => 'Username atau email sudah digunakan.'], 409);
        }

        DB::update("
            UPDATE users
            SET full_name = ?, username = ?, email = ?, is_active = ?
            WHERE id = ? AND role = 'ADMIN'
        ", [$data['fullName'], $data['username'], $data['email'], $data['isActive'], $id]);

        return response()->noContent();
    }

    public function resetPassword(Request $request, int $id)
    {
        $password = (string) $request->input('password', '');
        if (strlen($password) < 8) {
            return response()->json(['message' => 'Password minimal 8 karakter.'], 400);
        }

        $exists = DB::selectOne("SELECT id FROM users WHERE id = ? AND role = 'ADMIN' LIMIT 1", [$id]);
        if (!$exists) {
            return response()->json(['message' => 'Akun Admin tidak ditemukan.'], 404);
        }

        DB::update("UPDATE users SET password = ? WHERE id = ? AND role = 'ADMIN'", [
            Hash::make($password),
            $id,
        ]);

        return response()->noContent();
    }

    public function destroy(Request $request, int $id)
    {
        $current = $request->attributes->get('adminUser');
        if ($current && (int) $current->id === $id) {
            return response()->json(['message' => 'Admin yang sedang login tidak dapat menghapus akunnya sendiri.'], 409);
        }

        $target = DB::selectOne("
            SELECT id, COALESCE(is_primary_admin, 0) AS is_primary_admin
            FROM users WHERE id = ? AND role = 'ADMIN' LIMIT 1
        ", [$id]);

        if (!$target) {
            return response()->json(['message' => 'Akun Admin tidak ditemukan.'], 404);
        }

        if ((int) $target->is_primary_admin === 1) {
            return response()->json(['message' => 'Admin Utama tidak dapat dihapus.'], 409);
        }

        DB::delete("DELETE FROM users WHERE id = ? AND role = 'ADMIN'", [$id]);

        return response()->noContent();
    }

    private function validateInput(Request $request, bool $requirePassword): array
    {
        $fullName = trim((string) $request->input('fullName', ''));
        if ($fullName === '' || mb_strlen($fullName) > 150) {
            return [response()->json(['message' => 'Nama lengkap wajib diisi (maks. 150 karakter).'], 400), null];
        }

        $username = strtolower(trim((string) $request->input('username', '')));
        if (!preg_match('/^[a-zA-Z0-9._-]{3,40}$/', $username)) {
            return [response()->json(['message' => 'Username harus 3–40 karakter dan hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung.'], 400), null];
        }

        $email = strtolower(trim((string) $request->input('email', '')));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 190) {
            return [response()->json(['message' => 'Email tidak valid.'], 400), null];
        }

        $password = (string) $request->input('password', '');
        if ($requirePassword && strlen($password) < 8) {
            return [response()->json(['message' => 'Password minimal 8 karakter.'], 400), null];
        }

        return [null, [
            'fullName' => $fullName,
            'username' => $username,
            'email' => $email,
            'password' => $password,
            'isActive' => $request->input('isActive', true) ? 1 : 0,
        ]];
    }
}
