-- FocusMon 2단계: 테이블 + RLS 정책
-- Supabase 대시보드 > SQL Editor에서 전체를 한 번에 실행하세요.

create extension if not exists "pgcrypto";

-- =========================================================
-- 1. profiles: 유저별 EXP / Coin / Streak
-- =========================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  exp integer not null default 0,
  coin integer not null default 0,
  streak integer not null default 0,
  last_active_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3단계: 캐릭터 피로도 (이탈 실패 시 상승, 정상 완수 시 회복)
alter table public.profiles add column if not exists fatigue integer not null default 0;

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- 회원가입 시 프로필 자동 생성
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =========================================================
-- 2. user_characters: 보유(해금) 캐릭터
-- =========================================================
create table if not exists public.user_characters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  character_id text not null,
  unlocked_at timestamptz not null default now(),
  unique (user_id, character_id)
);

alter table public.user_characters enable row level security;

drop policy if exists "user_characters_select_own" on public.user_characters;
create policy "user_characters_select_own" on public.user_characters
  for select using (auth.uid() = user_id);

drop policy if exists "user_characters_insert_own" on public.user_characters;
create policy "user_characters_insert_own" on public.user_characters
  for insert with check (auth.uid() = user_id);

drop policy if exists "user_characters_delete_own" on public.user_characters;
create policy "user_characters_delete_own" on public.user_characters
  for delete using (auth.uid() = user_id);

-- =========================================================
-- 3. user_furniture: 보유 가구 (수량)
-- =========================================================
create table if not exists public.user_furniture (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  furniture_id text not null,
  quantity integer not null default 1,
  acquired_at timestamptz not null default now(),
  unique (user_id, furniture_id)
);

alter table public.user_furniture enable row level security;

drop policy if exists "user_furniture_select_own" on public.user_furniture;
create policy "user_furniture_select_own" on public.user_furniture
  for select using (auth.uid() = user_id);

drop policy if exists "user_furniture_insert_own" on public.user_furniture;
create policy "user_furniture_insert_own" on public.user_furniture
  for insert with check (auth.uid() = user_id);

drop policy if exists "user_furniture_update_own" on public.user_furniture;
create policy "user_furniture_update_own" on public.user_furniture
  for update using (auth.uid() = user_id);

drop policy if exists "user_furniture_delete_own" on public.user_furniture;
create policy "user_furniture_delete_own" on public.user_furniture
  for delete using (auth.uid() = user_id);

-- =========================================================
-- 4. room_placements: 방 안 가구 배치 좌표
-- =========================================================
create table if not exists public.room_placements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  furniture_id text not null,
  x double precision not null default 0,
  y double precision not null default 0,
  created_at timestamptz not null default now()
);

alter table public.room_placements enable row level security;

drop policy if exists "room_placements_select_own" on public.room_placements;
create policy "room_placements_select_own" on public.room_placements
  for select using (auth.uid() = user_id);

drop policy if exists "room_placements_insert_own" on public.room_placements;
create policy "room_placements_insert_own" on public.room_placements
  for insert with check (auth.uid() = user_id);

drop policy if exists "room_placements_update_own" on public.room_placements;
create policy "room_placements_update_own" on public.room_placements
  for update using (auth.uid() = user_id);

drop policy if exists "room_placements_delete_own" on public.room_placements;
create policy "room_placements_delete_own" on public.room_placements
  for delete using (auth.uid() = user_id);

-- =========================================================
-- 5. study_logs: 집중 세션 기록 (오프라인 큐 동기화 대상)
-- =========================================================
create table if not exists public.study_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_seconds integer not null,
  completed boolean not null default true,
  exp_earned integer not null default 0,
  coin_earned integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.study_logs enable row level security;

drop policy if exists "study_logs_select_own" on public.study_logs;
create policy "study_logs_select_own" on public.study_logs
  for select using (auth.uid() = user_id);

