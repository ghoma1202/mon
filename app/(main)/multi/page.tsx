"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { useSessionUser } from "@/contexts/UserContext";
import { getRepresentativeCharacter } from "@/lib/assets/registry";
import { getCharacterMoodClass } from "@/lib/assets/animation";
import { getProfile, type Profile } from "@/lib/data/profile";
import { createStudyRoom, listStudyRooms, type StudyRoom } from "@/lib/data/rooms";
import {
  ROOM_CAPACITY,
  useStudyRoomPresence,
  type ParticipantStatus,
} from "@/lib/hooks/useStudyRoomPresence";
import { useOnlineStatus } from "@/lib/hooks/useOnlineStatus";

const STATUS_LABEL: Record<ParticipantStatus, string> = {
  studying: "공부 중",
  resting: "쉬는 중",
  fatigue: "피로함",
};

export default function MultiStudyRoomPage() {
  const user = useSessionUser();
  const isOnline = useOnlineStatus();
  const supabase = useMemo(() => createClient(), []);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [rooms, setRooms] = useState<StudyRoom[]>([]);
  const [newRoomName, setNewRoomName] = useState("");
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const loadRooms = async () => {
    try {
      setRooms(await listStudyRooms(supabase));
      setListError(null);
    } catch {
      setListError("방 목록을 불러오지 못했습니다.");
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadRooms();
    getProfile(supabase, user.id).then(setProfile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const character = getRepresentativeCharacter(
    profile ?? { selected_character_id: null, exp: 0 },
  );
  const fatigue = profile?.fatigue ?? 0;
  const today = new Date().toISOString().slice(0, 10);
  const studiedToday = profile?.last_active_date === today;
  const myStatus: ParticipantStatus = fatigue > 0 ? "fatigue" : studiedToday ? "studying" : "resting";

  const self = {
    userId: user.id,
    nickname: user.email?.split("@")[0] ?? "익명",
    emoji: character.emoji,
    status: myStatus,
  };

  const { participants, joined, error, join, leave } = useStudyRoomPresence(
    supabase,
    activeRoomId,
    self,
  );

  const handleCreateRoom = async () => {
    const name = newRoomName.trim() || `${self.nickname}의 스터디룸`;
    try {
      const room = await createStudyRoom(supabase, user.id, name);
      setNewRoomName("");
      await loadRooms();
      setActiveRoomId(room.id);
    } catch {
      setListError("방 생성에 실패했습니다.");
    }
  };

  const handleJoin = (roomId: string) => setActiveRoomId(roomId);

  const handleLeave = async () => {
    await leave();
    setActiveRoomId(null);
  };

  useEffect(() => {
    if (activeRoomId) void join();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoomId]);

  if (!activeRoomId) {
    return (
      <div className="flex flex-col gap-8 px-6 py-16">
        <h1 className="text-2xl font-semibold">멀티 스터디룸</h1>

        {!isOnline && (
          <p className="rounded-lg bg-amber-100 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950 dark:text-amber-300">
            오프라인 상태입니다. 연결 후 다시 시도해주세요.
          </p>
        )}

        <div className="flex gap-2">
          <input
            value={newRoomName}
            onChange={(e) => setNewRoomName(e.target.value)}
            placeholder="새 방 이름 (비워두면 자동 생성)"
            className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-foreground dark:border-zinc-700"
          />
          <button
            onClick={handleCreateRoom}
            disabled={!isOnline}
            className="rounded-full bg-foreground px-4 py-2 text-xs font-medium text-background disabled:opacity-50"
          >
            방 만들기
          </button>
        </div>

        {listError && <p className="text-xs text-red-500">{listError}</p>}

        <div className="flex flex-col gap-2">
          {rooms.length === 0 ? (
            <p className="text-xs text-zinc-500">아직 열린 방이 없습니다. 첫 방을 만들어보세요.</p>
          ) : (
            rooms.map((room) => (
              <div
                key={room.id}
                className="flex items-center justify-between rounded-xl border border-zinc-200 px-4 py-3 dark:border-zinc-800"
              >
                <span className="text-sm font-medium">{room.name}</span>
                <button
                  onClick={() => handleJoin(room.id)}
                  disabled={!isOnline}
                  className="rounded-full border border-zinc-300 px-3 py-1.5 text-xs font-medium disabled:opacity-50 dark:border-zinc-700"
                >
                  입장
                </button>
              </div>
            ))
          )}
        </div>

        <p className="text-xs text-zinc-500">
          방당 최대 {ROOM_CAPACITY}명까지 참여할 수 있습니다. 정원이 가득 차면 입장이 제한됩니다.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 px-6 py-16">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">
          {rooms.find((r) => r.id === activeRoomId)?.name ?? "스터디룸"}
        </h1>
        <button
          onClick={handleLeave}
          className="rounded-full border border-zinc-300 px-4 py-2 text-xs font-medium dark:border-zinc-700"
        >
          나가기
        </button>
      </div>

      {error && (
        <p className="rounded-lg bg-red-100 px-3 py-2 text-xs text-red-600 dark:bg-red-950 dark:text-red-400">
          {error}
        </p>
      )}

      {joined && (
        <>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {Array.from({ length: ROOM_CAPACITY }).map((_, i) => {
              const p = participants[i];
              const isMe = p?.userId === user.id;
              return (
                <div
                  key={p?.userId ?? `empty-${i}`}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-4 ${
                    isMe ? "border-foreground" : p ? "border-zinc-200 dark:border-zinc-800" : "border-dashed border-zinc-300 dark:border-zinc-700"
                  }`}
                >
                  <span className={`text-3xl ${p ? getCharacterMoodClass(toMood(p.status)) : ""}`}>
                    {p ? p.emoji : "➕"}
                  </span>
                  <span className="truncate text-[11px] font-medium">
                    {p ? (isMe ? `나 (${p.nickname})` : p.nickname) : "빈 자리"}
                  </span>
                  {p && (
                    <span className="text-[10px] text-zinc-500">{STATUS_LABEL[p.status]}</span>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-xs text-zinc-500">
            현재 {participants.length}/{ROOM_CAPACITY}명 참여 중 · 실시간으로 동기화됩니다.
          </p>
        </>
      )}
    </div>
  );
}

function toMood(status: ParticipantStatus) {
  if (status === "fatigue") return "fatigue" as const;
  if (status === "studying") return "studying" as const;
  return "resting" as const;
}
