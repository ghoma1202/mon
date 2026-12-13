"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { useSessionUser } from "@/contexts/UserContext";
import { getRepresentativeCharacter } from "@/lib/assets/registry";
import { getProfile, type Profile } from "@/lib/data/profile";
import { listStudyLogs, type StudyLog } from "@/lib/data/studyLogs";

const DAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];
const DAILY_GOAL_MINUTES = 60;

function dateKey(d: Date): string {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString().slice(0, 10);
}

type Tab = "daily" | "weekly" | "monthly";

export default function ReportPage() {
  const user = useSessionUser();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [logs, setLogs] = useState<StudyLog[]>([]);
  const [tab, setTab] = useState<Tab>("weekly");

  useEffect(() => {
    const supabase = createClient();
    const since = new Date();
    since.setDate(since.getDate() - 34); // 월간 뷰(최근 5주)까지 커버
    Promise.all([
      getProfile(supabase, user.id),
      listStudyLogs(supabase, user.id, since.toISOString()),
    ]).then(([p, l]) => {
      setProfile(p);
      setLogs(l);
    });
  }, [user.id]);

  const completedLogs = useMemo(() => logs.filter((l) => l.completed), [logs]);
  const character = getRepresentativeCharacter(
    profile ?? { selected_character_id: null, exp: 0 },
  );

  const minutesByDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const log of completedLogs) {
      const key = dateKey(new Date(log.started_at));
      map.set(key, (map.get(key) ?? 0) + log.duration_seconds / 60);
    }
    return map;
  }, [completedLogs]);

  const today = new Date();

  // 일간: 오늘 시간대별(0~23시) 집중 분
  const hourlyMinutes = useMemo(() => {
    const buckets = Array(24).fill(0);
    const todayKey = dateKey(today);
    for (const log of completedLogs) {
      const started = new Date(log.started_at);
      if (dateKey(started) !== todayKey) continue;
      buckets[started.getHours()] += log.duration_seconds / 60;
    }
    return buckets;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completedLogs]);

  // 주간: 최근 7일
  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - i));
      return { date: d, minutes: minutesByDay.get(dateKey(d)) ?? 0 };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minutesByDay]);

  // 월간: 최근 5주 합계
  const weeklyTotals = useMemo(() => {
    return Array.from({ length: 5 }).map((_, i) => {
      const weekIndex = 4 - i;
      let total = 0;
      for (let d = 0; d < 7; d++) {
        const day = new Date(today);
        day.setDate(today.getDate() - weekIndex * 7 - d);
        total += minutesByDay.get(dateKey(day)) ?? 0;
      }
      const label = weekIndex === 0 ? "이번 주" : `${weekIndex}주 전`;
      return { label, minutes: total };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minutesByDay]);

  // 잔디: 최근 28일, 하루 목표(DAILY_GOAL_MINUTES) 달성 시 대표 캐릭터 도장
  const grassDays = useMemo(() => {
    return Array.from({ length: 28 }).map((_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (27 - i));
      const key = dateKey(d);
      const minutes = minutesByDay.get(key) ?? 0;
      return { key, achieved: minutes >= DAILY_GOAL_MINUTES };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minutesByDay]);

  const maxHourly = Math.max(...hourlyMinutes, 1);
  const maxWeekly = Math.max(...weekDays.map((d) => d.minutes), 1);
  const maxMonthly = Math.max(...weeklyTotals.map((w) => w.minutes), 1);

  return (
    <div className="flex flex-col gap-8 px-6 py-16">
      <h1 className="text-2xl font-semibold">학습 리포트</h1>

      <div className="flex gap-2">
        {([
          { key: "daily", label: "일간" },
          { key: "weekly", label: "주간" },
          { key: "monthly", label: "월간" },
        ] as { key: Tab; label: string }[]).map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-full border px-4 py-1.5 text-xs font-medium ${
              tab === t.key
                ? "border-foreground bg-foreground text-background"
                : "border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "daily" && (
        <div>
          <h2 className="mb-3 text-sm font-medium text-zinc-500">오늘 시간대별 순공 시간(분)</h2>
          <div className="flex items-end gap-1 h-32">
            {hourlyMinutes.map((minutes, hour) => (
              <div key={hour} className="flex flex-1 flex-col items-center gap-1">
                <div
                  className="w-full rounded-t bg-foreground/80"
                  style={{ height: `${Math.max((minutes / maxHourly) * 100, minutes > 0 ? 4 : 0)}%` }}
                  title={`${hour}시: ${Math.round(minutes)}분`}
                />
                {hour % 4 === 0 && <span className="text-[9px] text-zinc-400">{hour}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "weekly" && (
        <div>
          <h2 className="mb-3 text-sm font-medium text-zinc-500">최근 7일 순공 시간(분)</h2>
          <div className="flex items-end gap-3 h-32">
            {weekDays.map(({ date, minutes }, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-2">
                <div
                  className="w-full rounded-t bg-foreground/80"
                  style={{ height: `${Math.max((minutes / maxWeekly) * 100, 2)}%` }}
                  title={`${Math.round(minutes)}분`}
                />
                <span className="text-xs text-zinc-500">{DAY_LABELS[date.getDay()]}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "monthly" && (
        <div>
          <h2 className="mb-3 text-sm font-medium text-zinc-500">최근 5주 순공 시간(분)</h2>
          <div className="flex items-end gap-4 h-32">
            {weeklyTotals.map((w, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-2">
                <div
                  className="w-full rounded-t bg-foreground/80"
                  style={{ height: `${Math.max((w.minutes / maxMonthly) * 100, 2)}%` }}
                  title={`${Math.round(w.minutes)}분`}
                />
                <span className="text-xs text-zinc-500">{w.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <h2 className="mb-3 text-sm font-medium text-zinc-500">
          성취 잔디 심기 (최근 28일, 하루 {DAILY_GOAL_MINUTES}분 이상 달성 시 도장)
        </h2>
        <div className="grid grid-cols-7 gap-1.5">
          {grassDays.map((day) => (
            <div
              key={day.key}
              title={day.key}
              className="flex aspect-square items-center justify-center rounded bg-zinc-100 text-sm dark:bg-zinc-800"
            >
              {day.achieved ? character.emoji : ""}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
