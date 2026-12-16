<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AdminFacilityController extends Controller
{
    public function index(Request $request)
    {
        $branch = trim((string) $request->query('branch', ''));

        $sql = "
            SELECT f.id, f.branch_id, b.name AS branch_name,
                   f.name, f.description, f.image, f.icon,
                   f.type, f.is_available, f.sort_order
            FROM branch_facilities f
            JOIN branches b ON b.id = f.branch_id
        ";

        if ($branch !== '') {
            if (!in_array($branch, ['gresik', 'surabaya'], true)) {
                return response()->json(['message' => 'Cabang tidak valid'], 400);
            }
            $rows = DB::select($sql . " WHERE b.slug = ? ORDER BY b.id, f.sort_order, f.id", [$branch]);
        } else {
            $rows = DB::select($sql . " ORDER BY b.id, f.sort_order, f.id");
        }

        return response()->json(array_map([$this, 'mapRow'], $rows));
    }

    public function show(int $id)
    {
        $row = DB::selectOne("
            SELECT f.id, f.branch_id, b.name AS branch_name,
                   f.name, f.description, f.image, f.icon,
                   f.type, f.is_available, f.sort_order
            FROM branch_facilities f
            JOIN branches b ON b.id = f.branch_id
            WHERE f.id = ? LIMIT 1
        ", [$id]);

        if (!$row) {
            return response()->json(['message' => 'Fasilitas tidak ditemukan'], 404);
        }

        return response()->json($this->mapRow($row));
    }

    public function store(Request $request)
    {
        [$error, $data] = $this->validateInput($request);
        if ($error) {
            return $error;
        }

        $dup = DB::selectOne("
            SELECT id FROM branch_facilities
            WHERE branch_id = ? AND LOWER(name) = LOWER(?) LIMIT 1
        ", [$data['branchId'], $data['name']]);
        if ($dup) {
            return response()->json(['message' => 'Fasilitas dengan nama tersebut sudah ada di cabang ini'], 409);
        }

        DB::insert("
            INSERT INTO branch_facilities
                (branch_id, name, description, image, icon, type, is_available, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ", [
            $data['branchId'], $data['name'], $data['description'], $data['image'],
            $data['icon'], $data['type'], $data['isAvailable'], $data['sortOrder'],
        ]);

        return response()->json([
            'message' => 'Fasilitas berhasil ditambahkan',
            'id' => (int) DB::getPdo()->lastInsertId(),
        ], 201);
    }

    public function update(Request $request, int $id)
    {
        if (!DB::selectOne("SELECT id FROM branch_facilities WHERE id = ? LIMIT 1", [$id])) {
            return response()->json(['message' => 'Fasilitas tidak ditemukan'], 404);
        }

        [$error, $data] = $this->validateInput($request);
        if ($error) {
            return $error;
        }

        $dup = DB::selectOne("
            SELECT id FROM branch_facilities
            WHERE branch_id = ? AND LOWER(name) = LOWER(?) AND id <> ? LIMIT 1
        ", [$data['branchId'], $data['name'], $id]);
        if ($dup) {
            return response()->json(['message' => 'Fasilitas dengan nama tersebut sudah ada di cabang ini'], 409);
        }

        DB::update("
            UPDATE branch_facilities
            SET branch_id = ?, name = ?, description = ?, image = ?,
                icon = ?, type = ?, is_available = ?, sort_order = ?
            WHERE id = ?
        ", [
            $data['branchId'], $data['name'], $data['description'], $data['image'],
            $data['icon'], $data['type'], $data['isAvailable'], $data['sortOrder'], $id,
        ]);

        return response()->noContent();
    }

    public function destroy(int $id)
    {
        $deleted = DB::delete("DELETE FROM branch_facilities WHERE id = ?", [$id]);
        if ($deleted === 0) {
            return response()->json(['message' => 'Fasilitas tidak ditemukan'], 404);
        }

        return response()->noContent();
    }

    public function uploadImage(Request $request)
    {
        $file = $request->file('file');
        if (!$file || !$file->isValid()) {
            return response()->json(['message' => 'Foto wajib diisi dan maksimal 5 MB'], 400);
        }

        if ($file->getSize() > 5 * 1024 * 1024) {
            return response()->json(['message' => 'Foto wajib diisi dan maksimal 5 MB'], 413);
        }

        $ext = match ($file->getMimeType()) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            default => null,
        };

        if ($ext === null) {
            return response()->json(['message' => 'Gunakan JPG, PNG, atau WebP'], 415);
        }

        $dir = public_path('uploads/facilities');
        if (!is_dir($dir)) {
            mkdir($dir, 0755, true);
        }

        $filename = Str::uuid()->toString() . '.' . $ext;
        $file->move($dir, $filename);

        return response()->json([
            'message' => 'Foto berhasil diunggah',
            'image' => '/uploads/facilities/' . $filename,
        ]);
    }

    private function validateInput(Request $request): array
    {
        $name = trim((string) $request->input('name', ''));
        if ($name === '' || mb_strlen($name) > 200) {
            return [response()->json(['message' => 'Nama fasilitas wajib diisi (maks. 200 karakter)'], 400), null];
        }

        $branchId = (int) $request->input('branchId', 0);
        if (!DB::selectOne("SELECT id FROM branches WHERE id = ? AND is_active = 1 LIMIT 1", [$branchId])) {
            return [response()->json(['message' => 'Cabang tidak ditemukan'], 400), null];
        }

        $type = trim((string) $request->input('type', ''));
        if (!in_array($type, ['facility', 'highlight'], true)) {
            return [response()->json(['message' => 'Tipe harus facility atau highlight'], 400), null];
        }

        $sortOrder = $request->input('sortOrder', 0);
        if (!is_numeric($sortOrder) || (int) $sortOrder < 0) {
            return [response()->json(['message' => 'Urutan tidak boleh negatif'], 400), null];
        }

        $desc = trim((string) $request->input('description', ''));
        $image = trim((string) $request->input('image', ''));
        $icon = trim((string) $request->input('icon', ''));

        if (mb_strlen($desc) > 5000 || mb_strlen($image) > 500 || mb_strlen($icon) > 100) {
            return [response()->json(['message' => 'Isian terlalu panjang'], 400), null];
        }

        return [null, [
            'branchId' => $branchId,
            'name' => $name,
            'description' => $desc === '' ? null : $desc,
            'image' => $image === '' ? null : $image,
            'icon' => $icon === '' ? null : $icon,
            'type' => $type,
            'isAvailable' => $request->input('isAvailable', true) ? 1 : 0,
            'sortOrder' => (int) $sortOrder,
        ]];
    }

    private function mapRow(object $r): array
    {
        return [
            'id' => (int) $r->id,
            'branchId' => (int) $r->branch_id,
            'branchName' => $r->branch_name,
            'name' => $r->name,
            'description' => $r->description,
            'image' => $r->image,
            'icon' => $r->icon,
            'type' => $r->type,
            'isAvailable' => (bool) $r->is_available,
            'sortOrder' => (int) $r->sort_order,
        ];
    }
}
