-- =========================================================
-- 00. 상태 점검  (문제가 생겼을 때 언제든 실행 / 아무것도 바꾸지 않음)
-- 사용법: 전체 복사 → SQL Editor 에 붙여넣기 → [Run]
-- 결과 표 6줄을 보고 아래 "정상일 때" 와 비교하세요.
--
-- 정상일 때:
--   1. 표 존재     → 있음
--   2. 열 목록     → id, category, name, description, price, image_url,
--                     sort_order, is_available, created_at, detail,
--                     temperature, size_option, shot_option  (13개)
--   3. 보안(RLS)   → 켜짐
--   4. 읽기 규칙   → 누구나 판매 중인 메뉴 읽기
--   5. 메뉴 개수   → 8
--   6. 중복 메뉴   → 없음
-- =========================================================

select '1. 표 존재' as 항목,
       case when to_regclass('public.menu_items') is null then '없음' else '있음' end as 결과

union all
select '2. 열 목록',
       coalesce(
         (select string_agg(column_name, ', ' order by ordinal_position)
            from information_schema.columns
           where table_schema = 'public' and table_name = 'menu_items'),
         '-')

union all
select '3. 보안(RLS)',
       coalesce(
         (select case when relrowsecurity then '켜짐' else '꺼짐' end
            from pg_class where oid = to_regclass('public.menu_items')),
         '-')

union all
select '4. 읽기 규칙',
       coalesce(
         (select string_agg(policyname, ', ')
            from pg_policies
           where schemaname = 'public' and tablename = 'menu_items'),
         '없음')

union all
select '5. 메뉴 개수',
       case when to_regclass('public.menu_items') is null then '-'
            else (xpath('/row/c/text()',
                  query_to_xml('select count(*) as c from public.menu_items', true, true, '')))[1]::text
       end

union all
select '6. 중복 메뉴',
       case when to_regclass('public.menu_items') is null then '-'
            else coalesce((xpath('/row/c/text()',
                  query_to_xml('select string_agg(name, '', '') as c from (select name from public.menu_items group by name having count(*) > 1) t', true, true, '')))[1]::text,
                  '없음')
       end

order by 항목;
