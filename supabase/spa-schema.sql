-- =====================================================================
-- Máy chủ dữ liệu cho đặt lịch spa (Supabase / PostgreSQL)
-- Chạy 1 lần trong Supabase → SQL Editor → New query → dán toàn bộ → Run.
-- Chạy lại nhiều lần vẫn an toàn (dùng IF NOT EXISTS / OR REPLACE).
--
-- Nguyên tắc:
--  * Khách (anon) KHÔNG đọc được bảng nào. Khách chỉ được:
--      - spa_busy(ngày): xem giờ bận (không có tên, SĐT),
--      - spa_create_booking(...): gửi yêu cầu đặt lịch.
--  * Chống trùng nằm ngay trong cơ sở dữ liệu (EXCLUDE constraint):
--    hai lịch dùng cùng nhân viên hoặc cùng giường chồng giờ nhau sẽ bị từ chối,
--    kể cả khi hai người bấm đặt cùng một giây.
--  * Chỉ tài khoản có trong spa_admins mới xem / sửa lịch.
-- =====================================================================

create extension if not exists btree_gist;

create table if not exists public.spa_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text
);

create table if not exists public.spa_bookings (
  id text primary key default 'SPA-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)),
  created_at timestamptz not null default now(),
  shop_name text not null default '',
  customer_name text not null check (char_length(customer_name) between 1 and 80),
  phone text not null check (phone ~ '^[0-9 .+]{9,15}$'),
  note text not null default '' check (char_length(note) <= 300),
  lines jsonb not null default '[]'::jsonb,
  total integer not null default 0 check (total >= 0),
  details jsonb not null default '{}'::jsonb,
  status text not null default 'Mới' check (status in ('Mới', 'Đã xác nhận', 'Hoàn tất', 'Đã hủy')),
  booking_date date not null
);
create index if not exists spa_bookings_date_idx on public.spa_bookings (booking_date);

create table if not exists public.spa_segments (
  id bigint generated always as identity primary key,
  booking_id text not null references public.spa_bookings (id) on delete cascade,
  booking_date date not null,
  item_id text not null check (char_length(item_id) <= 60),
  name text not null check (char_length(name) <= 120),
  staff_id text not null check (char_length(staff_id) <= 60),
  resource_id text not null check (char_length(resource_id) <= 60),
  start_min int not null,
  end_min int not null,
  -- hết giờ giữ giường = end_min + thời gian dọn (hoặc = end_min nếu chặng sau của cùng khách dùng lại giường này)
  block_end_min int not null,
  active boolean not null default true,
  check (start_min >= 0 and end_min > start_min and block_end_min >= end_min and block_end_min <= 1440),
  constraint spa_no_staff_overlap exclude using gist (
    booking_date with =, staff_id with =, int4range(start_min, end_min) with &&
  ) where (active),
  constraint spa_no_resource_overlap exclude using gist (
    booking_date with =, resource_id with =, int4range(start_min, block_end_min) with &&
  ) where (active)
);
create index if not exists spa_segments_booking_idx on public.spa_segments (booking_id);

-- ---------- Phân quyền ----------
alter table public.spa_admins enable row level security;
alter table public.spa_bookings enable row level security;
alter table public.spa_segments enable row level security;

create or replace function public.is_spa_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.spa_admins where user_id = auth.uid());
$$;

drop policy if exists spa_admins_self on public.spa_admins;
create policy spa_admins_self on public.spa_admins for select to authenticated using (user_id = auth.uid());

drop policy if exists spa_bookings_admin on public.spa_bookings;
create policy spa_bookings_admin on public.spa_bookings for all to authenticated
  using (public.is_spa_admin()) with check (public.is_spa_admin());

drop policy if exists spa_segments_admin on public.spa_segments;
create policy spa_segments_admin on public.spa_segments for all to authenticated
  using (public.is_spa_admin()) with check (public.is_spa_admin());

-- Hủy lịch → nhả giường & nhân viên; mở lại → giữ lại (lỗi nếu giờ đó đã có người khác).
create or replace function public.spa_sync_active() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    update public.spa_segments set active = (new.status <> 'Đã hủy') where booking_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists spa_sync_active on public.spa_bookings;
create trigger spa_sync_active after update of status on public.spa_bookings
  for each row execute function public.spa_sync_active();

