-- פנסי השאלות: תשתית real time ל-Supabase
-- כל האובייקטים מתחילים ב-lanterns_ ואינם נוגעים בטבלאות או בהגדרות של מוצרים אחרים בפרויקט.
-- מריצים את הקובץ כולו פעם אחת ב-SQL Editor. הרצה כפולה תיכשל בלי לשנות דבר.

begin;

create table public.lanterns_sessions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null check (char_length(title) between 1 and 120),
  host_hash text not null,
  moderated boolean not null default true,
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.lanterns_items (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.lanterns_sessions(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 200),
  who text not null default '' check (char_length(who) <= 40),
  role text not null default '' check (char_length(role) <= 40),
  author_id uuid,
  approved boolean not null default false,
  hidden boolean not null default false,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index lanterns_items_session_idx on public.lanterns_items(session_id);

create table public.lanterns_votes (
  item_id bigint not null references public.lanterns_items(id) on delete cascade,
  voter_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (item_id, voter_id)
);

-- אין גישה ישירה לטבלאות מהדפדפן. כל פעולה עוברת דרך הפונקציות שבהמשך.
alter table public.lanterns_sessions enable row level security;
alter table public.lanterns_items enable row level security;
alter table public.lanterns_votes enable row level security;
revoke all on public.lanterns_sessions, public.lanterns_items, public.lanterns_votes from anon, authenticated;

-- איתות "משהו השתנה" לכל המסכים. האיתות אינו מכיל תוכן.
create function public.lanterns_ping(p_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(payload => '{}'::jsonb, event => 'changed', topic => 'lanterns:' || p_code, private => false);
end $$;

-- איתור סדנה לפי קוד ומפתח מנחה
create function public.lanterns_host(p_code text, p_key text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select id into v from public.lanterns_sessions
   where code = p_code and host_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  if v is null then raise exception 'host_denied'; end if;
  return v;
end $$;

-- תמונת מצב מלאה. פריטים שממתינים לאישור מוחזרים רק למנחה.
create function public.lanterns_get(p_code text, p_voter uuid default null, p_key text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.lanterns_sessions; is_host boolean := false; r jsonb;
begin
  select * into s from public.lanterns_sessions where code = p_code;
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

-- הצבעה או ביטולה. לכל מכשיר קול אחד לכל פריט.
create function public.lanterns_vote(p_code text, p_item bigint, p_voter uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_voter is null then raise exception 'voter_required'; end if;
  perform 1 from public.lanterns_items i join public.lanterns_sessions s on s.id = i.session_id
   where i.id = p_item and s.code = p_code and s.is_open and i.approved and not i.hidden and i.answered_at is null;
  if not found then raise exception 'vote_closed'; end if;
  if p_on then
    insert into public.lanterns_votes(item_id, voter_id) values (p_item, p_voter) on conflict do nothing;
  else
    delete from public.lanterns_votes where item_id = p_item and voter_id = p_voter;
  end if;
  perform public.lanterns_ping(p_code);
end $$;

-- הוספת שאלה או היגד. עד 10 פריטים למכשיר בכל סדנה.
create function public.lanterns_add(p_code text, p_voter uuid, p_text text, p_who text default '', p_role text default '') returns bigint
language plpgsql security definer set search_path = '' as $$
declare s public.lanterns_sessions; v_id bigint;
begin
  if p_voter is null then raise exception 'voter_required'; end if;
  select * into s from public.lanterns_sessions where code = p_code and is_open;
  if s.id is null then raise exception 'session_closed'; end if;
  if (select count(*) from public.lanterns_items where session_id = s.id and author_id = p_voter) >= 10 then
    raise exception 'too_many_items'; end if;
  insert into public.lanterns_items(session_id, body, who, role, author_id, approved)
  values (s.id, btrim(p_text), btrim(coalesce(p_who, '')), btrim(coalesce(p_role, '')), p_voter, not s.moderated)
  returning id into v_id;
  insert into public.lanterns_votes(item_id, voter_id) values (v_id, p_voter);
  perform public.lanterns_ping(p_code);
  return v_id;
end $$;

-- פעולות מנחה על פריט: approve, hide, answer, reopen
create function public.lanterns_host_item(p_code text, p_key text, p_item bigint, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := public.lanterns_host(p_code, p_key);
begin
  if p_action not in ('approve', 'hide', 'answer', 'reopen') then raise exception 'bad_action'; end if;
  update public.lanterns_items set
    approved = case when p_action = 'approve' then true else approved end,
    hidden = case when p_action = 'hide' then true else hidden end,
    answered_at = case p_action when 'answer' then now() when 'reopen' then null else answered_at end
  where id = p_item and session_id = v;
  if not found then raise exception 'item_not_found'; end if;
  perform public.lanterns_ping(p_code);
end $$;

-- פעולות מנחה על הסדנה: open, close, reset_votes
create function public.lanterns_host_session(p_code text, p_key text, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := public.lanterns_host(p_code, p_key);
begin
  if p_action in ('open', 'close') then
    update public.lanterns_sessions set is_open = (p_action = 'open') where id = v;
  elsif p_action = 'reset_votes' then
    delete from public.lanterns_votes where item_id in (select id from public.lanterns_items where session_id = v);
  else raise exception 'bad_action'; end if;
  perform public.lanterns_ping(p_code);
end $$;

-- פתיחת סדנה. ניתנת להרצה רק מתוך Supabase, לא מהדפדפן.
create function public.lanterns_create_session(p_title text, p_items text[] default '{}', p_moderated boolean default true)
returns table (session_code text, host_key text)
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_code text; v_key text;
begin
  v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  v_key := replace(gen_random_uuid()::text, '-', '');
  insert into public.lanterns_sessions(code, title, host_hash, moderated)
  values (v_code, p_title, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'), p_moderated) returning id into v_id;
  insert into public.lanterns_items(session_id, body, approved)
  select v_id, t, true from unnest(p_items) with ordinality as u(t, n) order by n;
  return query select v_code, v_key;
end $$;

-- הרשאות: הדפדפן רשאי להפעיל רק את הפונקציות הציבוריות
revoke all on function public.lanterns_ping(text) from public, anon, authenticated;
revoke all on function public.lanterns_host(text, text) from public, anon, authenticated;
revoke all on function public.lanterns_create_session(text, text[], boolean) from public, anon, authenticated;
grant execute on function public.lanterns_get(text, uuid, text) to anon, authenticated;
grant execute on function public.lanterns_vote(text, bigint, uuid, boolean) to anon, authenticated;
grant execute on function public.lanterns_add(text, uuid, text, text, text) to anon, authenticated;
grant execute on function public.lanterns_host_item(text, text, bigint, text) to anon, authenticated;
grant execute on function public.lanterns_host_session(text, text, text) to anon, authenticated;

commit;
