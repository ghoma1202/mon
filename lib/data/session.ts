import type { SupabaseClient } from "@supabase/supabase-js";
import type { Profile } from "./profile";
import { enqueue } from "@/lib/offline/queue";

export interface CompleteSessionPayload {
  user_id: string;
  started_at: string;
  duration_seconds: number;
  completed: boolean;
}

export interface SaveFocusSessionResult {
  queued: boolean;
  rejected: boolean;
  profile: Profile | null;
}

/**
 * 세션 종료를 서버(DB)에 원자적으로 반영한다.
 * 서버는 started_at ~ now() 사이 실제 경과 시간과 신고된 duration_seconds를 대조해
 * 비정상적으로 짧은 실제 대기 시간으로 긴 집중 시간을 신고하는 시도를 거부한다.
 */
export async function completeFocusSessionRemote(
  supabase: SupabaseClient,
  payload: CompleteSessionPayload,
): Promise<Profile> {
  const { data, error } = await supabase
    .rpc("complete_focus_session", {
      p_user_id: payload.user_id,
      p_started_at: payload.started_at,
      p_duration_seconds: payload.duration_seconds,
      p_completed: payload.completed,
    })
    .single();
  if (error) throw error;
  return data as Profile;
}

/** PostgREST/Postgres가 응답을 내려준 "애플리케이션 레벨" 에러인지 판별한다. */
function isApplicationError(error: unknown): boolean {
  return !!error && typeof error === "object" && ("code" in error || "details" in error);
}

/**
 * 네트워크가 끊겨 있으면 큐에 적재하고, 요청이 실패하면
 * - 애플리케이션 에러(검증 실패 등)는 보상 없이 즉시 실패로 확정
 * - 그 외(네트워크 문제로 추정)는 큐에 적재해 재연결 시 재시도
 */
export async function saveFocusSession(
  supabase: SupabaseClient,
  payload: CompleteSessionPayload,
): Promise<SaveFocusSessionResult> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    enqueue("focus_session", payload);
    return { queued: true, rejected: false, profile: null };
  }

  try {
    const profile = await completeFocusSessionRemote(supabase, payload);
    return { queued: false, rejected: false, profile };
  } catch (error) {
    if (isApplicationError(error)) {
      return { queued: false, rejected: true, profile: null };
    }
    enqueue("focus_session", payload);
    return { queued: true, rejected: false, profile: null };
  }
}