drop policy if exists "study_logs_insert_own" on public.study_logs;
create policy "study_logs_insert_own" on public.study_logs
  for insert with check (auth.uid() = user_id);

-- =========================================================
-- 6. increment_rewards: EXP/Coin 원자적 증가 (RLS 하에서 본인만 호출 가능)
-- =========================================================
create or replace function public.increment_rewards(p_user_id uuid, p_exp integer, p_coin integer)
returns public.profiles
language plpgsql
security invoker
as $$
declare
  result public.profiles;
begin
  if auth.uid() <> p_user_id then
    raise exception 'not authorized';
  end if;

  update public.profiles
  set exp = exp + p_exp,
      coin = coin + p_coin,
      updated_at = now()
  where id = p_user_id
  returning * into result;

  return result;
end;
$$;

-- =========================================================
-- 7. purchase_furniture: Coin 차감 + 인벤토리 반영을 원자적으로 처리
-- =========================================================
create or replace function public.purchase_furniture(p_user_id uuid, p_furniture_id text, p_price integer)
returns public.user_furniture
language plpgsql
security invoker
as $$
declare
  result public.user_furniture;
begin
  if auth.uid() <> p_user_id then
    raise exception 'not authorized';
  end if;

  update public.profiles
  set coin = coin - p_price, updated_at = now()
  where id = p_user_id and coin >= p_price;

  if not found then
    raise exception 'insufficient coin';
  end if;

  insert into public.user_furniture (user_id, furniture_id, quantity)
  values (p_user_id, p_furniture_id, 1)
  on conflict (user_id, furniture_id)
  do update set quantity = public.user_furniture.quantity + 1
  returning * into result;

  return result;
end;
$$;

-- =========================================================
-- 권한 부여: RLS 정책은 "어떤 행을 볼 수 있는지"만 제어하고,
-- "테이블/함수 자체에 접근 가능한지"는 별도의 GRANT가 필요하다.
-- 이 GRANT가 없으면 로그인한 사용자도 permission denied를 받는다.
-- =========================================================
grant usage on schema public to authenticated;

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, delete on public.user_characters to authenticated;
grant select, insert, update, delete on public.user_furniture to authenticated;
grant select, insert, update, delete on public.room_placements to authenticated;
grant select, insert on public.study_logs to authenticated;

grant execute on function public.increment_rewards(uuid, integer, integer) to authenticated;
grant execute on function public.purchase_furniture(uuid, text, integer) to authenticated;

-- =========================================================
-- 8. complete_focus_session: 집중 세션 종료를 원자적으로 처리
--    - study_logs 기록
--    - 서버 시각 기준으로 "신고된 집중 시간"이 실제 경과 시간을 넘지 않는지 검증 (시간 조작 방지)
--    - 완수 시에만 EXP/Coin 지급(1분당 1EXP+1Coin), Streak 갱신, 피로도 회복, 캐릭터 해금
--    - 실패(이탈) 시 보상 없이 피로도만 +1
-- =========================================================
create or replace function public.complete_focus_session(
  p_user_id uuid,
  p_started_at timestamptz,
  p_duration_seconds integer,
  p_completed boolean
)
returns public.profiles
language plpgsql
security invoker
as $$
declare
  result public.profiles;
  server_elapsed double precision;
  exp_gain integer := 0;
  coin_gain integer := 0;
  today date := current_date;
  prev_last_date date;
  prev_streak integer;
  new_streak integer;
