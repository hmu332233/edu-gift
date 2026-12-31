-- =============================================================================
-- gift-for-team : Supabase 스키마 (단일 마이그레이션, 재실행 안전)
-- Supabase Dashboard > SQL Editor 에 전체를 붙여넣고 실행하세요.
--
-- [초기 관리자 등록] 이 파일 실행 후, 아래 문장을 본인 이메일로 바꿔 실행합니다.
--   insert into public.admins (email) values ('you@example.com') on conflict do nothing;
-- 관리자 추가/삭제는 항상 SQL Editor 에서만 합니다(앱에서는 변경 불가).
--
-- [보안 전제] Authentication > Providers 에서 Email 만 켜고 Confirm email 을 유지하세요.
--   비밀번호 로그인은 끌 수 없으므로, 인증번호(otp)로 로그인한 세션만 인정합니다.
--   모든 권한 판단은 JWT 의 email(소문자) 기준입니다.
--
-- [가입 제한] Authentication > Hooks > Before User Created 에서
--   public.hook_allow_invited_only 를 켜면 초대받지 않은 계정은 가입되지 않습니다.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- 1. 테이블
-- ----------------------------------------------------------------------------
create table if not exists public.admins (
  email text primary key check (email = lower(trim(email)))
);

create table if not exists public.settings (
  id                  int primary key check (id = 1),
  is_open             boolean not null default false,
  first_come_count    int not null default 5 check (first_come_count >= 0),
  unboxing_theme      text not null default 'capsule' check (unboxing_theme in ('capsule', 'silver', 'black')),
  draw_mode           text not null default 'classic' check (draw_mode in ('classic', 'choice')),
  chance_rate         int not null default 40 check (chance_rate >= 1 and chance_rate <= 100),
  chance_reward_count int not null default 2 check (chance_reward_count >= 1 and chance_reward_count <= 5),
  guaranteed_label    text not null default '확정 캡슐',
  chance_label        text not null default '도전 캡슐',
  updated_at          timestamptz not null default now()
);

create table if not exists public.whitelist (
  email      text primary key check (email = lower(trim(email)) and email <> ''),
  created_at timestamptz not null default now()
);

create table if not exists public.gifticons (
  id           uuid primary key default gen_random_uuid(),
  storage_path text unique not null,
  sha256       text unique not null,
  label        text,
  pool         text not null default 'guaranteed' check (pool in ('guaranteed', 'chance')),
  content_type text,
  size_bytes   int,
  created_at   timestamptz not null default now()
);

create table if not exists public.participations (
  email       text primary key references public.whitelist (email),
  seq         int not null,
  result      text check (result in ('win', 'lose')),
  choice      text check (choice in ('guaranteed', 'chance')),
  gifticon_id uuid unique references public.gifticons (id),
  created_at  timestamptz default now()
);

-- 1인 다장(예: 도전 캡슐 2장) 배정을 위한 조인 테이블 (gifticon_id unique로 중복 배정 물리적 차단)
create table if not exists public.participation_gifticons (
  email       text not null references public.participations (email) on delete cascade,
  gifticon_id uuid unique not null references public.gifticons (id),
  sort_order  int not null default 0,
  primary key (email, gifticon_id)
);

-- 기존 테이블에 안전하게 컬럼 추가 (재실행 안전 마이그레이션)
alter table public.settings add column if not exists draw_mode text not null default 'classic' check (draw_mode in ('classic', 'choice'));
alter table public.settings add column if not exists chance_rate int not null default 40 check (chance_rate >= 1 and chance_rate <= 100);
alter table public.settings add column if not exists chance_reward_count int not null default 2 check (chance_reward_count >= 1 and chance_reward_count <= 5);
alter table public.settings add column if not exists guaranteed_label text not null default '확정 캡슐';
alter table public.settings add column if not exists chance_label text not null default '도전 캡슐';
alter table public.gifticons add column if not exists pool text not null default 'guaranteed' check (pool in ('guaranteed', 'chance'));
alter table public.participations add column if not exists choice text check (choice in ('guaranteed', 'chance'));

