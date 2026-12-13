const STORAGE_KEY = "focusmon_offline_queue";

export type QueueItemType = "focus_session";

export interface QueueItem<T = unknown> {
  id: string;
  type: QueueItemType;
  payload: T;
  createdAt: string;
}

function readQueue(): QueueItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueueItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // 저장 공간 부족 등은 무시 (최악의 경우 일부 로그 유실)
  }
}

export function enqueue<T>(type: QueueItemType, payload: T): QueueItem<T> {
  const item: QueueItem<T> = {
    id: crypto.randomUUID(),
    type,
    payload,
    createdAt: new Date().toISOString(),
  };
  const items = readQueue();
  items.push(item as QueueItem);
  writeQueue(items);
  return item;
}

export function getQueue(): QueueItem[] {
  return readQueue();
}

export function removeFromQueue(id: string): void {
  const items = readQueue().filter((item) => item.id !== id);
  writeQueue(items);
}

export function getQueueSize(): number {
  return readQueue().length;
}
