"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { useSessionUser } from "@/contexts/UserContext";
import { FURNITURE_REGISTRY, getCharacterLine, getRepresentativeCharacter } from "@/lib/assets/registry";
import { getProfile, updateCharacterPosition, type Profile } from "@/lib/data/profile";
import { getUserFurniture, type UserFurniture } from "@/lib/data/inventory";
import {
  addPlacement,
  getRoomPlacements,
  removePlacement,
  updatePlacementPosition,
  type RoomPlacement,
} from "@/lib/data/room";
import { getTodayFocusMinutes } from "@/lib/data/studyLogs";
import { getCharacterMoodClass, type CharacterMood } from "@/lib/assets/animation";
import { useOnlineStatus } from "@/lib/hooks/useOnlineStatus";

type Mood = "morning" | "sunset" | "night";

const MOOD_STYLES: Record<Mood, { label: string; className: string }> = {
  morning: {
    label: "아침",
    className:
      "bg-gradient-to-b from-sky-100 via-sky-50 to-amber-50 dark:from-sky-950 dark:via-slate-900 dark:to-slate-900",
  },
  sunset: {
    label: "노을",
    className: "bg-gradient-to-b from-orange-200 via-pink-200 to-purple-200 dark:from-orange-950 dark:via-pink-950 dark:to-purple-950",
  },
  night: {
    label: "밤",
    className: "bg-gradient-to-b from-slate-700 via-slate-800 to-slate-950 text-white",
  },
};

function getMood(minutes: number): Mood {
  if (minutes >= 60) return "night";
  if (minutes > 0) return "sunset";
  return "morning";
}

const DRAG_THRESHOLD_PX = 6;

