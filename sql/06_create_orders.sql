-- =========================================================
-- 06. 주문 기능 만들기  (05번 실행 후 한 번 실행)
-- 사용법: 전체 복사 → Supabase > SQL Editor 에 붙여넣기 → [Run]
-- 성공하면: 맨 아래 확인 결과에 메뉴별 옵션 표가 보임
-- 여러 번 실행해도 안전함 (이미 있으면 건너뜀, 주문 데이터도 지워지지 않음)
--
-- 이 파일이 하는 일
--   1. 메뉴 표에 옵션 칸 추가 (HOT/ICE, 사이즈, 샷 추가)
--   2. 주문 표(orders) + 주문 상세 표(order_items) 만들기
--   3. 주문 넣기 함수(place_order): 가격은 사이트가 아니라 여기서 메뉴 표를 보고 직접 계산
--   4. 주문 취소 함수(cancel_order): '접수' 상태일 때만 손님이 직접 취소 가능
--
-- ⚠️ 옵션 가격을 바꾸려면 아래 place_order 함수의 500 과
--    js/cart-store.js 의 OPTION_PRICES 를 똑같이 바꿔야 합니다.
-- ⚠️ 영업시간(월요일 휴무, 주문 10:00~20:30, 픽업 21:00까지)을 바꾸려면
--    아래 place_order 함수와 js/cart-store.js 의 BUSINESS_HOURS 를 똑같이 바꿔야 합니다.
-- =========================================================


-- ---------------------------------------------------------
-- 1. 메뉴 표에 옵션 칸 추가
-- ---------------------------------------------------------
-- temperature: 'both'(HOT/ICE 고르기) / 'hot'(HOT만) / 'ice'(ICE만) / 'none'(온도 없음, 디저트)
alter table menu_items add column if not exists temperature text not null default 'none'
  check (temperature in ('both', 'hot', 'ice', 'none'));
-- size_option: true 면 레귤러 / 라지(+500원) 고르기
alter table menu_items add column if not exists size_option boolean not null default false;
-- shot_option: true 면 샷 추가(1샷당 +500원, 최대 2샷) 고르기
alter table menu_items add column if not exists shot_option boolean not null default false;

-- 기본 메뉴 8개의 옵션 정하기
-- (아직 옵션을 한 번도 정하지 않은 메뉴만 바꿈 → 다시 실행해도 직접 바꾼 옵션은 그대로)
update menu_items set temperature = 'both', size_option = true, shot_option = true
 where name in ('아메리카노', '카페라떼', '바닐라라떼')
   and temperature = 'none' and not size_option and not shot_option;
update menu_items set temperature = 'both', size_option = true
 where name = '오늘의 핸드드립'
   and temperature = 'none' and not size_option and not shot_option;
update menu_items set temperature = 'ice', size_option = true
 where name in ('딸기라떼', '레몬에이드')
   and temperature = 'none' and not size_option and not shot_option;
update menu_items set temperature = 'both'
 where name = '라떼 & 쿠키 세트'
   and temperature = 'none' and not size_option and not shot_option;
-- 티라미수는 옵션 없음 (기본값 그대로)


-- ---------------------------------------------------------
-- 2. 주문 표 + 주문 상세 표
-- ---------------------------------------------------------
-- 주문 표: 주문 1건 = 한 줄
create table if not exists orders (
  id           bigint generated always as identity primary key,   -- 주문 번호 (자동)
  -- 주문한 회원. 회원이 탈퇴하면 주문 기록도 함께 지워짐
  user_id      uuid    not null references auth.users (id) on delete cascade,
  -- 주문 상태: 접수 → 제조 중 → 픽업 가능 → 완료 (손님이 취소하면 '취소')
  status       text    not null default '접수'
               check (status in ('접수', '제조 중', '픽업 가능', '완료', '취소')),
  pickup_at    timestamptz not null,                              -- 픽업 예정 시각
  request      text    check (char_length(request) <= 100),       -- 요청 사항 (100자까지, 없으면 비움)
  total_price  integer not null check (total_price >= 0),         -- 합계 금액 (매장에서 결제)
  created_at   timestamptz not null default now()                 -- 주문한 시각
);

