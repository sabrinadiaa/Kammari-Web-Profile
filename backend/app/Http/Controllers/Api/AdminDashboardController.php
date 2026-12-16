<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\DB;

class AdminDashboardController extends Controller
{
    public function summary()
    {
        $totalMenu = $this->count("SELECT COUNT(*) AS total FROM branch_menu_items");
        $activeMenu = $this->count("SELECT COUNT(*) AS total FROM branch_menu_items WHERE is_active = 1 AND is_available = 1");
        $soldOutMenu = $this->count("SELECT COUNT(*) AS total FROM branch_menu_items WHERE is_active = 1 AND is_available = 0");
        $totalCategories = $this->count("SELECT COUNT(*) AS total FROM menu_categories WHERE is_active = 1");
        $totalEvents = $this->count("SELECT COUNT(*) AS total FROM events");
        $totalFacilities = $this->count("SELECT COUNT(*) AS total FROM branch_facilities");
        $totalAdmins = $this->count("SELECT COUNT(*) AS total FROM users WHERE role = 'ADMIN' AND COALESCE(is_active, 1) = 1");

        return response()->json([
            'totalMenu' => $totalMenu,
            'activeMenu' => $activeMenu,
            'soldOutMenu' => $soldOutMenu,
            'totalCategories' => $totalCategories,
            'totalEvents' => $totalEvents,
            'totalFacilities' => $totalFacilities,
            'totalAdmins' => $totalAdmins,
        ]);
    }

    private function count(string $sql): int
    {
        $row = DB::selectOne($sql);
        return $row ? (int) $row->total : 0;
    }
}