-- 기존 단일 배정 기록을 participation_gifticons 로 안전하게 백필
insert into public.participation_gifticons (email, gifticon_id, sort_order)
select email, gifticon_id, 0
from public.participations
where gifticon_id is not null
on conflict do nothing;

create table if not exists public.audit_log (
  id          bigint generated always as identity primary key,
  actor_email text,
  action      text,
  detail      jsonb,
  created_at  timestamptz default now()
);

insert into public.settings (id) values (1) on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 2. 헬퍼 함수
-- ----------------------------------------------------------------------------
create or replace function public.current_email()
returns text
language sql stable
set search_path = public
as $$
  select case
    when auth.jwt() -> 'amr' @> '[{"method": "otp"}]'::jsonb then lower(trim(coalesce(auth.jwt() ->> 'email', '')))
    else ''
  end;
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from admins where email = public.current_email());
$$;

-- Storage 정책용: 로그인 사용자 본인에게 배정된 기프티콘 객체인지 확인
create or replace function public.can_read_gifticon(p_object_name text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from participation_gifticons pg
    join gifticons g on g.id = pg.gifticon_id
    where pg.email = public.current_email()
      and g.storage_path = p_object_name
  ) or exists (
    select 1
    from participations p
    join gifticons g on g.id = p.gifticon_id
    where p.email = public.current_email()
      and g.storage_path = p_object_name
  );
$$;

-- Storage 정책용: 이미 누군가에게 배정된 객체인지 확인(삭제 차단)
create or replace function public.is_gifticon_assigned(p_object_name text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from participation_gifticons pg
    join gifticons g on g.id = pg.gifticon_id
    where g.storage_path = p_object_name
  ) or exists (
    select 1
    from participations p
    join gifticons g on g.id = p.gifticon_id
    where g.storage_path = p_object_name
  );
$$;

create or replace function public.event_is_open()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce((select is_open from settings where id = 1), false);
$$;

-- 내부용: 참여 결과 JSON (seq/확률/수량 미포함, 다장 지급 시 gifticons 배열 포함)
create or replace function public._participation_json(p_email text)
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select jsonb_build_object(
    'result', p.result,
    'gifticon_path', g.storage_path,
    'gifticon_label', g.label,
    'gifticons', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object('path', g2.storage_path, 'label', g2.label)
          order by pg.sort_order, g2.id
        )
        from participation_gifticons pg
        join gifticons g2 on g2.id = pg.gifticon_id
        where pg.email = p.email
      ),
      case
        when g.storage_path is not null then jsonb_build_array(jsonb_build_object('path', g.storage_path, 'label', g.label))
        else '[]'::jsonb
      end
    ),
    'created_at', p.created_at
  )
  from participations p
  left join gifticons g on g.id = p.gifticon_id
  where p.email = p_email;
$$;

-- ----------------------------------------------------------------------------
-- 3. 트리거 (이메일 정규화 / 오픈 중 잠금 / 설정 보호)
-- ----------------------------------------------------------------------------
create or replace function public.tg_normalize_email()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.email := lower(trim(new.email));
  return new;
end;
$$;

drop trigger if exists a_normalize_email on public.whitelist;
create trigger a_normalize_email
  before insert or update on public.whitelist
  for each row execute function public.tg_normalize_email();

drop trigger if exists a_normalize_email on public.admins;
create trigger a_normalize_email
  before insert or update on public.admins
  for each row execute function public.tg_normalize_email();

-- 오픈 중에는 명단/기프티콘 추가·수정·삭제 불가 (마감 후 가능)
create or replace function public.tg_block_when_open()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if public.event_is_open() then
    raise exception 'EVENT_OPEN_LOCKED'
      using hint = '이벤트가 열려 있는 동안에는 초대 명단과 기프티콘을 변경할 수 없습니다. 먼저 마감하세요.';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- 오픈 중에는 초대 명단 수정·삭제 불가(추가 INSERT 는 허용)
drop trigger if exists b_block_when_open on public.whitelist;
create trigger b_block_when_open
  before update or delete on public.whitelist
  for each row execute function public.tg_block_when_open();

