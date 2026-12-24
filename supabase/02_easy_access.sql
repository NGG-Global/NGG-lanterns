-- פנסי השאלות: כניסת צוות בסיסמה אחת, ופתיחת סדנאות מהמסך
-- מריצים אחרי 01_schema.sql. להחלפת הסיסמה: מריצים שוב את הקובץ עם סיסמה חדשה.
begin;

-- כאן כותבים את סיסמת הצוות, בין הגרשיים. לפחות 8 תווים. אין לשמור את הסיסמה ב-GitHub.
select set_config('lanterns.new_password', 'לכתוב-כאן-סיסמה', true);

alter table public.lanterns_sessions add column if not exists archived boolean not null default false;
create table if not exists public.lanterns_staff_password (
  id boolean primary key default true check (id), salt text not null, hash text not null
);
create table if not exists public.lanterns_staff_tokens (
  hash text primary key, expires_at timestamptz not null
);
create table if not exists public.lanterns_staff_failures (
  id bigint generated always as identity primary key, at timestamptz not null default now()
);
alter table public.lanterns_staff_password enable row level security;
alter table public.lanterns_staff_tokens enable row level security;
alter table public.lanterns_staff_failures enable row level security;
revoke all on public.lanterns_staff_password, public.lanterns_staff_tokens, public.lanterns_staff_failures from anon, authenticated;

create or replace function public.lanterns_hash(p text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;

-- שמירת הסיסמה וניתוק כל המכשירים שהתחברו בסיסמה הקודמת
do $$
declare v text := btrim(current_setting('lanterns.new_password')); v_salt text := gen_random_uuid()::text;
begin
  if v = 'לכתוב-כאן-סיסמה' then raise exception 'יש לכתוב סיסמת צוות בראש הקובץ ולהריץ שוב. שום דבר לא השתנה.'; end if;
  if char_length(v) < 8 then raise exception 'הסיסמה קצרה מ-8 תווים. שום דבר לא השתנה.'; end if;
  insert into public.lanterns_staff_password(id, salt, hash) values (true, v_salt, public.lanterns_hash(v_salt || v))
  on conflict (id) do update set salt = excluded.salt, hash = excluded.hash;
  delete from public.lanterns_staff_tokens;
end $$;

-- כניסת צוות. 20 ניסיונות שגויים ב-10 דקות חוסמים כניסות חדשות באופן זמני.
create or replace function public.lanterns_login(p_password text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  if (select count(*) from public.lanterns_staff_failures where at > now() - interval '10 minutes') >= 20 then
    return jsonb_build_object('error', 'too_many_tries'); end if;
  if not exists (select 1 from public.lanterns_staff_password where hash = public.lanterns_hash(salt || btrim(coalesce(p_password, '')))) then
    insert into public.lanterns_staff_failures default values;
    return jsonb_build_object('error', 'wrong_password');
  end if;
  delete from public.lanterns_staff_failures where at < now() - interval '1 day';
  delete from public.lanterns_staff_tokens where expires_at < now();
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.lanterns_staff_tokens values (public.lanterns_hash(v_token), now() + interval '90 days');
  return jsonb_build_object('token', v_token);
end $$;

create or replace function public.lanterns_staff(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.lanterns_staff_tokens where hash = public.lanterns_hash(p_token) and expires_at > now()) then
    raise exception 'host_denied'; end if;
end $$;

-- פעולות המנחה הקיימות מקבלות מעתה את אישור הכניסה במקום מפתח נפרד לכל סדנה
create or replace function public.lanterns_host(p_code text, p_key text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform public.lanterns_staff(p_key);
  select id into v from public.lanterns_sessions where code = p_code;
  if v is null then raise exception 'session_not_found'; end if;
  return v;
end $$;

create or replace function public.lanterns_logout(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.lanterns_staff_tokens where hash = public.lanterns_hash(p_token) $$;

create or replace function public.lanterns_sessions_list(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lanterns_staff(p_token);
  return (select coalesce(jsonb_agg(jsonb_build_object('code', s.code, 'title', s.title, 'is_open', s.is_open, 'created_at', s.created_at,
      'pending', (select count(*) from public.lanterns_items i where i.session_id = s.id and not i.approved and not i.hidden)) order by s.created_at desc), '[]'::jsonb)
    from public.lanterns_sessions s where not s.archived);
end $$;

-- פתיחת סדנה מהמסך, עם קוד בן 6 ספרות
create or replace function public.lanterns_session_create(p_token text, p_title text, p_items text[], p_moderated boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_code text;
begin
  perform public.lanterns_staff(p_token);
  if coalesce(array_length(p_items, 1), 0) > 60 then raise exception 'too_many_seed'; end if;
  loop
    v_code := (100000 + floor(random() * 900000))::int::text;
    insert into public.lanterns_sessions(code, title, host_hash, moderated)
    values (v_code, btrim(p_title), '-', coalesce(p_moderated, true)) on conflict (code) do nothing returning id into v_id;
    exit when v_id is not null;
  end loop;
  insert into public.lanterns_items(session_id, body, approved)
  select v_id, btrim(t), true from unnest(p_items) with ordinality as u(t, n) where btrim(t) <> '' order by n;
  return v_code;
end $$;

-- סדנה בארכיון נעלמת מהרשימה והקוד שלה מפסיק לעבוד. הנתונים אינם נמחקים.
create or replace function public.lanterns_session_archive(p_token text, p_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lanterns_staff(p_token);
  update public.lanterns_sessions set archived = true, is_open = false where code = p_code;
  perform public.lanterns_ping(p_code);
end $$;

create or replace function public.lanterns_get(p_code text, p_voter uuid default null, p_key text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.lanterns_sessions; is_host boolean := false; r jsonb;
begin
  select * into s from public.lanterns_sessions where code = p_code and not archived;
  if s.id is null then raise exception 'session_not_found'; end if;
  if p_key is not null then perform public.lanterns_host(p_code, p_key); is_host := true; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id, 'text', i.body, 'who', i.who, 'role', i.role, 'approved', i.approved,
      'answered_at', i.answered_at, 'created_at', i.created_at,
      'votes', (select count(*) from public.lanterns_votes v where v.item_id = i.id),
      'voted', exists (select 1 from public.lanterns_votes v where v.item_id = i.id and v.voter_id = p_voter)
    ) order by i.id), '[]'::jsonb) into r
  from public.lanterns_items i
  where i.session_id = s.id and not i.hidden and (i.approved or is_host);
  return jsonb_build_object('title', s.title, 'is_open', s.is_open, 'moderated', s.moderated, 'items', r);
end $$;

drop function if exists public.lanterns_create_session(text, text[], boolean);

revoke all on function public.lanterns_hash(text) from public, anon, authenticated;
revoke all on function public.lanterns_staff(text) from public, anon, authenticated;
revoke all on function public.lanterns_host(text, text) from public, anon, authenticated;
grant execute on function public.lanterns_login(text) to anon, authenticated;
grant execute on function public.lanterns_logout(text) to anon, authenticated;
grant execute on function public.lanterns_sessions_list(text) to anon, authenticated;
grant execute on function public.lanterns_session_create(text, text, text[], boolean) to anon, authenticated;
grant execute on function public.lanterns_session_archive(text, text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
select 'מוכן. אפשר להיכנס עם סיסמת הצוות.' as "תוצאה";
