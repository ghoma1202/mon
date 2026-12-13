"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { useSessionUser } from "@/contexts/UserContext";
import { getRepresentativeCharacter } from "@/lib/assets/registry";
import { getCharacterMoodClass, type CharacterMood } from "@/lib/assets/animation";
import { getProfile, type Profile } from "@/lib/data/profile";
import { saveFocusSession } from "@/lib/data/session";
import { registerOfflineSync } from "@/lib/offline/sync";

interface Preset {
  key: string;
  label: string;
  focusMinutes: number;
  breakMinutes: number;
}

const PRESETS: Preset[] = [
  { key: "25-5", label: "25분 집중 / 5분 휴식", focusMinutes: 25, breakMinutes: 5 },
  { key: "50-10", label: "50분 집중 / 10분 휴식", focusMinutes: 50, breakMinutes: 10 },
  { key: "custom", label: "직접 설정", focusMinutes: 0, breakMinutes: 0 },
];

type Phase = "idle" | "focus" | "away" | "break";

const AWAY_GRACE_SECONDS = 10;

function formatMMSS(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export default function TimerPage() {
  const user = useSessionUser();
  const [profile, setProfile] = useState<Profile | null>(null);

  const [presetKey, setPresetKey] = useState("25-5");
  const [customFocus, setCustomFocus] = useState(30);
  const [customBreak, setCustomBreak] = useState(5);

  const [phase, setPhase] = useState<Phase>("idle");
  const [remaining, setRemaining] = useState(0);
  const [awayRemaining, setAwayRemaining] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // 실제 벽시계 기준으로 계산하기 위한 참조값들 (setInterval 누적 오차/탭 비활성화에 의한 드리프트 방지)
  const deadlineRef = useRef<number | null>(null);
  const focusStartedAtRef = useRef<string | null>(null);
  const focusTotalSecondsRef = useRef(0);
  const awayDeadlineRef = useRef<number | null>(null);
  const breakMinutesRef = useRef(5);

  const activePreset = PRESETS.find((p) => p.key === presetKey) ?? PRESETS[0];
  const focusMinutes = presetKey === "custom" ? customFocus : activePreset.focusMinutes;
  const breakMinutes = presetKey === "custom" ? customBreak : activePreset.breakMinutes;

  const loadProfile = async () => {
    const supabase = createClient();
    setProfile(await getProfile(supabase, user.id));
  };

  const persistFocusResult = async (completed: boolean) => {
    const startedAt = focusStartedAtRef.current;
    if (!startedAt) return;

    const elapsedSeconds = Math.round((Date.now() - new Date(startedAt).getTime()) / 1000);
    const durationSeconds = completed ? focusTotalSecondsRef.current : elapsedSeconds;

    const supabase = createClient();
    const result = await saveFocusSession(supabase, {
      user_id: user.id,
      started_at: startedAt,
      duration_seconds: durationSeconds,
      completed,
    });

    if (result.profile) setProfile(result.profile);

    if (result.rejected) {
      setMessage("세션 검증에 실패해 보상이 지급되지 않았습니다. (비정상적인 시간 조작이 감지됨)");
    } else if (result.queued) {
      setMessage(
        completed
          ? "오프라인 상태입니다. 연결되면 자동으로 보상이 반영됩니다."
          : "오프라인 상태입니다. 연결되면 기록이 동기화됩니다.",
      );
    } else if (completed) {
      const exp = Math.floor(focusTotalSecondsRef.current / 60);
      setMessage(`집중 완료! +${exp} EXP, +${exp} Coin`);
    } else {
      setMessage("탭 이탈로 세션이 실패 처리되었습니다. (보상 없음, 피로도 +1)");
    }
  };

  const handleFocusComplete = () => {
    void persistFocusResult(true);
    const breakSeconds = breakMinutesRef.current * 60;
    deadlineRef.current = Date.now() + breakSeconds * 1000;
    setRemaining(breakSeconds);
    setPhase("break");
  };

  const handleFocusFail = () => {
    void persistFocusResult(false);
    awayDeadlineRef.current = null;
    setAwayRemaining(null);
    setRemaining(0);
    setPhase("idle");
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadProfile();
    const supabase = createClient();
    return registerOfflineSync(supabase, () => {
      void loadProfile();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 메인 카운트다운 (focus / break) — setInterval 누적이 아니라 deadline(epoch ms)과의 차이로 매번 재계산
  useEffect(() => {
    if (phase !== "focus" && phase !== "break") return;

    const tick = () => {
      const deadline = deadlineRef.current;
      if (deadline === null) return;
      const left = (deadline - Date.now()) / 1000;
      if (left <= 0) {
        setRemaining(0);
        if (phase === "focus") {
          handleFocusComplete();
        } else {
          setPhase("idle");
          setMessage("휴식 완료! 다음 집중을 시작해보세요.");
        }
        return;
      }
      setRemaining(left);
    };

    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // 탭 이탈 / 창 비활성화 감지 (focus 단계에서만 페널티 대상)
  useEffect(() => {
    if (phase !== "focus" && phase !== "away") return;

    const goAway = () => {
      awayDeadlineRef.current = Date.now() + AWAY_GRACE_SECONDS * 1000;
      setPhase("away");
    };

    const comeBack = () => {
      awayDeadlineRef.current = null;
      setAwayRemaining(null);
      setPhase((p) => (p === "away" ? "focus" : p));
    };

    const onVisibility = () => (document.hidden ? goAway() : comeBack());

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", goAway);
    window.addEventListener("focus", comeBack);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", goAway);
      window.removeEventListener("focus", comeBack);
    };
  }, [phase]);

  // 이탈 10초 카운트다운
  useEffect(() => {
    if (phase !== "away") return;

    const tick = () => {
      const deadline = awayDeadlineRef.current;
      if (deadline === null) return;
      const left = (deadline - Date.now()) / 1000;
      if (left <= 0) {
        setAwayRemaining(0);
        handleFocusFail();
        return;
      }
      setAwayRemaining(left);
    };

    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const start = () => {
    const seconds = focusMinutes * 60;
    if (seconds <= 0) return;
    focusStartedAtRef.current = new Date().toISOString();
    focusTotalSecondsRef.current = seconds;
    breakMinutesRef.current = breakMinutes;
    deadlineRef.current = Date.now() + seconds * 1000;
    setRemaining(seconds);
    setMessage(null);
    setPhase("focus");
  };

  const character = getRepresentativeCharacter(
    profile ?? { selected_character_id: null, exp: 0 },
  );
  const fatigue = profile?.fatigue ?? 0;

  const statusLabel = useMemo(() => {
    if (phase === "away") return "이탈 경고";
    if (phase === "focus") return "집중 중";
    if (phase === "break") return "휴식 중";
    return fatigue > 0 ? "피로함" : "대기 중";
  }, [phase, fatigue]);

  const mood: CharacterMood =
    phase === "away" || (phase === "idle" && fatigue > 0)
      ? "fatigue"
      : phase === "focus"
        ? "studying"
        : phase === "break"
          ? "resting"
          : "idle";

  const statusClass =
    phase === "away"
      ? "bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400"
      : phase === "focus"
        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
        : phase === "break"
          ? "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-400"
          : fatigue > 0
            ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400"
            : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300";

  return (
    <div className="flex flex-col items-center gap-8 px-6 py-16">
      <h1 className="text-2xl font-semibold">타이머</h1>

      {phase === "idle" && (
        <div className="flex flex-col items-center gap-3">
          <div className="flex flex-wrap justify-center gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                onClick={() => setPresetKey(p.key)}
                className={`rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                  presetKey === p.key
                    ? "border-foreground bg-foreground text-background"
                    : "border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {presetKey === "custom" && (
            <div className="flex items-center gap-4 text-xs text-zinc-500">
              <label className="flex items-center gap-1.5">
                집중
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={customFocus}
                  onChange={(e) => setCustomFocus(Math.max(1, Number(e.target.value) || 1))}
                  className="w-16 rounded border border-zinc-300 px-2 py-1 text-center dark:border-zinc-700"
                />
                분
              </label>
              <label className="flex items-center gap-1.5">
                휴식
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={customBreak}
                  onChange={(e) => setCustomBreak(Math.max(1, Number(e.target.value) || 1))}
                  className="w-16 rounded border border-zinc-300 px-2 py-1 text-center dark:border-zinc-700"
                />
                분
              </label>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col items-center gap-2">
        <span className={`text-7xl ${getCharacterMoodClass(mood)}`}>{character.emoji}</span>
        <p className="text-sm text-zinc-500">{character.name}</p>
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${statusClass}`}>
          {statusLabel}
        </span>
      </div>

      <div className="text-5xl font-mono tabular-nums">{formatMMSS(remaining)}</div>

      {phase === "away" && awayRemaining !== null && (
        <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-center dark:border-red-900 dark:bg-red-950">
          <p className="text-sm font-semibold text-red-600 dark:text-red-400">
            {Math.ceil(awayRemaining)}초 안에 돌아오지 않으면 세션이 실패 처리됩니다!
          </p>
        </div>
      )}

      {message && (
        <p className="max-w-sm text-center text-sm text-zinc-600 dark:text-zinc-400">{message}</p>
      )}

      <div className="flex gap-3">
        {phase === "idle" && (
          <button
            onClick={start}
            className="rounded-full bg-foreground px-6 py-2.5 text-sm font-medium text-background"
          >
            집중 시작
          </button>
        )}
        {phase === "break" && (
          <button
            onClick={() => {
              setPhase("idle");
              setRemaining(0);
            }}
            className="rounded-full border border-zinc-300 px-6 py-2.5 text-sm font-medium dark:border-zinc-700"
          >
            휴식 건너뛰기
          </button>
        )}
        {(phase === "focus" || phase === "away") && (
          <button
            onClick={handleFocusFail}
            className="rounded-full border border-zinc-300 px-6 py-2.5 text-sm font-medium dark:border-zinc-700"
          >
            중단
          </button>
        )}
      </div>

      <p className="max-w-sm text-center text-xs text-zinc-500">
        탭을 벗어나거나 창이 비활성화되면 10초 이내 복귀해야 세션이 유지됩니다. 보상은 1분당 1
        EXP + 1 Coin이며, 서버에 기록된 실제 경과 시간과 대조해 검증됩니다.
      </p>
    </div>
  );
}
