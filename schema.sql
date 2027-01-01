-- شغّل هذا الملف مرة واحدة في Supabase > SQL Editor
create extension if not exists pgcrypto with schema extensions;

create table if not exists users(
  id uuid primary key default gen_random_uuid(), name text not null,
  token text unique not null, created_at timestamptz not null default now());
create table if not exists cycles(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade, started_at timestamptz not null);
create table if not exists presses(
  id uuid primary key, cycle_id uuid not null references cycles on delete cascade,
  at timestamptz not null);
create table if not exists visits(
  id uuid primary key, user_id uuid not null references users on delete cascade,
  login_at timestamptz not null default now(), last_seen timestamptz not null default now(),
  logout_at timestamptz);
create table if not exists events(
  id bigserial primary key, user_id uuid not null references users on delete cascade,
  type text not null, at timestamptz not null default now());
create table if not exists messages(
  id bigserial primary key, user_id uuid not null references users on delete cascade,
  body text not null, sent_at timestamptz not null default now(), read_at timestamptz);
create table if not exists admin_secret(hash text not null);

-- لا أحد يقرأ الجداول مباشرة: كل شيء عبر الدوال
alter table users enable row level security;
alter table cycles enable row level security;
alter table presses enable row level security;
alter table visits enable row level security;
alter table events enable row level security;
alter table messages enable row level security;
alter table admin_secret enable row level security;

-- السجل القديم لا يتعدل
create or replace function no_edit() returns trigger language plpgsql as
$$ begin raise exception 'السجل لا يمكن تعديله'; end $$;
drop trigger if exists lock_presses on presses;
create trigger lock_presses before update on presses for each row execute function no_edit();
drop trigger if exists lock_cycles on cycles;
create trigger lock_cycles before update on cycles for each row execute function no_edit();

create or replace function uid(p_token text) returns uuid
language plpgsql security definer set search_path=public as $$
declare u uuid; begin
  select id into u from users where token=p_token;
  if u is null then raise exception 'bad_token'; end if; return u; end $$;

create or replace function register(p_name text) returns json
language plpgsql security definer set search_path=public,extensions as $$
declare t text := encode(gen_random_bytes(8),'hex'); u uuid; begin
  if length(trim(p_name)) not between 1 and 40 then raise exception 'bad_name'; end if;
  insert into users(name,token) values(trim(p_name),t) returning id into u;
  insert into events(user_id,type) values(u,'register');
  return json_build_object('token',t); end $$;

create or replace function cycles_json(u uuid) returns json
language sql security definer set search_path=public as $$
  select coalesce(json_agg(x order by x.started_at desc),'[]') from (
    select c.id, c.started_at, count(p.id)::int as count
    from cycles c left join presses p on p.cycle_id=c.id
    where c.user_id=u group by c.id) x $$;

create or replace function seconds_of(u uuid) returns bigint
language sql security definer set search_path=public as $$
  select coalesce(sum(extract(epoch from last_seen-login_at)),0)::bigint from visits where user_id=u $$;

create or replace function state(p_token text) returns json
language plpgsql security definer set search_path=public as $$
declare u uuid := uid(p_token); begin
  return (select json_build_object('name',name,'created_at',created_at,'now',now(),
    'cycles',cycles_json(u),'seconds',seconds_of(u),
    'messages',(select coalesce(json_agg(m order by m.sent_at),'[]') from messages m where user_id=u and read_at is null))
    from users where id=u); end $$;

create or replace function press(p_token text, p_id uuid, p_at timestamptz) returns json
language plpgsql security definer set search_path=public as $$
declare u uuid := uid(p_token); c uuid; t timestamptz; begin
  perform 1 from users where id=u for update;
  -- يقبل الضغطات المحفوظة بدون نت خلال 48 ساعة فقط
  t := case when p_at between now()-interval '48 hours' and now()+interval '1 minute' then p_at else now() end;
  if not exists(select 1 from presses where id=p_id) then
    select id into c from cycles where user_id=u and t>=started_at and t<started_at+interval '24 hours'
      order by started_at desc limit 1;
    if c is null then insert into cycles(user_id,started_at) values(u,t) returning id into c; end if;
    insert into presses values(p_id,c,t);
    insert into events(user_id,type,at) values(u,'press',t);
  end if;
  return state(p_token); end $$;

create or replace function ping(p_token text, p_visit uuid, p_end boolean default false) returns void
language plpgsql security definer set search_path=public as $$
declare u uuid := uid(p_token); begin
  insert into visits(id,user_id) values(p_visit,u) on conflict(id) do update
    set last_seen=now(), logout_at=case when p_end then now() else null end
    where visits.user_id=u and now()-visits.last_seen < interval '2 minutes';
  if p_end then update visits set logout_at=now() where id=p_visit and user_id=u; end if; end $$;

create or replace function log_event(p_token text, p_type text) returns void
language sql security definer set search_path=public as $$
  insert into events(user_id,type) values(uid(p_token),left(p_type,40)) $$;

create or replace function read_message(p_token text, p_msg bigint) returns void
language sql security definer set search_path=public as $$
  update messages set read_at=now() where id=p_msg and user_id=uid(p_token) $$;

-- الحذف بيد صاحب البيانات فقط
create or replace function delete_cycle(p_token text, p_cycle uuid) returns json
language plpgsql security definer set search_path=public as $$
begin delete from cycles where id=p_cycle and user_id=uid(p_token); return state(p_token); end $$;
create or replace function delete_me(p_token text) returns void
language sql security definer set search_path=public as $$ delete from users where id=uid(p_token) $$;

create or replace function check_admin(p_pass text) returns void
language plpgsql security definer set search_path=public,extensions as $$
begin
  if not exists(select 1 from admin_secret where hash=crypt(p_pass,hash)) then
    raise exception 'bad_admin'; end if; end $$;

create or replace function admin_overview(p_pass text) returns json
language plpgsql security definer set search_path=public as $$
begin perform check_admin(p_pass);
  return (select coalesce(json_agg(json_build_object('id',id,'name',name,'created_at',created_at,
    'seconds',seconds_of(id),'cycles',cycles_json(id),
    'visits',(select coalesce(json_agg(v),'[]') from (select login_at,last_seen,logout_at from visits where user_id=users.id order by login_at desc limit 20) v),
    'events',(select coalesce(json_agg(e),'[]') from (select type,at from events where user_id=users.id order by at desc limit 30) e)
  ) order by created_at),'[]') from users); end $$;

create or replace function admin_send(p_pass text, p_user uuid, p_body text) returns void
language plpgsql security definer set search_path=public as $$
begin perform check_admin(p_pass);
  insert into messages(user_id,body) values(p_user,left(p_body,300)); end $$;

-- الدوال المساعدة ليست متاحة من الإنترنت
revoke execute on function uid(text), cycles_json(uuid), seconds_of(uuid), check_admin(text) from public, anon, authenticated;

-- كلمة سر الأدمن: غيّرها (12 حرف على الأقل) ثم شغّل السطرين
delete from admin_secret;
insert into admin_secret values (extensions.crypt('CHANGE-ME-please', extensions.gen_salt('bf')));
