import type { SupabaseClient } from "@supabase/supabase-js";

export interface Profile {
  id: string;
  exp: number;
  coin: number;
  streak: number;
  fatigue: number;
  last_active_date: string | null;
  selected_character_id: string | null;
  character_x: number;
  character_y: number;
  created_at: string;
  updated_at: string;
}

export async function getProfile(supabase: SupabaseClient, userId: string): Promise<Profile> {
  const { data, error } = await supabase
    .from("profiles")
    .select()
    .eq("id", userId)
    .single();
  if (error) throw error;
  return data as Profile;
}

export async function setSelectedCharacter(
  supabase: SupabaseClient,
  userId: string,
  characterId: string,
): Promise<Profile> {
  const { data, error } = await supabase
    .rpc("set_selected_character", { p_user_id: userId, p_character_id: characterId })
    .single();
  if (error) throw error;
  return data as Profile;
}

export async function updateCharacterPosition(
  supabase: SupabaseClient,
  userId: string,
  x: number,
  y: number,
): Promise<void> {
  const { error } = await supabase
    .from("profiles")
    .update({ character_x: x, character_y: y })
    .eq("id", userId);
  if (error) throw error;
}

export async function incrementRewards(
  supabase: SupabaseClient,
  userId: string,
  exp: number,
  coin: number,
): Promise<Profile> {
  const { data, error } = await supabase
    .rpc("increment_rewards", { p_user_id: userId, p_exp: exp, p_coin: coin })
    .single();
  if (error) throw error;
  return data as Profile;
}