-- ---------- Hàm cho khách ----------
-- Giờ bận trong ngày, KHÔNG kèm tên / SĐT. booking_id được băm để chỉ dùng gom nhóm.
create or replace function public.spa_busy(p_date date)
returns table (booking_key text, staff_id text, resource_id text, start_min int, end_min int, block_end_min int)
language sql stable security definer set search_path = '' as $$
  select md5(s.booking_id), s.staff_id, s.resource_id, s.start_min, s.end_min, s.block_end_min
  from public.spa_segments s
  where s.booking_date = p_date and s.active;
$$;

create or replace function public.spa_create_booking(p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_id text;
  v_date date := (p ->> 'date')::date;
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_phone text := trim(coalesce(p ->> 'phone', ''));
  s jsonb;
begin
  if v_date is null or v_date < v_today or v_date > v_today + 60 then
    raise exception 'invalid_date';
  end if;
  if jsonb_typeof(p -> 'segments') <> 'array' or jsonb_array_length(p -> 'segments') not between 1 and 6 then
    raise exception 'invalid_segments';
  end if;
  -- chống spam: tối đa 3 lịch đang hiệu lực / SĐT / ngày
  if (select count(*) from public.spa_bookings b
      where b.phone = v_phone and b.booking_date = v_date and b.status <> 'Đã hủy') >= 3 then
    raise exception 'too_many';
  end if;

  insert into public.spa_bookings (shop_name, customer_name, phone, note, lines, total, details, booking_date)
  values (
    left(coalesce(p ->> 'shopName', ''), 120),
    trim(coalesce(p ->> 'customerName', '')),
    v_phone,
    left(coalesce(p ->> 'note', ''), 300),
    coalesce(p -> 'lines', '[]'::jsonb),
    greatest(coalesce((p ->> 'total')::int, 0), 0),
    coalesce(p -> 'details', '{}'::jsonb),
    v_date
  ) returning id into v_id;

  for s in select * from jsonb_array_elements(p -> 'segments') loop
    insert into public.spa_segments (booking_id, booking_date, item_id, name, staff_id, resource_id, start_min, end_min, block_end_min)
    values (v_id, v_date, s ->> 'itemId', s ->> 'name', s ->> 'staffId', s ->> 'resourceId',
            (s ->> 'start')::int, (s ->> 'end')::int, (s ->> 'blockEnd')::int);
  end loop;
  return v_id;
exception
  when exclusion_violation then raise exception 'slot_taken';
end $$;

-- ---------- Hàm cho spa (admin) ----------
-- Đổi giờ: chạy với quyền người gọi nên RLS chỉ cho admin.
create or replace function public.spa_reschedule(p_id text, p_date date, p_segments jsonb, p_details jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare s jsonb;
begin
  if not public.is_spa_admin() then raise exception 'forbidden'; end if;
  delete from public.spa_segments where booking_id = p_id;
  for s in select * from jsonb_array_elements(p_segments) loop
    insert into public.spa_segments (booking_id, booking_date, item_id, name, staff_id, resource_id, start_min, end_min, block_end_min)
    values (p_id, p_date, s ->> 'itemId', s ->> 'name', s ->> 'staffId', s ->> 'resourceId',
            (s ->> 'start')::int, (s ->> 'end')::int, (s ->> 'blockEnd')::int);
  end loop;
  update public.spa_bookings set booking_date = p_date, details = details || coalesce(p_details, '{}'::jsonb) where id = p_id;
exception
  when exclusion_violation then raise exception 'slot_taken';
end $$;

revoke all on function public.spa_busy(date) from public;
revoke all on function public.spa_create_booking(jsonb) from public;
revoke all on function public.spa_reschedule(text, date, jsonb, jsonb) from public;
revoke all on function public.is_spa_admin() from public;
grant execute on function public.spa_busy(date) to anon, authenticated;
grant execute on function public.spa_create_booking(jsonb) to anon, authenticated;
grant execute on function public.spa_reschedule(text, date, jsonb, jsonb) to authenticated;
grant execute on function public.is_spa_admin() to authenticated;