-- 주문 상세 표: 주문 안의 메뉴 1개(옵션 포함) = 한 줄
create table if not exists order_items (
  id            bigint generated always as identity primary key,
  order_id      bigint  not null references orders (id) on delete cascade,
  -- 메뉴가 삭제돼도 주문 기록은 남도록 번호만 비움 (이름·가격은 아래에 따로 저장)
  menu_item_id  bigint  references menu_items (id) on delete set null,
  menu_name     text    not null,                                       -- 주문할 때의 메뉴 이름
  temperature   text    check (temperature in ('hot', 'ice')),          -- 온도 (없으면 비움)
  size          text    check (size in ('regular', 'large')),           -- 사이즈 (없으면 비움)
  extra_shots   integer not null default 0 check (extra_shots between 0 and 2),  -- 추가 샷 수
  quantity      integer not null check (quantity between 1 and 20),     -- 수량
  unit_price    integer not null check (unit_price >= 0)                -- 옵션까지 더한 1개 가격
);

-- 내 주문을 빨리 찾기 위한 색인
create index if not exists orders_user_id_idx on orders (user_id, created_at desc);
create index if not exists order_items_order_id_idx on order_items (order_id);

-- 보안 잠금
alter table orders enable row level security;
alter table order_items enable row level security;

-- 로그인한 회원은 "읽기"만 가능. 주문 넣기·취소는 아래 함수로만 할 수 있음
-- (사이트에서 가격이나 상태를 마음대로 바꾸지 못하게)
revoke all on orders, order_items from anon, authenticated;
grant select on orders, order_items to authenticated;

drop policy if exists "내 주문만 보기" on orders;
create policy "내 주문만 보기"
  on orders for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "내 주문 상세만 보기" on order_items;
create policy "내 주문 상세만 보기"
  on order_items for select
  to authenticated
  using (exists (
    select 1 from orders
     where orders.id = order_items.order_id
       and orders.user_id = (select auth.uid())
  ));


-- ---------------------------------------------------------
-- 3. 주문 넣기 함수
--    사이트는 "메뉴 번호, 옵션, 수량"만 보내고, 가격은 여기서 메뉴 표를 보고 계산
--    중간에 하나라도 잘못되면 주문 전체가 취소됨 (반쪽짜리 주문이 남지 않음)
-- ---------------------------------------------------------
create or replace function public.place_order(
  p_items          jsonb,          -- [{ "menu_item_id": 1, "temperature": "ice", "size": "large", "extra_shots": 1, "quantity": 2 }, ...]
  p_pickup_minutes integer,        -- 몇 분 뒤에 픽업할지 (15, 30, 60 중 하나)
  p_request        text default null
)
returns jsonb
language plpgsql
security definer                  -- 손님에게 없는 "주문 표 쓰기" 권한으로 실행
set search_path = ''
as $$
declare
  v_user_id  uuid := auth.uid();
  v_order_id bigint;
  v_total    integer := 0;
  v_item     jsonb;
  v_menu     public.menu_items%rowtype;
  v_temp     text;
  v_size     text;
  v_shots    integer;
  v_qty      integer;
  v_unit     integer;
  v_pickup   timestamptz;
  v_request  text := nullif(btrim(coalesce(p_request, '')), '');
  v_now_kst  timestamp := now() at time zone 'Asia/Seoul';   -- 한국 시각
