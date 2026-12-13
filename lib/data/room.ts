import type { SupabaseClient } from "@supabase/supabase-js";

export interface RoomPlacement {
  id: string;
  user_id: string;
  furniture_id: string;
  x: number;
  y: number;
  created_at: string;
}

export async function getRoomPlacements(
  supabase: SupabaseClient,
  userId: string,
): Promise<RoomPlacement[]> {
  const { data, error } = await supabase
    .from("room_placements")
    .select()
    .eq("user_id", userId);
  if (error) throw error;
  return data as RoomPlacement[];
}

export async function addPlacement(
  supabase: SupabaseClient,
  userId: string,
  furnitureId: string,
  x: number,
  y: number,
): Promise<RoomPlacement> {
  const { data, error } = await supabase
    .from("room_placements")
    .insert({ user_id: userId, furniture_id: furnitureId, x, y })
    .select()
    .single();
  if (error) throw error;
  return data as RoomPlacement;
}

export async function updatePlacementPosition(
  supabase: SupabaseClient,
  id: string,
  x: number,
  y: number,
): Promise<void> {
  const { error } = await supabase.from("room_placements").update({ x, y }).eq("id", id);
  if (error) throw error;
}

export async function removePlacement(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from("room_placements").delete().eq("id", id);
  if (error) throw error;
}
