import type { SupabaseClient } from "@supabase/supabase-js";

export interface StudyLog {
  id: string;
  user_id: string;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  completed: boolean;
  exp_earned: number;
  coin_earned: number;
  created_at: string;
}

/** 로그 기록은 complete_focus_session RPC(@/lib/data/session)가 전담한다. 여기서는 조회만 한다. */
export async function listStudyLogs(
  supabase: SupabaseClient,
  userId: string,
  sinceIso?: string,
): Promise<StudyLog[]> {
  let query = supabase
    .from("study_logs")
    .select()
    .eq("user_id", userId)
    .order("started_at", { ascending: false });

  if (sinceIso) query = query.gte("started_at", sinceIso);

  const { data, error } = await query;
  if (error) throw error;
  return data as StudyLog[];
}

/** 오늘(자정 기준) 정상 완수한 집중 세션의 누적 분. 방 배경 분위기 전환에 사용한다. */
export async function getTodayFocusMinutes(
  supabase: SupabaseClient,
  userId: string,
): Promise<number> {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const logs = await listStudyLogs(supabase, userId, startOfToday.toISOString());
  const totalSeconds = logs
    .filter((l) => l.completed)
    .reduce((sum, l) => sum + l.duration_seconds, 0);
  return totalSeconds / 60;
}
