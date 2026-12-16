<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PublicController extends Controller
{
    public function branches()
    {
        $branches = DB::select("
            SELECT id, name, slug, address
            FROM branches
            WHERE is_active = 1
            ORDER BY id
        ");

        return response()->json(['branches' => $branches]);
    }

    public function menu(Request $request)
    {
        $branch = $request->query('branch', 'gresik');

        if (!in_array($branch, ['gresik', 'surabaya'], true)) {
            return response()->json(['error' => 'Cabang tidak valid.'], 400);
        }

        $items = DB::select("
            SELECT m.id, m.name, m.slug, m.description, m.price, m.image,
                   m.is_available, m.is_recommended,
                   c.slug AS category_slug, c.name AS category_name,
                   c.description AS category_description,
                   c.group_type AS category_group, c.sort_order AS category_sort_order
            FROM branch_menu_items AS m
            JOIN branches AS b ON b.id = m.branch_id
            JOIN menu_categories AS c ON c.id = m.category_id
            WHERE b.slug = ? AND b.is_active = 1 AND m.is_active = 1 AND c.is_active = 1
            ORDER BY c.sort_order, m.sort_order, m.id
        ", [$branch]);

        $categories = DB::select("
            SELECT id, name, slug, group_type AS groupType, sort_order AS sortOrder
            FROM menu_categories
            WHERE is_active = 1
            ORDER BY sort_order, id
        ");

        return response()->json([
            'branch' => $branch,
            'items' => $items,
            'categories' => $categories,
        ]);
    }

    public function facilities(Request $request)
    {
        $branch = $request->query('branch', 'gresik') ?: 'gresik';

        $facilities = DB::select("
            SELECT f.id, f.name, f.description, f.image, f.icon, f.type, b.slug AS branch
            FROM branch_facilities AS f
            INNER JOIN branches AS b ON b.id = f.branch_id
            WHERE b.slug = ? AND b.is_active = 1 AND f.is_available = 1
            ORDER BY f.sort_order ASC
        ", [$branch]);

        return response()->json([
            'branch' => $branch,
            'facilities' => $facilities,
        ]);
    }

    public function events(Request $request)
    {
        $branch = trim((string) $request->query('branch', ''));

        $sql = "
            SELECT e.id, e.title, e.slug, e.description,
                   e.start_at, e.end_at, e.poster, e.video, e.schedule_text,
                   e.registration_url, e.status,
                   COALESCE(b.name, 'Kammari Cafe') AS branch_name,
                   b.slug AS branch_slug
            FROM events e
            LEFT JOIN branches b ON b.id = e.branch_id
            WHERE (e.branch_id IS NULL OR b.is_active = 1)
              AND e.status IN ('upcoming', 'ongoing', 'completed')
        ";

        $events = $branch === ''
            ? DB::select($sql . " ORDER BY e.start_at DESC, e.id DESC")
            : DB::select($sql . " AND (e.branch_id IS NULL OR b.slug = ?) ORDER BY e.start_at DESC, e.id DESC", [$branch]);

        return response()->json(['events' => $events]);
    }
}
