<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AdminMenuCategoryController extends Controller
{
    public function index(Request $request)
    {
        $activeOnly = filter_var($request->query('activeOnly', false), FILTER_VALIDATE_BOOLEAN);

        $sql = "
            SELECT c.id, c.name, c.slug, c.group_type AS groupType,
                   c.description, c.sort_order AS sortOrder, c.is_active AS isActive,
                   (SELECT COUNT(*) FROM branch_menu_items m WHERE m.category_id = c.id) AS menuCount
            FROM menu_categories c
        " . ($activeOnly ? " WHERE c.is_active = 1 " : "") . "
            ORDER BY c.group_type, c.sort_order, c.id
        ";

        $rows = array_map(fn ($r) => [
            'id' => (int) $r->id,
            'name' => $r->name,
            'slug' => $r->slug,
            'groupType' => $r->groupType,
            'description' => $r->description,
            'sortOrder' => (int) $r->sortOrder,
            'isActive' => (bool) $r->isActive,
            'menuCount' => (int) $r->menuCount,
        ], DB::select($sql));

        return response()->json($rows);
    }

    public function show(int $id)
    {
        $r = DB::selectOne("
            SELECT id, name, slug, group_type AS groupType, description,
                   sort_order AS sortOrder, is_active AS isActive
            FROM menu_categories WHERE id = ? LIMIT 1
        ", [$id]);

        if (!$r) {
            return response()->json(['message' => 'Kategori tidak ditemukan.'], 404);
        }

        return response()->json([
            'id' => (int) $r->id,
            'name' => $r->name,
            'slug' => $r->slug,
            'groupType' => $r->groupType,
            'description' => $r->description,
            'sortOrder' => (int) $r->sortOrder,
            'isActive' => (bool) $r->isActive,
        ]);
    }

    public function store(Request $request)
    {
        [$error, $data] = $this->validateInput($request);
        if ($error) {
            return $error;
        }

        $dup = DB::selectOne("
            SELECT id FROM menu_categories
            WHERE slug = ? OR LOWER(name) = LOWER(?) LIMIT 1
        ", [$data['slug'], $data['name']]);
        if ($dup) {
            return response()->json(['message' => 'Nama atau slug kategori sudah tersedia.'], 409);
        }

        DB::insert("
            INSERT INTO menu_categories (name, slug, group_type, description, sort_order, is_active)
            VALUES (?, ?, ?, ?, ?, ?)
        ", [$data['name'], $data['slug'], $data['groupType'], $data['description'], $data['sortOrder'], $data['isActive']]);

        $id = DB::getPdo()->lastInsertId();

        return response()->json([
            'id' => (int) $id,
            'message' => 'Kategori berhasil ditambahkan.',
        ], 201);
    }

    public function update(Request $request, int $id)
    {
        if (!DB::selectOne("SELECT id FROM menu_categories WHERE id = ? LIMIT 1", [$id])) {
            return response()->json(['message' => 'Kategori tidak ditemukan.'], 404);
        }

        [$error, $data] = $this->validateInput($request);
        if ($error) {
            return $error;
        }

        $dup = DB::selectOne("
            SELECT id FROM menu_categories
            WHERE (slug = ? OR LOWER(name) = LOWER(?)) AND id <> ? LIMIT 1
        ", [$data['slug'], $data['name'], $id]);
        if ($dup) {
            return response()->json(['message' => 'Nama atau slug kategori sudah tersedia.'], 409);
        }

        DB::update("
            UPDATE menu_categories
            SET name = ?, slug = ?, group_type = ?, description = ?, sort_order = ?, is_active = ?
            WHERE id = ?
        ", [$data['name'], $data['slug'], $data['groupType'], $data['description'], $data['sortOrder'], $data['isActive'], $id]);

        return response()->noContent();
    }

    public function destroy(int $id)
    {
        if (!DB::selectOne("SELECT id FROM menu_categories WHERE id = ? LIMIT 1", [$id])) {
            return response()->json(['message' => 'Kategori tidak ditemukan.'], 404);
        }

        $used = DB::selectOne("SELECT id FROM branch_menu_items WHERE category_id = ? LIMIT 1", [$id]);
        if ($used) {
            return response()->json(['message' => 'Kategori masih digunakan oleh menu.'], 409);
        }

        DB::delete("DELETE FROM menu_categories WHERE id = ?", [$id]);

        return response()->noContent();
    }

    private function validateInput(Request $request): array
    {
        $name = trim((string) $request->input('name', ''));
        if ($name === '' || mb_strlen($name) > 150) {
            return [response()->json(['message' => 'Nama kategori wajib diisi (maks. 150 karakter).'], 400), null];
        }

        $slug = Str::slug($name);
        if ($slug === '') {
            return [response()->json(['message' => 'Nama kategori tidak valid.'], 400), null];
        }

        $groupType = strtolower(trim((string) $request->input('groupType', '')));
        if (!in_array($groupType, ['makanan', 'minuman'], true)) {
            return [response()->json(['message' => 'Kelompok kategori harus Makanan atau Minuman.'], 400), null];
        }

        $description = trim((string) $request->input('description', ''));
        if (mb_strlen($description) > 2000) {
            return [response()->json(['message' => 'Deskripsi kategori terlalu panjang.'], 400), null];
        }

        $sortOrder = $request->input('sortOrder', 0);
        if (!is_numeric($sortOrder) || (int) $sortOrder < 0) {
            return [response()->json(['message' => 'Urutan tidak boleh negatif.'], 400), null];
        }

        return [null, [
            'name' => $name,
            'slug' => $slug,
            'groupType' => $groupType,
            'description' => $description === '' ? null : $description,
            'sortOrder' => (int) $sortOrder,
            'isActive' => $request->input('isActive', true) ? 1 : 0,
        ]];
    }
}
