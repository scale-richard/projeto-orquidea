-- ARQUIVO DA v1, guardado com o resto do legado. NAO rode no projeto atual:
-- o esquema em uso e supabase/schema.sql (salas, agentes, envios).
-- Caça ao Bug GC v2 — colar inteiro no SQL Editor do projeto caca-ao-bug-gc e clicar em Run
-- (se já tiver rodado a v1, rode antes o bloco de limpeza no fim deste arquivo)

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  status text not null default 'lobby' check (status in ('lobby','playing','results','ranking','finished')),
  current_round_id uuid,
  created_at timestamptz not null default now()
);
create table public.room_secrets (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  host_token uuid not null default gen_random_uuid()
);
create table public.players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  name text not null,
  avatar text not null default '🐞',
  created_at timestamptz not null default now()
);
create unique index players_room_name_uq on public.players (room_id, lower(name));
create index players_room_idx on public.players (room_id);
create table public.player_secrets (
  player_id uuid primary key references public.players(id) on delete cascade,
  token uuid not null default gen_random_uuid()
);
create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  idx int not null,
  total_rounds int not null,
  challenge_key text not null,
  title text not null,
  level text not null check (level in ('facil','medio','dificil')),
  multiplier numeric not null,
  element text not null default 'medo',
  story text not null default '',
  fn_name text not null,
  broken_code text not null,
  examples jsonb not null,
  time_limit_s int not null check (time_limit_s between 30 and 3600),
  status text not null default 'live' check (status in ('live','ended')),
  started_at timestamptz not null default now(),
  ends_at timestamptz not null
);
create index rounds_room_idx on public.rounds (room_id);
alter table public.rooms add constraint rooms_current_round_fk
  foreign key (current_round_id) references public.rounds(id) on delete set null;
create index rooms_current_round_idx on public.rooms (current_round_id);

