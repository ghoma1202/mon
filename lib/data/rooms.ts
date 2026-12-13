import type { SupabaseClient } from "@supabase/supabase-js";

export interface StudyRoom {
  id: string;
  name: string;
  created_by: string;
  capacity: number;
  created_at: string;
}

export async function listStudyRooms(supabase: SupabaseClient): Promise<StudyRoom[]> {
  const { data, error } = await supabase
    .from("study_rooms")
    .select()
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return data as StudyRoom[];
}

export async function createStudyRoom(
  supabase: SupabaseClient,
  userId: string,
  name: string,
): Promise<StudyRoom> {
  const { data, error } = await supabase
    .from("study_rooms")
    .insert({ name, created_by: userId })
    .select()
    .single();
  if (error) throw error;
  return data as StudyRoom;
}
