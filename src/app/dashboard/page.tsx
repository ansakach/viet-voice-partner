"use client";

import { useState, useEffect } from "react";
import { createBrowserClient } from "@supabase/ssr";

type StudentRow = {
  id: string;
  full_name: string;
  total_seconds: number;
  session_count: number;
  last_active: string | null;
};

export default function DashboardPage() {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    async function load() {
      // Check teacher role
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        window.location.href = "/login";
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profile?.role !== "teacher") {
        window.location.href = "/chat";
        return;
      }

      // Get all students
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name")
        .eq("role", "student");

      if (!profiles) {
        setLoading(false);
        return;
      }

      // Get weekly usage for each student
      const now = new Date();
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - now.getDay());
      weekStart.setHours(0, 0, 0, 0);

      const studentRows: StudentRow[] = [];

      for (const p of profiles) {
        const { data: usage } = await supabase
          .from("weekly_usage")
          .select("total_seconds")
          .eq("user_id", p.id)
          .gte("week_start", weekStart.toISOString())
          .single();

        const { count } = await supabase
          .from("sessions")
          .select("*", { count: "exact", head: true })
          .eq("user_id", p.id);

        const { data: lastSession } = await supabase
          .from("sessions")
          .select("created_at")
          .eq("user_id", p.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .single();

        studentRows.push({
          id: p.id,
          full_name: p.full_name,
          total_seconds: usage?.total_seconds || 0,
          session_count: count || 0,
          last_active: lastSession?.created_at || null,
        });
      }

      setStudents(studentRows);
      setLoading(false);
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-gray-500">Đang tải...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b px-4 py-3 flex items-center justify-between">
        <h1 className="font-semibold text-gray-800">Teacher Dashboard</h1>
        <a
          href="/chat"
          className="text-xs text-emerald-600 hover:underline"
        >
          ← Trở về
        </a>
      </div>

      <div className="p-4">
        <h2 className="text-sm font-medium text-gray-700 mb-3">
          Sinh viên ({students.length})
        </h2>

        {students.length === 0 ? (
          <p className="text-sm text-gray-500">Chưa có sinh viên nào.</p>
        ) : (
          <div className="space-y-2">
            {students.map((s) => (
              <div
                key={s.id}
                className="bg-white rounded-lg border p-3"
              >
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-medium text-sm text-gray-800">
                      {s.full_name}
                    </p>
                    <p className="text-xs text-gray-500">
                      {s.session_count} phiên
                      {s.last_active &&
                        ` · Gần nhất: ${new Date(
                          s.last_active
                        ).toLocaleDateString("vi-VN")}`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium text-emerald-700">
                      {Math.floor(s.total_seconds / 60)}/15 phút
                    </p>
                    <div className="w-20 bg-gray-200 rounded-full h-1.5 mt-1">
                      <div
                        className="bg-emerald-500 h-1.5 rounded-full"
                        style={{
                          width: `${Math.min(
                            100,
                            (s.total_seconds / 900) * 100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
