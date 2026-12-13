import type { SupabaseClient } from "@supabase/supabase-js";
import { getQueue, removeFromQueue, getQueueSize } from "./queue";
import { completeFocusSessionRemote, type CompleteSessionPayload } from "@/lib/data/session";

function isApplicationError(error: unknown): boolean {
  return !!error && typeof error === "object" && ("code" in error || "details" in error);
}

/**
 * 큐에 쌓인 항목을 순서대로 재전송한다. 네트워크가 여전히 불안정해
 * 중간에 실패하면 그 이후 항목은 다음 기회로 남겨두고 중단한다.
 * 애플리케이션 레벨 거부(조작된 시간 등)는 재시도해도 성공할 수 없으므로 큐에서 제거한다.
 */
export async function flushOfflineQueue(supabase: SupabaseClient): Promise<number> {
  const items = getQueue();
  let flushed = 0;

  for (const item of items) {
    try {
      if (item.type === "focus_session") {
        await completeFocusSessionRemote(supabase, item.payload as CompleteSessionPayload);
      }
      removeFromQueue(item.id);
      flushed += 1;
    } catch (error) {
      if (isApplicationError(error)) {
        removeFromQueue(item.id);
        continue;
      }
      break;
    }
  }

  return flushed;
}

/**
 * 브라우저의 online 이벤트와 마운트 시점에 자동으로 큐를 비운다.
 * 반환된 cleanup 함수는 useEffect의 unmount에서 호출한다.
 */
export function registerOfflineSync(
  supabase: SupabaseClient,
  onFlushed?: (remaining: number) => void,
): () => void {
  if (typeof window === "undefined") return () => {};

  const run = () => {
    flushOfflineQueue(supabase).finally(() => onFlushed?.(getQueueSize()));
  };

  if (navigator.onLine && getQueueSize() > 0) run();
  window.addEventListener("online", run);
  return () => window.removeEventListener("online", run);
}
