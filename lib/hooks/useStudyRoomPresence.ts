"use client";

import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";

export type ParticipantStatus = "studying" | "resting" | "fatigue";

export interface ParticipantMeta {
  userId: string;
  nickname: string;
  emoji: string;
  status: ParticipantStatus;
}

export const ROOM_CAPACITY = 6;

interface UseStudyRoomPresenceResult {
  participants: ParticipantMeta[];
  joined: boolean;
  error: string | null;
  join: () => Promise<void>;
  leave: () => Promise<void>;
}

/**
 * Supabase Realtime Presence로 방 입장/퇴장과 참여자 상태를 동기화한다.
 * DB 테이블 없이 채널(presence) 자체가 "현재 접속 중인 사람" 목록을 들고 있다.
 */
export function useStudyRoomPresence(
  supabase: SupabaseClient,
  roomId: string | null,
  self: ParticipantMeta,
): UseStudyRoomPresenceResult {
  const [participants, setParticipants] = useState<ParticipantMeta[]>([]);
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const selfRef = useRef(self);
  useEffect(() => {
    selfRef.current = self;
  }, [self]);

  const leave = async () => {
    const channel = channelRef.current;
    channelRef.current = null;
    if (channel) {
      await channel.untrack();
      await supabase.removeChannel(channel);
    }
    setJoined(false);
    setParticipants([]);
    setError(null);
  };

  const join = async () => {
    if (!roomId || channelRef.current) return;
    setError(null);

    const channel = supabase.channel(`study-room:${roomId}`, {
      config: { presence: { key: self.userId } },
    });

    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState<ParticipantMeta>();
      const list = Object.values(state)
        .map((entries) => entries[0])
        .filter((v): v is NonNullable<typeof v> => Boolean(v))
        .map((v): ParticipantMeta => ({
          userId: v.userId,
          nickname: v.nickname,
          emoji: v.emoji,
          status: v.status,
        }));
      setParticipants(list);
    });

    channel.subscribe(async (status) => {
      if (status !== "SUBSCRIBED") return;

      const state = channel.presenceState<ParticipantMeta>();
      const currentKeys = Object.keys(state);
      const alreadyIn = currentKeys.includes(self.userId);

      if (!alreadyIn && currentKeys.length >= ROOM_CAPACITY) {
        setError(`방 정원(최대 ${ROOM_CAPACITY}명)이 가득 찼습니다.`);
        await supabase.removeChannel(channel);
        return;
      }

      await channel.track(selfRef.current);
      channelRef.current = channel;
      setJoined(true);
    });
  };

  // 내 상태(이모지/상태 등)가 바뀌면 이미 입장한 채널에도 즉시 반영한다.
  useEffect(() => {
    if (joined && channelRef.current) {
      void channelRef.current.track(self);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [self.status, self.emoji, self.nickname]);

  useEffect(() => {
    return () => {
      void leave();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  return { participants, joined, error, join, leave };
}