drop trigger if exists b_block_when_open on public.gifticons;
create trigger b_block_when_open
  before insert or update or delete on public.gifticons
  for each row execute function public.tg_block_when_open();

-- 설정: updated_at 갱신, 진행 중/참여 기록이 있을 때 추첨 규칙 변경 차단
create or replace function public.tg_settings_guard()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if (
    new.first_come_count is distinct from old.first_come_count
    or new.draw_mode is distinct from old.draw_mode
    or new.chance_rate is distinct from old.chance_rate
    or new.chance_reward_count is distinct from old.chance_reward_count
  ) and (old.is_open or exists (select 1 from participations)) then
    raise exception 'FIRST_COME_LOCKED'
      using hint = '이벤트가 열려 있거나 참여 기록이 있으면 추첨 규칙을 바꿀 수 없습니다.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists settings_guard on public.settings;
create trigger settings_guard
  before update on public.settings
  for each row execute function public.tg_settings_guard();

-- ----------------------------------------------------------------------------
-- 4. RLS : 일반 사용자는 테이블 직접 접근 불가, 관리자만 관리 테이블 접근
-- ----------------------------------------------------------------------------
alter table public.admins                  enable row level security;
alter table public.settings                enable row level security;
alter table public.whitelist               enable row level security;
alter table public.gifticons               enable row level security;
alter table public.participations          enable row level security;
alter table public.participation_gifticons enable row level security;
alter table public.audit_log               enable row level security;

revoke all on public.admins, public.settings, public.whitelist, public.gifticons,
              public.participations, public.participation_gifticons, public.audit_log
  from anon, authenticated;

grant select on public.admins, public.settings, public.whitelist, public.gifticons,
                public.participations, public.participation_gifticons, public.audit_log
  to authenticated;
grant insert, update, delete on public.whitelist to authenticated;
grant insert, delete on public.gifticons to authenticated;
grant update (label, pool) on public.gifticons to authenticated;
-- is_open 은 admin_set_open RPC 로만 변경 가능(컬럼 권한 미부여)
grant update (first_come_count, unboxing_theme, draw_mode, chance_rate, chance_reward_count, guaranteed_label, chance_label) on public.settings to authenticated;

drop policy if exists admins_admin_select on public.admins;
create policy admins_admin_select on public.admins
  for select to authenticated using (public.is_admin());

drop policy if exists settings_admin_select on public.settings;
create policy settings_admin_select on public.settings
  for select to authenticated using (public.is_admin());
drop policy if exists settings_admin_update on public.settings;
create policy settings_admin_update on public.settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists whitelist_admin_select on public.whitelist;
create policy whitelist_admin_select on public.whitelist
  for select to authenticated using (public.is_admin());
drop policy if exists whitelist_admin_insert on public.whitelist;
create policy whitelist_admin_insert on public.whitelist
  for insert to authenticated with check (public.is_admin());
drop policy if exists whitelist_admin_update on public.whitelist;
create policy whitelist_admin_update on public.whitelist
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists whitelist_admin_delete on public.whitelist;
create policy whitelist_admin_delete on public.whitelist
  for delete to authenticated using (public.is_admin());

drop policy if exists gifticons_admin_select on public.gifticons;
create policy gifticons_admin_select on public.gifticons
  for select to authenticated using (public.is_admin());
drop policy if exists gifticons_admin_insert on public.gifticons;
create policy gifticons_admin_insert on public.gifticons
  for insert to authenticated with check (public.is_admin());
drop policy if exists gifticons_admin_update on public.gifticons;
create policy gifticons_admin_update on public.gifticons
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists gifticons_admin_delete on public.gifticons;
create policy gifticons_admin_delete on public.gifticons
  for delete to authenticated using (public.is_admin());

-- participations / audit_log : 관리자 조회만. 쓰기는 SECURITY DEFINER RPC 로만.
drop policy if exists participations_admin_select on public.participations;
create policy participations_admin_select on public.participations
  for select to authenticated using (public.is_admin());

