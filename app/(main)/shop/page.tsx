"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { useSessionUser } from "@/contexts/UserContext";
import { getAllFurnitureAssets, type FurnitureAsset } from "@/lib/assets/registry";
import { getProfile, type Profile } from "@/lib/data/profile";
import { getUserFurniture, purchaseFurniture, type UserFurniture } from "@/lib/data/inventory";
import { useOnlineStatus } from "@/lib/hooks/useOnlineStatus";

export default function ShopPage() {
  const user = useSessionUser();
  const isOnline = useOnlineStatus();
  const furniture = getAllFurnitureAssets();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [owned, setOwned] = useState<UserFurniture[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const supabase = createClient();
    const [p, f] = await Promise.all([
      getProfile(supabase, user.id),
      getUserFurniture(supabase, user.id),
    ]);
    setProfile(p);
    setOwned(f);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const quantityOf = (id: string) => owned.find((o) => o.furniture_id === id)?.quantity ?? 0;

  const handleBuy = async (item: FurnitureAsset) => {
    setError(null);

    if (!isOnline) {
      setError("오프라인 상태입니다. 연결 후 구매해주세요.");
      return;
    }
    if (quantityOf(item.id) > 0) {
      setError(`이미 보유한 ${item.name}입니다.`);
      return;
    }
    if ((profile?.coin ?? 0) < item.price) {
      setError("Coin이 부족합니다.");
      return;
    }

    setBusyId(item.id);
    try {
      const supabase = createClient();
      await purchaseFurniture(supabase, user.id, item);
      await load();
    } catch {
      setError("구매에 실패했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-8 px-6 py-16">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">상점</h1>
        <span className="text-sm text-zinc-500">보유 Coin: {profile?.coin ?? "-"}</span>
      </div>

      {!isOnline && (
        <p className="rounded-lg bg-amber-100 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950 dark:text-amber-300">
          오프라인 상태입니다. 연결 후 다시 시도해주세요.
        </p>
      )}
      {error && <p className="text-xs text-red-500">{error}</p>}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {furniture.map((item) => {
          const owned = quantityOf(item.id) > 0;
          const insufficientCoin = (profile?.coin ?? 0) < item.price;
          const disabled = busyId === item.id || owned || insufficientCoin || !isOnline;

          return (
            <div
              key={item.id}
              className="flex flex-col items-center gap-2 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
            >
              <span className="text-4xl">{item.emoji}</span>
              <span className="text-sm font-medium">{item.name}</span>
              <span className="text-xs text-zinc-500">{item.price} Coin</span>
              {owned && <span className="text-[11px] text-zinc-400">보유 중</span>}
              <button
                onClick={() => handleBuy(item)}
                disabled={disabled}
                className="mt-1 w-full rounded-full bg-foreground px-3 py-1.5 text-xs font-medium text-background disabled:opacity-50"
              >
                {busyId === item.id
                  ? "구매 중..."
                  : owned
                    ? "보유 중"
                    : insufficientCoin
                      ? "Coin 부족"
                      : "구매"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
