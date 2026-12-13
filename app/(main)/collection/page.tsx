"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { useSessionUser } from "@/contexts/UserContext";
import {
  CHARACTER_REGISTRY,
  CHARACTER_STAGE_ORDER,
  EVOLUTION_THRESHOLDS,
  getCharacterLine,
} from "@/lib/assets/registry";
import { getCharacterMoodClass } from "@/lib/assets/animation";
import { getProfile, setSelectedCharacter, type Profile } from "@/lib/data/profile";
import { getUserCharacters, type UserCharacter } from "@/lib/data/inventory";

const STAGE_LABEL: Record<string, string> = {
  egg: "알",
  baby: "아기",
  adult: "어른",
};

export default function CollectionPage() {
  const user = useSessionUser();
  const characters = Object.values(CHARACTER_REGISTRY);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [owned, setOwned] = useState<UserCharacter[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    const supabase = createClient();
    const [p, chars] = await Promise.all([
      getProfile(supabase, user.id),
      getUserCharacters(supabase, user.id),
    ]);
    setProfile(p);
    setOwned(chars);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isUnlocked = (characterId: string) => owned.some((o) => o.character_id === characterId);
  const requiredExp = (characterId: string) =>
    EVOLUTION_THRESHOLDS.find((t) => t.id === characterId)?.minExp ?? 0;

  const handleSelect = async (characterId: string) => {
    setBusyId(characterId);
    try {
      const supabase = createClient();
      const updated = await setSelectedCharacter(supabase, user.id, characterId);
      setProfile(updated);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-8 px-6 py-16">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">캐릭터 도감</h1>
        {profile && <span className="text-xs text-zinc-500">보유 EXP: {profile.exp}</span>}
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {CHARACTER_STAGE_ORDER.map((stage) => {
          const character = characters.find((c) => c.stage === stage);
          if (!character) return null;
          const unlocked = isUnlocked(character.id);
          const isRepresentative = profile?.selected_character_id === character.id;

          return (
            <div
              key={character.id}
              className={`flex flex-col items-center gap-2 rounded-xl border p-5 ${
                isRepresentative
                  ? "border-foreground"
                  : "border-zinc-200 dark:border-zinc-800"
              } ${unlocked ? "" : "opacity-40"}`}
            >
              <span
                className={`text-5xl ${
                  unlocked
                    ? getCharacterMoodClass(
                        isRepresentative ? ((profile?.fatigue ?? 0) > 0 ? "fatigue" : "resting") : "idle",
                      )
                    : ""
                }`}
              >
                {unlocked ? character.emoji : "❔"}
              </span>
              <span className="text-sm font-medium">{unlocked ? character.name : "???"}</span>
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-500 dark:bg-zinc-800">
                {STAGE_LABEL[stage]} 단계
              </span>

              {unlocked ? (
                <>
                  <p className="text-center text-xs text-zinc-500">{character.description}</p>
                  <p className="text-center text-xs italic text-zinc-400">
                    &ldquo;{getCharacterLine(stage, profile?.fatigue ?? 0)}&rdquo;
                  </p>
                  <button
                    onClick={() => handleSelect(character.id)}
                    disabled={isRepresentative || busyId === character.id}
                    className="mt-1 rounded-full border border-zinc-300 px-3 py-1 text-[11px] font-medium disabled:opacity-50 dark:border-zinc-700"
                  >
                    {isRepresentative ? "대표 캐릭터" : "대표로 설정"}
                  </button>
                </>
              ) : (
                <p className="text-center text-xs text-zinc-500">
                  EXP {requiredExp(character.id)} 이상 달성 시 해금
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