drop policy if exists participation_gifticons_admin_select on public.participation_gifticons;
create policy participation_gifticons_admin_select on public.participation_gifticons
  for select to authenticated using (public.is_admin());

drop policy if exists audit_log_admin_select on public.audit_log;
create policy audit_log_admin_select on public.audit_log
  for select to authenticated using (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. RPC
-- ----------------------------------------------------------------------------

-- 내 상태 조회. seq / 확률 / 남은 수량은 절대 반환하지 않는다.
-- phase: 'open' | 'before'(아직 아무도 참여하지 않은 닫힘) | 'closed'(참여 기록이 있는 닫힘)
create or replace function public.get_my_status()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  v_email    text := public.current_email();
  v_settings settings%rowtype;
  v_listed   boolean;
begin
  if v_email = '' then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select * into v_settings from settings where id = 1;
  v_listed := exists (select 1 from whitelist where email = v_email);

  return jsonb_build_object(
    'email', v_email,
    'is_admin', exists (select 1 from admins where email = v_email),
    'is_whitelisted', v_listed,
    'is_open', coalesce(v_settings.is_open, false),
    'phase', case
               when coalesce(v_settings.is_open, false) then 'open'
               when exists (select 1 from participations) then 'closed'
               else 'before'
             end,
    'unboxing_theme', coalesce(v_settings.unboxing_theme, 'capsule'),
    'draw_mode', coalesce(v_settings.draw_mode, 'classic'),
    'chance_reward_count', coalesce(v_settings.chance_reward_count, 2),
    'guaranteed_label', coalesce(nullif(trim(v_settings.guaranteed_label), ''), '확정 캡슐'),
    'chance_label', coalesce(nullif(trim(v_settings.chance_label), ''), '도전 캡슐'),
    'guaranteed_available', exists (
      select 1 from gifticons g
      where g.pool = 'guaranteed'
        and not exists (select 1 from participation_gifticons pg where pg.gifticon_id = g.id)
        and not exists (select 1 from participations p where p.gifticon_id = g.id)
    ),
    'chance_available', (
      select count(*) >= coalesce(v_settings.chance_reward_count, 2)
      from gifticons g
      where g.pool = 'chance'
        and not exists (select 1 from participation_gifticons pg where pg.gifticon_id = g.id)
        and not exists (select 1 from participations p where p.gifticon_id = g.id)
    ),
    'participation', public._participation_json(v_email)
  );
end;
$$;

-- 선물 상자 열기 (1인 1회, 멱등, 완전 직렬화, 도전 캡슐 다장 지급 지원)
drop function if exists public.claim_gift();
create or replace function public.claim_gift(p_choice text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_email        text := public.current_email();
  v_settings     settings%rowtype;
  v_done         int;
  v_total        int;
  v_remain       int;
  v_reward_count int := 1;
  v_result       text := 'lose';
  v_gifticons    uuid[] := '{}';
  v_choice       text := null;
begin
  if v_email = '' then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  -- 동시 클릭 완전 직렬화
  perform pg_advisory_xact_lock(7772026);

  -- 멱등: 이미 참여했으면 기존 결과 반환(마감 후에도 조회 가능)
  if exists (select 1 from participations where email = v_email) then
    return public._participation_json(v_email);
  end if;

  if not exists (select 1 from whitelist where email = v_email) then
    raise exception 'NOT_WHITELISTED';
  end if;

  select * into v_settings from settings where id = 1;
  if not coalesce(v_settings.is_open, false) then
    raise exception 'EVENT_CLOSED';
  end if;

  select count(*) into v_done from participations;

  if coalesce(v_settings.draw_mode, 'classic') = 'choice' then
    if p_choice not in ('guaranteed', 'chance') then
      raise exception 'INVALID_CHOICE';
    end if;
    v_choice := p_choice;
    v_reward_count := case when v_choice = 'chance' then coalesce(v_settings.chance_reward_count, 2) else 1 end;

    select count(*) into v_remain
    from gifticons g
    where g.pool = v_choice
      and not exists (select 1 from participation_gifticons pg where pg.gifticon_id = g.id)
      and not exists (select 1 from participations p where p.gifticon_id = g.id);

    if v_remain < v_reward_count then
      raise exception 'POOL_EMPTY'
        using hint = '선택한 캡슐의 기프티콘이 모두 소진됐습니다. 남은 캡슐을 선택해 주세요.';
    end if;

    if v_choice = 'guaranteed' then
      v_result := 'win';
    elsif random() * 100 < coalesce(v_settings.chance_rate, 40) then
      v_result := 'win';
    end if;

    if v_result = 'win' then
      select array_agg(sub.id) into v_gifticons
      from (
        select g.id
        from gifticons g
        where g.pool = v_choice
          and not exists (select 1 from participation_gifticons pg where pg.gifticon_id = g.id)
          and not exists (select 1 from participations p where p.gifticon_id = g.id)
        order by random()
        limit v_reward_count
      ) sub;
    end if;
  else
    select count(*) into v_total from whitelist;
    select count(*) into v_remain
    from gifticons g
    where not exists (select 1 from participation_gifticons pg where pg.gifticon_id = g.id)
      and not exists (select 1 from participations p where p.gifticon_id = g.id);

    if v_done < v_settings.first_come_count and v_remain > 0 then
      v_result := 'win';
    elsif v_remain > 0 and random() * (v_total - v_done) < v_remain then
      v_result := 'win';
    end if;

    if v_result = 'win' then
      select array_agg(sub.id) into v_gifticons
      from (
        select g.id
        from gifticons g
        where not exists (select 1 from participation_gifticons pg where pg.gifticon_id = g.id)
          and not exists (select 1 from participations p where p.gifticon_id = g.id)
        order by random()
        limit 1
      ) sub;
    end if;
  end if;

  insert into participations (email, seq, result, choice, gifticon_id)
  values (v_email, v_done + 1, v_result, v_choice, v_gifticons[1]);

  if coalesce(array_length(v_gifticons, 1), 0) > 0 then
    insert into participation_gifticons (email, gifticon_id, sort_order)
    select v_email, gid, ord - 1
    from unnest(v_gifticons) with ordinality as t(gid, ord);
  end if;

  return public._participation_json(v_email);
end;
$$;

-- 오픈/마감 전환
create or replace function public.admin_set_open(p_is_open boolean)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_settings  settings%rowtype;
  v_gifticons int;
  v_whitelist int;
begin
  if not public.is_admin() then
    raise exception 'NOT_ADMIN';
  end if;
  if p_is_open is null then
    raise exception 'INVALID_ARGUMENT';
  end if;

  perform pg_advisory_xact_lock(7772026);

  select * into v_settings from settings where id = 1;
  select count(*) into v_gifticons from gifticons;
  select count(*) into v_whitelist from whitelist;

  if p_is_open then
    if v_whitelist <= 0 then
      raise exception 'OPEN_CHECK_FAILED' using hint = '초대 명단이 비어 있습니다.';
    end if;
    if coalesce(v_settings.draw_mode, 'classic') = 'choice' then
      if v_gifticons <= 0 then
        raise exception 'OPEN_CHECK_FAILED' using hint = '등록된 기프티콘이 없습니다.';
      end if;
    else
      if v_gifticons < v_settings.first_come_count then
        raise exception 'OPEN_CHECK_FAILED' using hint = '기프티콘 수가 선착순 인원보다 적습니다.';
      end if;
      if v_gifticons > v_whitelist then
        raise exception 'OPEN_CHECK_FAILED' using hint = '기프티콘 수가 초대 인원보다 많습니다.';
      end if;
    end if;
  end if;

  update settings set is_open = p_is_open where id = 1;

  insert into audit_log (actor_email, action, detail)
  values (
    public.current_email(),
    case when p_is_open then 'event_open' else 'event_close' end,
    jsonb_build_object(
      'gifticons', v_gifticons,
      'whitelist', v_whitelist,
      'draw_mode', v_settings.draw_mode,
      'first_come_count', v_settings.first_come_count,
      'chance_rate', v_settings.chance_rate
    )
  );

  return jsonb_build_object('is_open', p_is_open);
end;
$$;

-- 테스트 리셋: 닫힌 상태에서만, 'RESET' 확인 후 참여 기록 전체 삭제
create or replace function public.admin_reset_event(p_confirm text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_deleted int;
begin
  if not public.is_admin() then
    raise exception 'NOT_ADMIN';
  end if;
  if p_confirm is distinct from 'RESET' then
    raise exception 'CONFIRM_MISMATCH';
  end if;

  perform pg_advisory_xact_lock(7772026);

  if public.event_is_open() then
    raise exception 'EVENT_OPEN_LOCKED' using hint = '먼저 이벤트를 마감하세요.';
  end if;

  delete from participations where true;
  get diagnostics v_deleted = row_count;

  insert into audit_log (actor_email, action, detail)
  values (public.current_email(), 'event_reset', jsonb_build_object('deleted_participations', v_deleted));

  return jsonb_build_object('deleted', v_deleted);
end;
$$;

-- 함수 실행 권한: 로그인 사용자만. 내부 함수는 직접 호출 불가.
revoke all on function public.current_email()               from public, anon;
revoke all on function public.is_admin()                    from public, anon;
revoke all on function public.can_read_gifticon(text)       from public, anon;
revoke all on function public.is_gifticon_assigned(text)    from public, anon;
revoke all on function public.event_is_open()               from public, anon;
revoke all on function public._participation_json(text)     from public, anon, authenticated;
revoke all on function public.tg_normalize_email()          from public, anon, authenticated;
revoke all on function public.tg_block_when_open()          from public, anon, authenticated;
revoke all on function public.tg_settings_guard()           from public, anon, authenticated;
revoke all on function public.get_my_status()               from public, anon;
revoke all on function public.claim_gift(text)              from public, anon;
revoke all on function public.admin_set_open(boolean)       from public, anon;
revoke all on function public.admin_reset_event(text)       from public, anon;

grant execute on function public.current_email()            to authenticated;
grant execute on function public.is_admin()                 to authenticated;
grant execute on function public.can_read_gifticon(text)    to authenticated;
grant execute on function public.is_gifticon_assigned(text) to authenticated;
grant execute on function public.event_is_open()            to authenticated;
grant execute on function public.get_my_status()            to authenticated;
grant execute on function public.claim_gift(text)           to authenticated;
grant execute on function public.admin_set_open(boolean)    to authenticated;
grant execute on function public.admin_reset_event(text)    to authenticated;

create or replace function public.hook_allow_invited_only(event jsonb)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(event -> 'user' ->> 'email', '')));
begin
  if exists (select 1 from public.whitelist where email = v_email)
     or exists (select 1 from public.admins where email = v_email) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'NOT_INVITED'));