begin
  -- 기본 검사
  if v_user_id is null then raise exception 'not_logged_in'; end if;

  -- 영업시간 검사 (js/cart-store.js 의 BUSINESS_HOURS 와 같은 값)
  --   월요일 휴무 / 주문은 10:00부터 라스트오더 20:30 전까지 / 픽업은 21:00(마감)까지
  if extract(isodow from v_now_kst) = 1 then raise exception 'closed_today'; end if;
  if v_now_kst::time < time '10:00' or v_now_kst::time >= time '20:30' then
    raise exception 'closed_now';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'empty_cart';
  end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'too_many_items'; end if;
  if p_pickup_minutes is null or p_pickup_minutes not in (15, 30, 60) then
    raise exception 'invalid_pickup';
  end if;
  if char_length(v_request) > 100 then raise exception 'request_too_long'; end if;

  v_pickup := now() + make_interval(mins => p_pickup_minutes);
  -- 마감(21:00) 뒤로 픽업 시간을 잡을 수 없음 (예: 20:20에 1시간 뒤 픽업 X)
  if (v_pickup at time zone 'Asia/Seoul')::time > time '21:00' then
    raise exception 'pickup_after_close';
  end if;

  -- 주문 한 줄 먼저 만들고 (합계는 아래에서 계산 후 채움)
  insert into public.orders (user_id, pickup_at, request, total_price)
  values (v_user_id, v_pickup, v_request, 0)
  returning id into v_order_id;

  -- 담은 메뉴 하나씩 확인하면서 주문 상세에 넣기
  for v_item in select * from jsonb_array_elements(p_items) loop
    -- 판매 중인 메뉴인지 확인
    select * into v_menu
      from public.menu_items
     where id = (v_item ->> 'menu_item_id')::bigint
       and is_available;
    if not found then raise exception 'menu_unavailable'; end if;

    v_temp  := nullif(v_item ->> 'temperature', '');
    v_size  := nullif(v_item ->> 'size', '');
    v_shots := coalesce((v_item ->> 'extra_shots')::integer, 0);
    v_qty   := (v_item ->> 'quantity')::integer;

    if v_qty is null or v_qty not between 1 and 20 then raise exception 'invalid_quantity'; end if;

    -- 온도: 메뉴에 맞는 값인지
    if v_menu.temperature = 'none' then
      if v_temp is not null then raise exception 'invalid_option'; end if;
    elsif v_menu.temperature = 'both' then
      if v_temp is null or v_temp not in ('hot', 'ice') then raise exception 'invalid_option'; end if;
    elsif v_temp is distinct from v_menu.temperature then
      raise exception 'invalid_option';
    end if;

    -- 사이즈
    if v_menu.size_option then
      if v_size is null or v_size not in ('regular', 'large') then raise exception 'invalid_option'; end if;
    elsif v_size is not null then
      raise exception 'invalid_option';
    end if;

    -- 샷 추가
    if v_menu.shot_option then
      if v_shots not between 0 and 2 then raise exception 'invalid_option'; end if;
    elsif v_shots <> 0 then
      raise exception 'invalid_option';
    end if;

    -- 1개 가격 = 메뉴 가격 + 라지 500원 + 샷 1개당 500원
    v_unit := v_menu.price
            + case when v_size = 'large' then 500 else 0 end
            + v_shots * 500;

    insert into public.order_items
      (order_id, menu_item_id, menu_name, temperature, size, extra_shots, quantity, unit_price)
    values
      (v_order_id, v_menu.id, v_menu.name, v_temp, v_size, v_shots, v_qty, v_unit);

    v_total := v_total + v_unit * v_qty;
  end loop;

  update public.orders set total_price = v_total where id = v_order_id;

  -- 사이트에 돌려줄 정보: 주문 번호, 픽업 시각, 합계
  return jsonb_build_object('id', v_order_id, 'pickup_at', v_pickup, 'total_price', v_total);
end;
$$;


-- ---------------------------------------------------------
-- 4. 주문 취소 함수 (내 주문이면서 '접수' 상태일 때만)
-- ---------------------------------------------------------
create or replace function public.cancel_order(p_order_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;

  update public.orders
     set status = '취소'
   where id = p_order_id
     and user_id = auth.uid()
     and status = '접수';

  if not found then raise exception 'cannot_cancel'; end if;
end;
$$;

-- 함수는 로그인한 회원만 쓸 수 있게
revoke execute on function public.place_order(jsonb, integer, text) from public, anon;
grant  execute on function public.place_order(jsonb, integer, text) to authenticated;
revoke execute on function public.cancel_order(bigint) from public, anon;
grant  execute on function public.cancel_order(bigint) to authenticated;


-- ---------------------------------------------------------
-- 확인: 메뉴별 옵션 (티라미수만 none / false / false 면 정상)
-- ---------------------------------------------------------
select name, temperature as "온도", size_option as "사이즈", shot_option as "샷 추가"
from menu_items
order by sort_order;
