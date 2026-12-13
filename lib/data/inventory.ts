import type { SupabaseClient } from "@supabase/supabase-js";
import type { FurnitureAsset } from "@/lib/assets/registry";

export interface UserCharacter {
  id: string;
  user_id: string;
  character_id: string;
  unlocked_at: string;
}

export interface UserFurniture {
  id: string;
  user_id: string;
  furniture_id: string;
  quantity: number;
  acquired_at: string;
}

export async function getUserCharacters(
  supabase: SupabaseClient,
  userId: string,
): Promise<UserCharacter[]> {
  const { data, error } = await supabase
    .from("user_characters")
    .select()
    .eq("user_id", userId);
  if (error) throw error;
  return data as UserCharacter[];
}

/** exp 기준 해금 조건을 평가해, 아직 없는 캐릭터를 unlock 한다 (있으면 무시). */
export async function ensureCharactersUnlocked(
  supabase: SupabaseClient,
  userId: string,
  exp: number,
): Promise<void> {
  const unlocked: string[] = ["focusmon-egg"];
  if (exp >= 50) unlocked.push("focusmon-baby");
  if (exp >= 200) unlocked.push("focusmon-adult");

  const rows = unlocked.map((characterId) => ({
    user_id: userId,
    character_id: characterId,
  }));

  const { error } = await supabase
    .from("user_characters")
    .upsert(rows, { onConflict: "user_id,character_id", ignoreDuplicates: true });
  if (error) throw error;
}

export async function getUserFurniture(
  supabase: SupabaseClient,
  userId: string,
): Promise<UserFurniture[]> {
  const { data, error } = await supabase
    .from("user_furniture")
    .select()
    .eq("user_id", userId);
  if (error) throw error;
  return data as UserFurniture[];
}

export async function purchaseFurniture(
  supabase: SupabaseClient,
  userId: string,
  furniture: FurnitureAsset,
): Promise<UserFurniture> {
  const { data, error } = await supabase
    .rpc("purchase_furniture", {
      p_user_id: userId,
      p_furniture_id: furniture.id,
      p_price: furniture.price,
    })
    .single();
  if (error) throw error;
  return data as UserFurniture;
}