end;
$$;

revoke all on function public.hook_allow_invited_only(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_allow_invited_only(jsonb) to supabase_auth_admin;

-- ----------------------------------------------------------------------------
-- 6. Storage : private bucket 'gifticons'
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gifticons', 'gifticons', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 관리자: 조회 / 업로드(닫힌 동안만) / 삭제(닫힌 동안 + 미배정 객체만)
drop policy if exists gifticons_admin_read on storage.objects;
create policy gifticons_admin_read on storage.objects
  for select to authenticated
  using (bucket_id = 'gifticons' and public.is_admin());

drop policy if exists gifticons_admin_upload on storage.objects;
create policy gifticons_admin_upload on storage.objects
  for insert to authenticated
  with check (bucket_id = 'gifticons' and public.is_admin() and not public.event_is_open());

drop policy if exists gifticons_admin_remove on storage.objects;
create policy gifticons_admin_remove on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'gifticons'
    and public.is_admin()
    and not public.event_is_open()
    and not public.is_gifticon_assigned(name)
  );

-- 일반 사용자: participations 에서 본인에게 배정된 기프티콘 객체만 다운로드
drop policy if exists gifticons_owner_read on storage.objects;
create policy gifticons_owner_read on storage.objects
  for select to authenticated
  using (bucket_id = 'gifticons' and public.can_read_gifticon(name));