export default function RoomPage() {
  const user = useSessionUser();
  const isOnline = useOnlineStatus();
  const containerRef = useRef<HTMLDivElement>(null);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [owned, setOwned] = useState<UserFurniture[]>([]);
  const [placements, setPlacements] = useState<RoomPlacement[]>([]);
  const [todayMinutes, setTodayMinutes] = useState(0);
  const [syncError, setSyncError] = useState<string | null>(null);

  // 드래그 중인 항목의 낙관적 위치 (서버 저장 전 화면상 미리보기)
  const [dragPos, setDragPos] = useState<{ kind: "furniture" | "character"; id: string; x: number; y: number } | null>(
    null,
  );

  const load = async () => {
    const supabase = createClient();
    const [p, furniture, layout, minutes] = await Promise.all([
      getProfile(supabase, user.id),
      getUserFurniture(supabase, user.id),
      getRoomPlacements(supabase, user.id),
      getTodayFocusMinutes(supabase, user.id),
    ]);
    setProfile(p);
    setOwned(furniture);
    setPlacements(layout);
    setTodayMinutes(minutes);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePlace = async (furnitureId: string) => {
    if (!isOnline) {
      setSyncError("오프라인 상태입니다. 연결 후 가구를 배치해주세요.");
      return;
    }
    const supabase = createClient();
    // eslint-disable-next-line react-hooks/purity -- 클릭 핸들러 내 랜덤 배치 좌표, 렌더링과 무관
    const x = 10 + Math.round(Math.random() * 10) * 7;
    // eslint-disable-next-line react-hooks/purity -- 클릭 핸들러 내 랜덤 배치 좌표, 렌더링과 무관
    const y = 15 + Math.round(Math.random() * 6) * 8;
    try {
      await addPlacement(supabase, user.id, furnitureId, x, y);
      setSyncError(null);
      await load();
    } catch {
      setSyncError("가구 배치에 실패했습니다. 네트워크 상태를 확인해주세요.");
    }
  };

  const clampPercent = (v: number) => Math.min(94, Math.max(2, v));

  const toPercent = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 50, y: 50 };
    return {
      x: clampPercent(((clientX - rect.left) / rect.width) * 100),
      y: clampPercent(((clientY - rect.top) / rect.height) * 100),
    };
  };

  /** 포인터 기반 드래그. 이동 거리가 짧으면 "클릭"(가구는 제거)으로, 길면 "드래그"(위치 저장)로 처리한다. */
  const startDrag = (
    e: React.PointerEvent,
    kind: "furniture" | "character",
    id: string,
    initial: { x: number; y: number },
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    let moved = false;
    let lastPos = initial;

    setDragPos({ kind, id, ...initial });

    const handleMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startClientX;
      const dy = ev.clientY - startClientY;
      if (Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) moved = true;
      lastPos = toPercent(ev.clientX, ev.clientY);
      setDragPos({ kind, id, ...lastPos });
    };

    const handleUp = async () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      setDragPos(null);

      if (!navigator.onLine) {
        setSyncError("오프라인 상태입니다. 위치 변경이 저장되지 않았습니다.");
        await load();
        return;
      }

      const supabase = createClient();

      try {
        if (kind === "character") {
          if (moved) await updateCharacterPosition(supabase, user.id, lastPos.x, lastPos.y);
        } else if (!moved) {
          // furniture: 움직이지 않았으면 클릭으로 간주해 치운다
          await removePlacement(supabase, id);
        } else {
          await updatePlacementPosition(supabase, id, lastPos.x, lastPos.y);
        }
        setSyncError(null);
      } catch {
        setSyncError("변경 사항을 저장하지 못했습니다. 네트워크 상태를 확인해주세요.");
      }
      await load();
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  const mood = getMood(todayMinutes);
  const moodStyle = MOOD_STYLES[mood];

  const character = getRepresentativeCharacter(
    profile ?? { selected_character_id: null, exp: 0 },
  );
  const fatigue = profile?.fatigue ?? 0;
  const today = new Date().toISOString().slice(0, 10);
  const studiedToday = profile?.last_active_date === today;

  const interactionState = fatigue > 0 ? "피로함" : studiedToday ? "공부 중" : "쉬는 중";
  const characterMood: CharacterMood = fatigue > 0 ? "fatigue" : studiedToday ? "studying" : "resting";

  const charPos =
    dragPos?.kind === "character"
      ? dragPos
      : { x: profile?.character_x ?? 50, y: profile?.character_y ?? 50 };

  return (
    <div className="flex flex-col gap-8 px-6 py-16">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">내 방</h1>
        <span className="text-xs text-zinc-500">
          오늘 {Math.round(todayMinutes)}분 집중 · {moodStyle.label} 분위기
        </span>
      </div>

      {!isOnline && (
        <p className="rounded-lg bg-amber-100 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950 dark:text-amber-300">
          오프라인 상태입니다. 연결되기 전까지 가구 배치/이동이 저장되지 않습니다.
        </p>
      )}
      {syncError && (
        <p className="rounded-lg bg-red-100 px-3 py-2 text-xs text-red-600 dark:bg-red-950 dark:text-red-400">
          {syncError}
        </p>
      )}

      <div
        ref={containerRef}
        className={`relative h-72 touch-none overflow-hidden rounded-2xl border border-zinc-200 transition-colors dark:border-zinc-800 ${moodStyle.className}`}
      >
        {placements.map((p) => {
          const asset = FURNITURE_REGISTRY[p.furniture_id as keyof typeof FURNITURE_REGISTRY];
          if (!asset) return null;
          const pos = dragPos?.kind === "furniture" && dragPos.id === p.id ? dragPos : p;
          return (
            <button
              key={p.id}
              onPointerDown={(e) => startDrag(e, "furniture", p.id, { x: p.x, y: p.y })}
              title="끌어서 이동, 클릭해서 치우기"
              className="absolute -translate-x-1/2 -translate-y-1/2 cursor-grab text-4xl active:cursor-grabbing"
              style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
            >
              {asset.emoji}
            </button>
          );
        })}

        <div
          onPointerDown={(e) =>
            startDrag(e, "character", "character", {
              x: profile?.character_x ?? 50,
              y: profile?.character_y ?? 50,
            })
          }
          className="absolute flex -translate-x-1/2 -translate-y-1/2 cursor-grab flex-col items-center gap-1 active:cursor-grabbing"
          style={{ left: `${charPos.x}%`, top: `${charPos.y}%` }}
        >
          <span className={`text-5xl ${getCharacterMoodClass(characterMood)}`}>
            {character.emoji}
          </span>
          <span className="rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white">
            {interactionState}
          </span>
        </div>

        <p className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 text-[11px] text-current/70">
          가구를 끌어서 옮기거나, 클릭해서 치울 수 있어요
        </p>
      </div>

      <p className="text-center text-xs italic text-zinc-500">
        &ldquo;{getCharacterLine(character.stage, fatigue)}&rdquo;
      </p>

      <div>
        <h2 className="mb-3 text-sm font-medium text-zinc-500">보유 가구</h2>
        {owned.length === 0 ? (
          <p className="text-xs text-zinc-500">아직 보유한 가구가 없습니다. 상점에서 구매해보세요.</p>
        ) : (
          <div className="grid grid-cols-4 gap-3">
            {owned.map((item) => {
              const asset = FURNITURE_REGISTRY[item.furniture_id as keyof typeof FURNITURE_REGISTRY];
              if (!asset) return null;
              return (
                <button
                  key={item.id}
                  onClick={() => handlePlace(item.furniture_id)}
                  className="flex flex-col items-center gap-1 rounded-xl border border-zinc-200 p-3 hover:border-foreground dark:border-zinc-800"
                >
                  <span className="text-3xl">{asset.emoji}</span>
                  <span className="text-xs text-zinc-500">{asset.name}</span>
                  <span className="text-[10px] text-zinc-400">x{item.quantity}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
