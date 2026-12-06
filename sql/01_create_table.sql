-- =========================================================
-- 01. 메뉴 표 만들기  (처음에 실행)
-- 사용법: 전체 복사 → Supabase > SQL Editor 에 붙여넣기 → [Run]
-- 성공하면: "Success. No rows returned"
-- 여러 번 실행해도 안전함 (이미 있으면 건너뜀, 데이터도 지워지지 않음)
-- =========================================================

-- 메뉴 표: 사이트의 메뉴 카드 하나 = 표의 한 줄
-- if not exists: 표가 이미 있으면 새로 만들지 않고 넘어감
create table if not exists menu_items (
  id            bigint generated always as identity primary key,  -- 번호 (자동으로 매겨짐)
  category      text    not null check (category in ('Coffee', 'Non-Coffee', 'Dessert')),  -- 카드 위 작은 하늘색 글씨
  name          text    not null,                -- 메뉴 이름
  description   text,                            -- 한 줄 설명 (카드에 보임)
  detail        text,                            -- 긴 설명 (사진에 마우스를 올리면 사진 위에 보임)
  price        integer not null,                -- 가격 (숫자만, 예: 5000)
  image_url     text,                            -- 사진 경로. 비워두면(null) 사진 없는 목록(아메리카노처럼)으로 표시
  sort_order    integer not null default 0,      -- 보여줄 순서 (작은 숫자가 앞)
  is_available  boolean not null default true,   -- 판매 중이면 true, 숨기려면 false
  created_at    timestamptz not null default now()  -- 등록 시각 (자동)
);

-- 예전에 만든 표에 긴 설명 열이 없으면 추가
alter table menu_items add column if not exists detail text;

-- 주문 옵션 칸 (06_create_orders.sql 에도 같은 내용이 있음)
-- temperature: 'both'(HOT/ICE 고르기) / 'hot'(HOT만) / 'ice'(ICE만) / 'none'(온도 없음, 디저트)
alter table menu_items add column if not exists temperature text not null default 'none'
  check (temperature in ('both', 'hot', 'ice', 'none'));
alter table menu_items add column if not exists size_option boolean not null default false;  -- 레귤러/라지(+500원)
alter table menu_items add column if not exists shot_option boolean not null default false;  -- 샷 추가(+500원)

-- 보안 잠금: 기본적으로 아무도 읽고 쓸 수 없게
alter table menu_items enable row level security;

-- 사이트(방문자)가 표를 "읽을 수 있는 권한"만 부여 (쓰기 권한은 주지 않음)
-- 이게 없으면 사이트에 "메뉴를 불러오지 못했어요"가 뜸
grant select on menu_items to anon, authenticated;

-- 예외: 사이트 방문자는 "판매 중인 메뉴"를 읽기만 가능
-- (추가/수정/삭제는 Supabase SQL Editor·대시보드에서만 가능)
-- 같은 이름의 규칙이 이미 있으면 지우고 다시 만듦
drop policy if exists "누구나 판매 중인 메뉴 읽기" on menu_items;
create policy "누구나 판매 중인 메뉴 읽기"
  on menu_items for select
  to anon, authenticated
  using (is_available = true);