-- Placar público (sem código e sem feedback)
create table public.scores (
  round_id uuid not null references public.rounds(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  player_name text not null,
  status text not null default 'pending' check (status in ('pending','passed','failed')),
  score int not null default 0,
  elapsed_ms int not null,
  updated_at timestamptz not null default now(),
  primary key (round_id, player_id)
);
create index scores_room_idx on public.scores (room_id);
create index scores_player_idx on public.scores (player_id);

-- Respostas (privadas: código e feedback)
create table public.submissions (
  id bigint generated always as identity primary key,
  round_id uuid not null references public.rounds(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  code text not null,
  status text not null default 'pending' check (status in ('pending','passed','failed')),
  feedback text,
  score int not null default 0,
  elapsed_ms int not null,
  submitted_at timestamptz not null default now(),
  validated_at timestamptz,
  unique (round_id, player_id)
);
create index submissions_room_status_idx on public.submissions (room_id, status);
create index submissions_player_idx on public.submissions (player_id);

alter table public.rooms enable row level security;
alter table public.room_secrets enable row level security;
alter table public.players enable row level security;
alter table public.player_secrets enable row level security;
alter table public.rounds enable row level security;
alter table public.scores enable row level security;
alter table public.submissions enable row level security;
create policy "rooms legiveis" on public.rooms for select to anon, authenticated using (true);
create policy "players legiveis" on public.players for select to anon, authenticated using (true);
create policy "rounds legiveis" on public.rounds for select to anon, authenticated using (true);
create policy "scores legiveis" on public.scores for select to anon, authenticated using (true);
revoke all on public.room_secrets, public.player_secrets, public.submissions from anon, authenticated;
revoke insert, update, delete on public.rooms, public.players, public.rounds, public.scores from anon, authenticated;

alter publication supabase_realtime add table public.rooms, public.players, public.rounds, public.scores;

create or replace function public.server_now()
returns timestamptz language sql stable set search_path = public as $$ select now() $$;

create or replace function public.check_host(p_room uuid, p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from room_secrets s where s.room_id = p_room and s.host_token = p_token) then
    raise exception 'host_invalido';
  end if;
end $$;

create or replace function public.check_player(p_player uuid, p_token uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from player_secrets s where s.player_id = p_player and s.token = p_token);
$$;

create or replace function public.create_room()
returns table (room_id uuid, code text, host_token uuid)
language plpgsql security definer set search_path = public as $$
declare v_code text; v_room uuid; v_token uuid; alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ'; i int;
begin
  loop
    v_code := '';
    for i in 1..4 loop
      v_code := v_code || substr(alphabet, 1 + floor(random()*length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from rooms r where r.code = v_code);
  end loop;
  insert into rooms (code) values (v_code) returning id into v_room;
  insert into room_secrets (room_id) values (v_room) returning room_secrets.host_token into v_token;
  return query select v_room, v_code, v_token;
end $$;

create or replace function public.host_recover(p_code text, p_token uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_room uuid;
begin
  select r.id into v_room from rooms r join room_secrets s on s.room_id = r.id
  where r.code = upper(btrim(p_code)) and s.host_token = p_token;
  if v_room is null then raise exception 'host_invalido'; end if;
  return v_room;
end $$;

create or replace function public.join_room(p_code text, p_name text, p_avatar text default '🐞')
returns table (player_id uuid, player_token uuid, room_id uuid)
language plpgsql security definer set search_path = public as $$
declare v_room uuid; v_name text := regexp_replace(btrim(coalesce(p_name,'')), '[[:cntrl:]]', '', 'g'); v_pid uuid; v_tok uuid;
begin
  select r.id into v_room from rooms r where r.code = upper(btrim(p_code));
  if v_room is null then raise exception 'sala_nao_encontrada'; end if;
  if length(v_name) < 1 or length(v_name) > 24 then raise exception 'nome_invalido'; end if;
  if (select count(*) from players p where p.room_id = v_room) >= 150 then raise exception 'sala_cheia'; end if;
  if exists (select 1 from players p where p.room_id = v_room and lower(p.name) = lower(v_name)) then
    raise exception 'nome_em_uso';
  end if;
  begin
    insert into players (room_id, name, avatar) values (v_room, v_name, left(coalesce(nullif(btrim(p_avatar),''), '🐞'), 8)) returning id into v_pid;
  exception when unique_violation then
    raise exception 'nome_em_uso';
  end;
  insert into player_secrets (player_id) values (v_pid) returning token into v_tok;
  return query select v_pid, v_tok, v_room;
end $$;

create or replace function public.host_start_round(
  p_room uuid, p_token uuid, p_key text, p_total int, p_title text, p_level text,
  p_story text, p_fn text, p_code text, p_examples jsonb, p_time int, p_element text default 'medo')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_idx int; v_mult numeric;
begin
  perform check_host(p_room, p_token);
  perform pg_advisory_xact_lock(hashtext(p_room::text));
  v_mult := case p_level when 'facil' then 1 when 'medio' then 1.5 when 'dificil' then 2 else null end;
  if v_mult is null or p_time is null or p_time < 30 or p_time > 3600
     or length(coalesce(p_code,'')) > 20000 or length(coalesce(p_title,'')) not between 1 and 200
     or jsonb_typeof(p_examples) <> 'array' or jsonb_array_length(p_examples) > 20 then
    raise exception 'parametros_invalidos';
  end if;
  update rounds set status = 'ended', ends_at = least(ends_at, now()) where room_id = p_room and status = 'live';
  select coalesce(max(idx),0)+1 into v_idx from rounds where room_id = p_room;
  insert into rounds (room_id, idx, total_rounds, challenge_key, title, level, multiplier, element, story, fn_name, broken_code, examples, time_limit_s, ends_at)
  values (p_room, v_idx, greatest(coalesce(p_total, v_idx), v_idx), p_key, p_title, p_level, v_mult,
          coalesce(nullif(btrim(p_element),''), 'medo'), coalesce(p_story,''), p_fn, p_code, p_examples, p_time, now() + make_interval(secs => p_time))
  returning id into v_id;
  update rooms set current_round_id = v_id, status = 'playing' where id = p_room;
  return v_id;
end $$;

create or replace function public.host_end_round(p_room uuid, p_token uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform check_host(p_room, p_token);
  update rounds set status = 'ended', ends_at = least(ends_at, now()) where room_id = p_room and status = 'live';
end $$;

create or replace function public.host_set_room_status(p_room uuid, p_token uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform check_host(p_room, p_token);
  if p_status not in ('results','ranking','finished') then raise exception 'parametros_invalidos'; end if;
  update rounds set status = 'ended', ends_at = least(ends_at, now()) where room_id = p_room and status = 'live';
  update rooms set status = p_status where id = p_room;
end $$;

create or replace function public.submit_answer(p_player uuid, p_token uuid, p_round uuid, p_code text)
returns bigint language plpgsql security definer set search_path = public as $$
declare r rounds%rowtype; v_name text; v_room uuid; v_id bigint; v_elapsed int;
begin
  if not check_player(p_player, p_token) then raise exception 'jogador_invalido'; end if;
  select p.name, p.room_id into v_name, v_room from players p where p.id = p_player;
  select * into r from rounds where id = p_round;
  if r.id is null or r.room_id <> v_room then raise exception 'rodada_invalida'; end if;
  if r.status <> 'live' and now() > r.ends_at + interval '4 seconds' then raise exception 'rodada_encerrada'; end if;
  if now() > r.ends_at + interval '4 seconds' then raise exception 'rodada_encerrada'; end if;
  if length(coalesce(p_code,'')) > 20000 then raise exception 'codigo_grande'; end if;
  v_elapsed := least(r.time_limit_s * 1000, floor(extract(epoch from (now() - r.started_at)) * 1000)::int);
  begin
    insert into submissions (round_id, room_id, player_id, code, elapsed_ms)
    values (p_round, v_room, p_player, coalesce(p_code,''), v_elapsed) returning id into v_id;
  exception when unique_violation then
    raise exception 'ja_enviou';
  end;
  insert into scores (round_id, room_id, player_id, player_name, status, score, elapsed_ms)
  values (p_round, v_room, p_player, v_name, 'pending', 0, v_elapsed);
  return v_id;
end $$;

create or replace function public.my_result(p_player uuid, p_token uuid, p_round uuid)
returns table (status text, feedback text, score int)
language plpgsql security definer set search_path = public as $$
begin
  if not check_player(p_player, p_token) then raise exception 'jogador_invalido'; end if;
  return query select s.status, s.feedback, s.score from submissions s where s.round_id = p_round and s.player_id = p_player;
end $$;

create or replace function public.host_pending(p_room uuid, p_token uuid)
returns table (id bigint, round_id uuid, challenge_key text, player_name text, code text)
language plpgsql security definer set search_path = public as $$
begin
  perform check_host(p_room, p_token);
  return query
    select s.id, s.round_id, r.challenge_key, p.name, s.code
    from submissions s join rounds r on r.id = s.round_id join players p on p.id = s.player_id
    where s.room_id = p_room and s.status = 'pending'
    order by s.submitted_at limit 40;
end $$;

create or replace function public.host_set_result(p_room uuid, p_token uuid, p_submission bigint, p_passed boolean, p_feedback text)
returns void language plpgsql security definer set search_path = public as $$
declare s submissions%rowtype; r rounds%rowtype; v_score int;
begin
  perform check_host(p_room, p_token);
  select * into s from submissions where id = p_submission and room_id = p_room for update;
  if s.id is null or s.status <> 'pending' then return; end if;
  select * into r from rounds where id = s.round_id;
  if p_passed then
    v_score := round((1000 + 500 * greatest(0, 1 - s.elapsed_ms::numeric / (r.time_limit_s * 1000))) * r.multiplier)::int;
  else
    v_score := 0;
  end if;
  update submissions set status = case when p_passed then 'passed' else 'failed' end,
    feedback = left(coalesce(p_feedback,''), 600), score = v_score, validated_at = now()
  where id = s.id;
  update scores set status = case when p_passed then 'passed' else 'failed' end, score = v_score, updated_at = now()
  where round_id = s.round_id and player_id = s.player_id;
end $$;

create or replace function public.host_round_submissions(p_room uuid, p_token uuid, p_round uuid)
returns table (id bigint, player_name text, code text, status text, feedback text, score int, elapsed_ms int)
language plpgsql security definer set search_path = public as $$
begin
  perform check_host(p_room, p_token);
  return query
    select s.id, p.name, s.code, s.status, s.feedback, s.score, s.elapsed_ms
    from submissions s join players p on p.id = s.player_id
    where s.round_id = p_round and s.room_id = p_room
    order by s.score desc, s.elapsed_ms;
end $$;

create or replace function public.host_remove_player(p_room uuid, p_token uuid, p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform check_host(p_room, p_token);
  delete from players where id = p_player and room_id = p_room;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.server_now(), public.create_room(), public.host_recover(text,uuid), public.join_room(text,text,text),
  public.host_start_round(uuid,uuid,text,int,text,text,text,text,text,jsonb,int,text),
  public.host_end_round(uuid,uuid), public.host_set_room_status(uuid,uuid,text),
  public.submit_answer(uuid,uuid,uuid,text), public.my_result(uuid,uuid,uuid),
  public.host_pending(uuid,uuid), public.host_set_result(uuid,uuid,bigint,boolean,text),
  public.host_round_submissions(uuid,uuid,uuid), public.host_remove_player(uuid,uuid,uuid)
to anon, authenticated;

/* ===== Limpeza da v1 (só se você já tinha rodado a versão anterior) =====
drop table if exists public.submissions, public.scores, public.player_secrets, public.room_secrets cascade;
alter table if exists public.rooms drop constraint if exists rooms_current_round_fk;
drop table if exists public.rounds, public.players, public.rooms cascade;
drop function if exists public.submit_attempt(uuid,uuid,uuid,text,int,int,int);
drop function if exists public.host_get_submissions(uuid,uuid,uuid);
drop function if exists public.host_start_round(uuid,uuid,text,text,text,text,text,jsonb,int);
*/
