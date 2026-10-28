-- 읽기방 설정 수정 v2
-- 방 소유자는 방 이름과 연결된 책을 함께 변경할 수 있습니다.

create or replace function public.update_reading_room_details(
  p_room_id text,
  p_name text,
  p_book_id bigint
)
returns setof public.reading_rooms
language plpgsql
security definer
set search_path=public
as $$
declare
  clean_name text := trim(coalesce(p_name,''));
  current_room public.reading_rooms%rowtype;
  updated_room public.reading_rooms%rowtype;
begin
  if auth.uid() is null or (auth.jwt() ->> 'is_anonymous') = 'true' then
    raise exception 'REGISTERED_USER_REQUIRED' using errcode='P0001';
  end if;
  if p_room_id is null or char_length(p_room_id)>128 then
    raise exception 'INVALID_ROOM_ID' using errcode='P0001';
  end if;
  if char_length(clean_name) < 1 or char_length(clean_name) > 100 then
    raise exception 'INVALID_ROOM_NAME' using errcode='P0001';
  end if;
  if p_book_id is null or not exists(select 1 from public.books where id=p_book_id) then
    raise exception 'INVALID_BOOK_ID' using errcode='P0001';
  end if;

  select * into current_room
  from public.reading_rooms room
  where room.id::text=p_room_id and room.owner_id=auth.uid()
  for update;

  if current_room.id is null then
    raise exception 'ROOM_OWNER_REQUIRED' using errcode='P0001';
  end if;

  update public.reading_rooms room
  set
    name=clean_name,
    book_id=p_book_id,
    total_pages=case when current_room.book_id is distinct from p_book_id then null else room.total_pages end,
    reading_start_page=case when current_room.book_id is distinct from p_book_id then 1 else room.reading_start_page end,
    reading_end_page=case when current_room.book_id is distinct from p_book_id then 1 else room.reading_end_page end,
    current_page=case when current_room.book_id is distinct from p_book_id then 1 else room.current_page end,
    page_updated_at=case when current_room.book_id is distinct from p_book_id then now() else room.page_updated_at end,
    page_updated_by=case when current_room.book_id is distinct from p_book_id then auth.uid() else room.page_updated_by end
  where room.id=current_room.id
  returning room.* into updated_room;

  return next updated_room;
end;
$$;

revoke all on function public.update_reading_room_details(text,text,bigint) from public;
grant execute on function public.update_reading_room_details(text,text,bigint) to authenticated;
