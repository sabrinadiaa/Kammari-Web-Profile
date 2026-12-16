<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AdminEventController extends Controller
{
    private const STATUSES = ['draft', 'upcoming', 'completed'];

    public function index(Request $request)
    {
        $branch = trim((string) $request->query('branch', ''));

        $sql = "
            SELECT e.id, e.branch_id AS branchId, b.name AS branchName,
                   e.title, e.slug, e.description,
                   e.start_at AS startAt, e.end_at AS endAt,
                   e.poster, e.video, e.registration_url AS registrationUrl,
                   e.status
            FROM events e
            LEFT JOIN branches b ON b.id = e.branch_id
        ";

        if ($branch !== '') {
            if (!in_array($branch, ['gresik', 'surabaya'], true)) {
                return response()->json(['message' => 'Cabang tidak valid'], 400);
            }
            $rows = DB::select($sql . " WHERE b.slug = ? ORDER BY e.start_at DESC, e.id DESC", [$branch]);
        } else {
            $rows = DB::select($sql . " ORDER BY e.start_at DESC, e.id DESC");
        }

        return response()->json($rows);
    }

    public function show(int $id)
    {
        $r = DB::selectOne("
            SELECT id, branch_id, title, slug, description,
                   start_at, end_at, poster, video, registration_url, status
            FROM events WHERE id = ? LIMIT 1
        ", [$id]);

        if (!$r) {
            return response()->json(['message' => 'Event tidak ditemukan'], 404);
        }

        return response()->json([
            'id' => (int) $r->id,
            'branchId' => $r->branch_id !== null ? (int) $r->branch_id : null,
            'title' => $r->title,
            'slug' => $r->slug,
            'description' => $r->description,
            'startAt' => $r->start_at,
            'endAt' => $r->end_at,
            'poster' => $r->poster,
            'video' => $r->video,
            'registrationUrl' => $r->registration_url,
            'status' => $r->status,
        ]);
    }

    public function store(Request $request)
    {
        [$error, $data] = $this->validateInput($request);
        if ($error) {
            return $error;
        }

        if (DB::selectOne("SELECT id FROM events WHERE slug = ? LIMIT 1", [$data['slug']])) {
            return response()->json(['message' => 'Judul atau slug event sudah digunakan'], 409);
        }

        DB::insert("
            INSERT INTO events
                (branch_id, title, slug, description, start_at, end_at, poster, video, registration_url, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ", [
            $data['branchId'], $data['title'], $data['slug'], $data['description'],
            $data['startAt'], $data['endAt'], $data['poster'], $data['video'],
            $data['registrationUrl'], $data['status'],
        ]);

        return response()->json([
            'message' => 'Event berhasil ditambahkan',
            'title' => $data['title'],
            'slug' => $data['slug'],
        ], 201);
    }

    public function update(Request $request, int $id)
    {
        if (!DB::selectOne("SELECT id FROM events WHERE id = ? LIMIT 1", [$id])) {
            return response()->json(['message' => 'Event tidak ditemukan'], 404);
        }

        [$error, $data] = $this->validateInput($request);
        if ($error) {
            return $error;
        }

        if (DB::selectOne("SELECT id FROM events WHERE slug = ? AND id <> ? LIMIT 1", [$data['slug'], $id])) {
            return response()->json(['message' => 'Judul atau slug event sudah digunakan'], 409);
        }

        DB::update("
            UPDATE events
            SET branch_id = ?, title = ?, slug = ?, description = ?,
                start_at = ?, end_at = ?, poster = ?, video = ?,
                registration_url = ?, status = ?
            WHERE id = ?
        ", [
            $data['branchId'], $data['title'], $data['slug'], $data['description'],
            $data['startAt'], $data['endAt'], $data['poster'], $data['video'],
            $data['registrationUrl'], $data['status'], $id,
        ]);

        return response()->noContent();
    }

    public function destroy(int $id)
    {
        if (!DB::selectOne("SELECT id FROM events WHERE id = ? LIMIT 1", [$id])) {
            return response()->json(['message' => 'Event tidak ditemukan'], 404);
        }

        DB::update("UPDATE events SET status = 'cancelled' WHERE id = ?", [$id]);

        return response()->noContent();
    }

    public function uploadMedia(Request $request)
    {
        $type = (string) $request->input('type', '');
        if (!in_array($type, ['poster', 'video'], true)) {
            return response()->json(['message' => 'Tipe media tidak valid'], 400);
        }

        $file = $request->file('file');
        if (!$file || !$file->isValid()) {
            return response()->json(['message' => 'File tidak dapat dibaca'], 400);
        }

        $maxSize = $type === 'poster' ? 5 * 1024 * 1024 : 50 * 1024 * 1024;
        if ($file->getSize() > $maxSize) {
            return response()->json([
                'message' => $type === 'poster' ? 'Poster maksimal 5 MB' : 'Video maksimal 50 MB',
            ], 413);
        }

        $mime = $file->getMimeType();
        $ext = $type === 'poster'
            ? match ($mime) {
                'image/jpeg' => 'jpg',
                'image/png' => 'png',
                'image/webp' => 'webp',
                default => null,
            }
            : match ($mime) {
                'video/mp4' => 'mp4',
                'video/webm' => 'webm',
                default => null,
            };

        if ($ext === null) {
            return response()->json(['message' => 'Format media tidak didukung'], 415);
        }

        $dir = public_path('uploads/events');
        if (!is_dir($dir)) {
            mkdir($dir, 0755, true);
        }

        $filename = Str::uuid()->toString() . '.' . $ext;
        $file->move($dir, $filename);

        return response()->json([
            'message' => 'Media berhasil diunggah',
            'url' => '/uploads/events/' . $filename,
        ]);
    }

    private function validateInput(Request $request): array
    {
        $title = trim((string) $request->input('title', ''));
        if ($title === '' || mb_strlen($title) > 255) {
            return [response()->json(['message' => 'Judul event wajib diisi, maksimal 255 karakter'], 400), null];
        }

        $slug = Str::slug($title);
        if ($slug === '' || mb_strlen($slug) > 255) {
            return [response()->json(['message' => 'Judul menghasilkan slug tidak valid'], 400), null];
        }

        $startRaw = (string) $request->input('startAt', '');
        $endRaw = (string) $request->input('endAt', '');
        $startTs = strtotime($startRaw);
        $endTs = strtotime($endRaw);

        if (!$startRaw || !$endRaw || $startTs === false || $endTs === false || $endTs <= $startTs) {
            return [response()->json(['message' => 'Waktu selesai harus setelah waktu mulai'], 400), null];
        }

        $branchId = $request->input('branchId');
        $branchId = ($branchId === null || $branchId === '') ? null : (int) $branchId;
        if ($branchId !== null) {
            if (!DB::selectOne("SELECT id FROM branches WHERE id = ? AND is_active = 1 LIMIT 1", [$branchId])) {
                return [response()->json(['message' => 'Cabang tidak valid'], 400), null];
            }
        }

        $status = strtolower(trim((string) $request->input('status', 'draft')));
        if (!in_array($status, self::STATUSES, true)) {
            return [response()->json(['message' => 'Status event tidak valid'], 400), null];
        }

        $regUrl = trim((string) $request->input('registrationUrl', ''));
        $regUrl = $regUrl === '' ? null : $regUrl;
        if ($regUrl !== null && (!preg_match('/^https?:\/\/\S+$/i', $regUrl) || mb_strlen($regUrl) > 1000)) {
            return [response()->json(['message' => 'Link pendaftaran harus menggunakan HTTP atau HTTPS'], 400), null];
        }

        $desc = trim((string) $request->input('description', ''));
        $poster = trim((string) $request->input('poster', ''));
        $video = trim((string) $request->input('video', ''));

        return [null, [
            'branchId' => $branchId,
            'title' => $title,
            'slug' => $slug,
            'description' => $desc === '' ? null : $desc,
            'startAt' => date('Y-m-d H:i:s', $startTs),
            'endAt' => date('Y-m-d H:i:s', $endTs),
            'poster' => $poster === '' ? null : $poster,
            'video' => $video === '' ? null : $video,
            'registrationUrl' => $regUrl,
            'status' => $status,
        ]];
    }
}
