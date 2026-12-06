-- =========================================================
-- 05. 찜 목록 표 만들기  (처음에 한 번 실행)
-- 사용법: 전체 복사 → Supabase > SQL Editor 에 붙여넣기 → [Run]
-- 성공하면: 맨 아래 확인 결과에 "찜 표 준비 완료" 가 보임
-- 여러 번 실행해도 안전함 (이미 있으면 건너뜀, 데이터도 지워지지 않음)
-- =========================================================

-- 찜 표: "누가(user_id) 어떤 메뉴(menu_item_id)를 찜했는지" 한 줄씩 저장
create table if not exists favorites (
  -- 찜한 회원. 값을 안 보내면 지금 로그인한 사람으로 자동 저장
  -- on delete cascade: 회원이 탈퇴하면 그 사람의 찜도 함께 지워짐
  user_id       uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  -- 찜한 메뉴. 메뉴가 완전히 삭제되면 찜도 함께 지워짐
  menu_item_id  bigint not null references menu_items (id) on delete cascade,
  created_at    timestamptz not null default now(),   -- 찜한 시각 (최근에 찜한 것부터 보여줄 때 사용)
  primary key (user_id, menu_item_id)                 -- 같은 메뉴를 두 번 찜할 수 없음
);

-- 보안 잠금: 기본적으로 아무도 읽고 쓸 수 없게
alter table favorites enable row level security;

-- 로그인한 회원에게만 읽기·추가·삭제 권한 (로그인 안 한 방문자는 아무것도 못 함)
revoke all on favorites from anon, authenticated;
grant select, insert, delete on favorites to authenticated;

-- 예외 규칙: 내 찜만 보고, 내 이름으로만 추가하고, 내 찜만 지울 수 있음
drop policy if exists "내 찜만 보기" on favorites;
create policy "내 찜만 보기"
  on favorites for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "내 찜만 추가" on favorites;
create policy "내 찜만 추가"
  on favorites for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "내 찜만 삭제" on favorites;
create policy "내 찜만 삭제"
  on favorites for delete
  to authenticated
  using ((select auth.uid()) = user_id);


-- 확인
select '찜 표 준비 완료' as 결과,
       (select count(*) from pg_policies where tablename = 'favorites') as "규칙 개수 (3이면 정상)";
