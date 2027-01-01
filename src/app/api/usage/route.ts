import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

const WEEKLY_LIMIT_SECONDS = 15 * 60; // 15 minutes

function getWeekStart(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = now.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(now.setDate(diff));
  monday.setHours(0, 0, 0, 0);
  return monday.toISOString().split("T")[0];
}

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const weekStart = getWeekStart();

    const { data } = await supabase
      .from("weekly_usage")
      .select("seconds_used")
      .eq("user_id", user.id)
      .eq("week_start", weekStart)
      .single();

    const secondsUsed = data?.seconds_used || 0;

    return NextResponse.json({
      secondsUsed,
      secondsRemaining: Math.max(0, WEEKLY_LIMIT_SECONDS - secondsUsed),
      limitSeconds: WEEKLY_LIMIT_SECONDS,
      isOverLimit: secondsUsed >= WEEKLY_LIMIT_SECONDS,
    });
  } catch (error) {
    console.error("Usage API error:", error);
    return NextResponse.json(
      { error: "Failed to get usage" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { secondsToAdd } = await request.json();
    const weekStart = getWeekStart();

    // Upsert weekly usage
    const { data: existing } = await supabase
      .from("weekly_usage")
      .select("seconds_used")
      .eq("user_id", user.id)
      .eq("week_start", weekStart)
      .single();

    if (existing) {
      await supabase
        .from("weekly_usage")
        .update({ seconds_used: existing.seconds_used + secondsToAdd })
        .eq("user_id", user.id)
        .eq("week_start", weekStart);
    } else {
      await supabase.from("weekly_usage").insert({
        user_id: user.id,
        week_start: weekStart,
        seconds_used: secondsToAdd,
      });
    }

    const newTotal = (existing?.seconds_used || 0) + secondsToAdd;

    return NextResponse.json({
      secondsUsed: newTotal,
      secondsRemaining: Math.max(0, WEEKLY_LIMIT_SECONDS - newTotal),
      limitSeconds: WEEKLY_LIMIT_SECONDS,
      isOverLimit: newTotal >= WEEKLY_LIMIT_SECONDS,
    });
  } catch (error) {
    console.error("Usage POST error:", error);
    return NextResponse.json(
      { error: "Failed to update usage" },
      { status: 500 }
    );
  }
}
