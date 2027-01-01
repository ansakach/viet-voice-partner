"use client";

import { useState, useEffect } from "react";
import { createBrowserClient } from "@supabase/ssr";
import TopicSelector from "@/components/TopicSelector";
import ChatInterface from "@/components/ChatInterface";

type Profile = {
  full_name: string;
  role: string;
};

export default function ChatPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeModule, setActiveModule] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<"guided" | "free">("guided");
  const [secondsRemaining, setSecondsRemaining] = useState(900);
  const [errorSummary, setErrorSummary] = useState<string | null>(null);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        window.location.href = "/login";
        return;
      }

      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("full_name, role")
        .eq("id", user.id)
        .single();

      if (profileError) {
        console.warn("Profile query failed:", profileError.message);
        setProfile({ full_name: "Student", role: "student" });
      } else {
        setProfile(profileData);
      }

      // Get remaining weekly usage
      const res = await fetch("/api/usage");
      const usage = await res.json();
      setSecondsRemaining(Math.max(0, 900 - (usage.totalSeconds || 0)));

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

  if (secondsRemaining <= 0 && !activeModule) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="bg-white rounded-xl shadow p-6 text-center max-w-sm">
          <h2 className="text-lg font-semibold text-gray-800 mb-2">
            Hết thời gian tuần này
          </h2>
          <p className="text-sm text-gray-600">
            Bạn đã dùng hết 15 phút luyện tập trong tuần. Hẹn gặp lại tuần sau!
          </p>
        </div>
      </div>
    );
  }

  // Error summary screen
  if (errorSummary !== null && !activeModule) {
    return (
      <div className="min-h-screen bg-gray-50 p-4">
        <div className="max-w-lg mx-auto">
          <div className="bg-white rounded-xl shadow p-6">
            <h2 className="text-lg font-semibold text-gray-800 mb-4">
              Phiên luyện tập đã kết thúc
            </h2>
            {errorSummary ? (
              <>
                <h3 className="text-sm font-medium text-orange-700 mb-2">
                  Những điểm cần chú ý:
                </h3>
                <div className="bg-orange-50 rounded-lg p-4 text-sm text-gray-700 whitespace-pre-wrap mb-4">
                  {errorSummary}
                </div>
              </>
            ) : (
              <p className="text-sm text-gray-600 mb-4">Làm tốt lắm!</p>
            )}
            <button
              onClick={() => setErrorSummary(null)}
              className="w-full bg-emerald-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-emerald-700"
            >
              Chọn chủ đề mới
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Active chat
  if (activeModule) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <ChatInterface
          moduleId={activeModule}
          mode={activeMode}
          secondsRemaining={secondsRemaining}
          onEnd={(summary) => {
            setActiveModule(null);
            setErrorSummary(summary);
          }}
        />
      </div>
    );
  }

  // Topic selection
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b px-4 py-3 flex items-center justify-between">
        <div>
          <h1 className="font-semibold text-gray-800">Nói Tiếng Việt</h1>
          <p className="text-xs text-gray-500">
            Xin chào, {profile?.full_name}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-500">
            Còn {Math.floor(secondsRemaining / 60)} phút
          </p>
          {profile?.role === "teacher" && (
            <a
              href="/dashboard"
              className="text-xs text-emerald-600 hover:underline"
            >
              Dashboard
            </a>
          )}
        </div>
      </div>

      <TopicSelector
        onSelect={(moduleId, mode) => {
          setActiveModule(moduleId);
          setActiveMode(mode);
        }}
      />
    </div>
  );
}