begin
  if auth.uid() <> p_user_id then
    raise exception 'not authorized';
  end if;

  if p_duration_seconds <= 0 or p_duration_seconds > 24 * 60 * 60 then
    raise exception 'invalid duration';
  end if;

  if p_started_at > now() + interval '5 seconds' then
    raise exception 'invalid started_at: in the future';
  end if;

  server_elapsed := extract(epoch from (now() - p_started_at));

  -- 서버 기준 실제 경과 시간이 신고된 집중 시간(허용 오차 5초)보다 짧으면 거부
  if server_elapsed < (p_duration_seconds - 5) then
    raise exception 'duration exceeds elapsed wall-clock time';
  end if;

  select last_active_date, streak into prev_last_date, prev_streak
  from public.profiles where id = p_user_id;

  if p_completed then
    exp_gain := floor(p_duration_seconds / 60.0)::integer;
    coin_gain := exp_gain;

    if prev_last_date is null or prev_last_date < today - 1 then
      new_streak := 1;
    elsif prev_last_date = today - 1 then
      new_streak := coalesce(prev_streak, 0) + 1;
    else
      new_streak := prev_streak; -- 오늘 이미 기록됨
    end if;
  else
    new_streak := prev_streak;
  end if;

  update public.profiles
  set exp = exp + exp_gain,
      coin = coin + coin_gain,
      streak = coalesce(new_streak, streak),
      last_active_date = case when p_completed then today else last_active_date end,
      fatigue = case
        when p_completed then greatest(fatigue - 1, 0)
        else least(fatigue + 1, 5)
      end,
      updated_at = now()
  where id = p_user_id
  returning * into result;

  insert into public.study_logs (
    user_id, started_at, ended_at, duration_seconds, completed, exp_earned, coin_earned
  ) values (
    p_user_id, p_started_at, now(), p_duration_seconds, p_completed, exp_gain, coin_gain
  );

  if p_completed then
    insert into public.user_characters (user_id, character_id)
    select p_user_id, c.character_id
    from (values ('focusmon-egg', 0), ('focusmon-baby', 50), ('focusmon-adult', 200))
      as c(character_id, threshold)
    where result.exp >= c.threshold
    on conflict (user_id, character_id) do nothing;
  end if;

  return result;
end;
$$;

grant execute on function public.complete_focus_session(uuid, timestamptz, integer, boolean) to authenticated;

-- =========================================================
-- 4단계: 대표 캐릭터 선택 + 방 안 캐릭터 좌표
-- =========================================================
alter table public.profiles add column if not exists selected_character_id text;
alter table public.profiles add column if not exists character_x double precision not null default 50;
alter table public.profiles add column if not exists character_y double precision not null default 50;

create or replace function public.set_selected_character(p_user_id uuid, p_character_id text)
returns public.profiles
language plpgsql
security invoker
as $$
declare
  result public.profiles;
begin
  if auth.uid() <> p_user_id then
    raise exception 'not authorized';
  end if;

  if not exists (
    select 1 from public.user_characters
    where user_id = p_user_id and character_id = p_character_id
  ) then
    raise exception 'character not unlocked';
  end if;

  update public.profiles
  set selected_character_id = p_character_id, updated_at = now()
  where id = p_user_id
  returning * into result;

  return result;
end;
$$;

grant execute on function public.set_selected_character(uuid, text) to authenticated;

-- =========================================================
-- 5단계: 멀티 스터디룸 (방 디렉토리). 실시간 참여자 동기화 자체는
-- Supabase Realtime Presence(DB 테이블 불필요)로 처리하고,
-- 이 테이블은 "현재 열려 있는 방 목록"을 보여주기 위한 용도다.
-- =========================================================
create table if not exists public.study_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  capacity integer not null default 6,
  created_at timestamptz not null default now()
);

alter table public.study_rooms enable row level security;

drop policy if exists "study_rooms_select_all" on public.study_rooms;
create policy "study_rooms_select_all" on public.study_rooms
  for select using (true);

drop policy if exists "study_rooms_insert_own" on public.study_rooms;
create policy "study_rooms_insert_own" on public.study_rooms
  for insert with check (auth.uid() = created_by);

drop policy if exists "study_rooms_delete_own" on public.study_rooms;
create policy "study_rooms_delete_own" on public.study_rooms
  for delete using (auth.uid() = created_by);

grant select, insert, delete on public.study_rooms to authenticated;
