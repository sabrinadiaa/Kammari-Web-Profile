<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class AdminPasswordResetController extends Controller
{
    public function forgot(Request $request)
    {
        $email = strtolower(trim((string) $request->input('email', '')));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return response()->json(['message' => 'Email tidak valid.'], 400);
        }

        $user = DB::selectOne("
            SELECT id FROM users
            WHERE LOWER(email) = ? AND role = 'ADMIN' AND COALESCE(is_active, 1) = 1
            LIMIT 1
        ", [$email]);

        if ($user) {
            $rawToken = Str::random(64);
            $tokenHash = hash('sha256', $rawToken);
            $expiresAt = date('Y-m-d H:i:s', time() + 3600);

            DB::delete("DELETE FROM password_reset_tokens WHERE user_id = ?", [$user->id]);
            DB::insert("
                INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
                VALUES (?, ?, ?)
            ", [$user->id, $tokenHash, $expiresAt]);

            Log::info('Tautan reset password Admin Kammari', [
                'email' => $email,
                'url' => url('/admin/reset-password.html?token=' . $rawToken),
            ]);
        }

        return response()->json([
            'message' => 'Jika email terdaftar, tautan pemulihan akan dikirim.',
        ]);
    }

    public function reset(Request $request)
    {
        $rawToken = trim((string) $request->input('token', ''));
        $password = (string) $request->input('password', '');

        if ($rawToken === '') {
            return response()->json(['message' => 'Token reset tidak valid.'], 400);
        }

        if (strlen($password) < 8) {
            return response()->json(['message' => 'Password minimal 8 karakter.'], 400);
        }

        $tokenHash = hash('sha256', $rawToken);
        $record = DB::selectOne("
            SELECT user_id, expires_at
            FROM password_reset_tokens
            WHERE token_hash = ?
            LIMIT 1
        ", [$tokenHash]);

        if (!$record || strtotime($record->expires_at) < time()) {
            return response()->json(['message' => 'Token reset tidak valid atau sudah kedaluwarsa.'], 400);
        }

        DB::update("UPDATE users SET password = ? WHERE id = ? AND role = 'ADMIN'", [
            Hash::make($password),
            $record->user_id,
        ]);

        DB::delete("DELETE FROM password_reset_tokens WHERE user_id = ?", [$record->user_id]);

        return response()->json(['message' => 'Password berhasil diperbarui.']);
    }
}
