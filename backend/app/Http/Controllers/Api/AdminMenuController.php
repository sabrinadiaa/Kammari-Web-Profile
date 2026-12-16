<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AdminMenuController extends Controller
{
    public function index(Request $request)
    {
        $branch = $request->query('branch', '');
        if (!in_array($branch, ['gresik', 'surabaya'], true)) {
            return response()->json(['message' => 'Cabang tidak valid'], 400);
        }

        $items = DB::select("
            SELECT m.id, m.name, m.slug, m.description, m.image, m.price,
                   m.category_id AS categoryId,
                   c.name AS categoryName, c.slug AS categorySlug,
                   c.group_type AS categoryGroup,
                   b.name AS branchName, b.slug AS branchSlug,
                   m.is_available AS isAvailable,
                   m.is_recommended AS isRecommended,
                   m.is_active AS isActive,
                   m.sort_order AS sortOrder
            FROM branch_menu_items m
            JOIN branches b ON b.id = m.branch_id
            JOIN menu_categories c ON c.id = m.category_id
            WHERE b.slug = ? AND m.is_active = 1
            ORDER BY c.sort_order, m.sort_order, m.id
        ", [$branch]);

        return response()->json(['branch' => $branch, 'items' => $items]);
    }

    public function show(Request $request, int $id)
    {
        $branch = $request->query('branch', '');
        if (!in_array($branch, ['gresik', 'surabaya'], true)) {
            return response()->json(['message' => 'Cabang tidak valid'], 400);
        }

        $row = DB::selectOne("
            SELECT m.id, m.name, m.category_id, m.description, m.price,
                   m.slug, m.image, m.is_available, m.is_recommended
            FROM branch_menu_items m
            JOIN branches b ON b.id = m.branch_id
            WHERE m.id = ? AND b.slug = ? AND m.is_active = 1
            LIMIT 1
        ", [$id, $branch]);

        if (!$row) {
            return response()->json(['message' => 'Menu tidak ditemukan'], 404);
        }

        return response()->json([
            'id' => (int) $row->id,
            'name' => $row->name,
            'categoryId' => (int) $row->category_id,
            'description' => $row->description,
            'price' => (float) $row->price,
            'slug' => $row->slug,
            'image' => $row->image,
            'isAvailable' => (bool) $row->is_available,
            'isRecommended' => (bool) $row->is_recommended,
        ]);
    }

    public function store(Request $request)
    {
        $branch = (string) $request->input('branch', '');
        if (!in_array($branch, ['gresik', 'surabaya'], true)) {
            return response()->json(['message' => 'Cabang tidak valid'], 400);
        }

        $branchRow = DB::selectOne("SELECT id FROM branches WHERE slug = ? AND is_active = 1 LIMIT 1", [$branch]);
        if (!$branchRow) {
            return response()->json(['message' => 'Cabang tidak ditemukan atau tidak aktif'], 400);
        }

        $categoryId = (int) $request->input('categoryId', 0);
        $cat = DB::selectOne("SELECT id FROM menu_categories WHERE id = ? AND is_active = 1 LIMIT 1", [$categoryId]);
        if (!$cat) {
            return response()->json(['message' => 'Kategori tidak valid'], 400);
        }

        $name = trim((string) $request->input('name', ''));
        if ($name === '' || mb_strlen($name) > 200) {
            return response()->json(['message' => 'Nama menu wajib diisi, maksimal 200 karakter'], 400);
        }

        $price = $request->input('price');
        if (!is_numeric($price) || (float) $price < 0 || (float) $price > 99999999.99) {
            return response()->json(['message' => 'Harga menu tidak valid'], 400);
        }

        $description = trim((string) $request->input('description', ''));
        $description = $description === '' ? null : $description;

        $image = trim((string) $request->input('image', ''));
        $image = $image === '' ? null : $image;
        if ($image !== null && !preg_match('/^\/uploads\/menu\/[a-f0-9-]{36}\.(jpg|png|webp)$/i', $image)) {
            return response()->json(['message' => 'Path gambar tidak valid'], 400);
        }

        $slug = Str::slug($name);
        if ($slug === '' || mb_strlen($slug) > 200) {
            return response()->json(['message' => 'Nama menu menghasilkan slug tidak valid'], 400);
        }

        $dup = DB::selectOne("SELECT id FROM branch_menu_items WHERE branch_id = ? AND slug = ? AND is_active = 1 LIMIT 1", [$branchRow->id, $slug]);
        if ($dup) {
            return response()->json(['message' => 'Menu dengan nama tersebut sudah ada di cabang ini'], 409);
        }

        // Bersihkan sisa baris nonaktif (hasil soft-delete sebelumnya) agar tidak bentrok unique key
        DB::delete("DELETE FROM branch_menu_items WHERE branch_id = ? AND slug = ? AND is_active = 0", [$branchRow->id, $slug]);

        $isAvailable = $request->input('isAvailable', true) ? 1 : 0;
        $isRecommended = $request->input('isRecommended', false) ? 1 : 0;

        DB::insert("
            INSERT INTO branch_menu_items
                (branch_id, category_id, name, slug, description, image, price, is_available, is_recommended, sort_order, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)
        ", [$branchRow->id, $categoryId, $name, $slug, $description, $image, (float) $price, $isAvailable, $isRecommended]);

        return response()->json([
            'message' => 'Menu berhasil ditambahkan',
            'name' => $name,
            'branch' => $branch,
            'slug' => $slug,
        ], 201);
    }

    public function updatePrice(Request $request, int $id)
    {
        $branch = $request->query('branch', '');
        if (!in_array($branch, ['gresik', 'surabaya'], true)) {
            return response()->json(['message' => 'Cabang tidak valid'], 400);
        }

        $price = $request->input('price');
        if (!is_numeric($price) || (float) $price < 0 || (float) $price > 99999999.99) {
            return response()->json(['message' => 'Harga tidak valid'], 400);
        }

        $exists = DB::selectOne("
            SELECT m.id FROM branch_menu_items m
            JOIN branches b ON b.id = m.branch_id
            WHERE m.id = ? AND b.slug = ? AND m.is_active = 1 LIMIT 1
        ", [$id, $branch]);

        if (!$exists) {
            return response()->json(['message' => 'Menu tidak ditemukan di cabang ini'], 404);
        }

        DB::update("
            UPDATE branch_menu_items m
            JOIN branches b ON b.id = m.branch_id
            SET m.price = ?
            WHERE m.id = ? AND b.slug = ? AND m.is_active = 1
        ", [(float) $price, $id, $branch]);

        return response()->noContent();
    }

    public function update(Request $request, int $id)
    {
        $branch = (string) ($request->input('branch') ?: $request->query('branch', ''));
        if (!in_array($branch, ['gresik', 'surabaya'], true)) {
            return response()->json(['message' => 'Cabang tidak valid'], 400);
        }

        $targetBranch = DB::selectOne("SELECT id FROM branches WHERE slug = ? AND is_active = 1 LIMIT 1", [$branch]);
        if (!$targetBranch) {
            return response()->json(['message' => 'Cabang tidak ditemukan atau tidak aktif'], 400);
        }

        $existing = DB::selectOne("
            SELECT id, branch_id, image FROM branch_menu_items
            WHERE id = ? AND is_active = 1 LIMIT 1
        ", [$id]);

        if (!$existing) {
            return response()->json(['message' => 'Menu tidak ditemukan'], 404);
        }

        $name = trim((string) $request->input('name', ''));
        if ($name === '' || mb_strlen($name) > 200) {
            return response()->json(['message' => 'Nama menu wajib diisi, maksimal 200 karakter'], 400);
        }

        $categoryId = (int) $request->input('categoryId', 0);
        $cat = DB::selectOne("SELECT id FROM menu_categories WHERE id = ? AND is_active = 1 LIMIT 1", [$categoryId]);
        if (!$cat) {
            return response()->json(['message' => 'Kategori tidak valid'], 400);
        }

        $price = $request->input('price');
        if (!is_numeric($price) || (float) $price < 0 || (float) $price > 99999999.99) {
            return response()->json(['message' => 'Harga menu tidak valid'], 400);
        }

        $description = trim((string) $request->input('description', ''));
        $description = $description === '' ? null : $description;

        $image = trim((string) $request->input('image', ''));
        $image = $image === '' ? null : $image;
        if (
            $image !== null &&
            $image !== $existing->image &&
            !preg_match('/^\/uploads\/menu\/[a-f0-9-]{36}\.(jpg|png|webp)$/i', $image)
        ) {
            return response()->json(['message' => 'Path gambar tidak valid'], 400);
        }

        $slug = Str::slug($name);
        $dup = DB::selectOne("
            SELECT id FROM branch_menu_items
            WHERE branch_id = ? AND slug = ? AND id <> ? AND is_active = 1 LIMIT 1
        ", [$targetBranch->id, $slug, $id]);
        if ($dup) {
            return response()->json(['message' => 'Nama atau slug menu sudah digunakan di cabang ini'], 409);
        }

        DB::delete("DELETE FROM branch_menu_items WHERE branch_id = ? AND slug = ? AND id <> ? AND is_active = 0", [$targetBranch->id, $slug, $id]);

        $isAvailable = $request->input('isAvailable', true) ? 1 : 0;
        $isRecommended = $request->input('isRecommended', false) ? 1 : 0;

        DB::update("
            UPDATE branch_menu_items
            SET branch_id = ?, name = ?, slug = ?, category_id = ?, description = ?,
                price = ?, image = ?, is_available = ?, is_recommended = ?
            WHERE id = ? AND is_active = 1
        ", [$targetBranch->id, $name, $slug, $categoryId, $description, (float) $price, $image, $isAvailable, $isRecommended, $id]);

        return response()->noContent();
    }

    public function destroy(Request $request, int $id)
    {
        $branch = $request->query('branch', '');
        if (!in_array($branch, ['gresik', 'surabaya'], true)) {
            return response()->json(['message' => 'Cabang tidak valid'], 400);
        }

        $deleted = DB::delete("
            DELETE m FROM branch_menu_items m
            JOIN branches b ON b.id = m.branch_id
            WHERE m.id = ? AND b.slug = ?
        ", [$id, $branch]);

        if ($deleted === 0) {
            return response()->json(['message' => 'Menu tidak ditemukan'], 404);
        }

        return response()->noContent();
    }

    public function uploadImage(Request $request)
    {
        $file = $request->file('file');
        if (!$file || !$file->isValid()) {
            return response()->json(['message' => 'Silakan pilih foto menu.'], 400);
        }

        if ($file->getSize() > 5 * 1024 * 1024) {
            return response()->json(['message' => 'Ukuran foto maksimal 5 MB.'], 413);
        }

        $ext = match ($file->getMimeType()) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            default => null,
        };

        if ($ext === null) {
            return response()->json(['message' => 'Gunakan JPG, PNG, atau WebP.'], 415);
        }

        $dir = public_path('uploads/menu');
        if (!is_dir($dir)) {
            mkdir($dir, 0755, true);
        }

        $filename = Str::uuid()->toString() . '.' . $ext;
        $file->move($dir, $filename);

        return response()->json([
            'message' => 'Foto menu berhasil diunggah.',
            'image' => '/uploads/menu/' . $filename,
        ]);
    }
}
