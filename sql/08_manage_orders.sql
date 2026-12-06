-- =========================================================
-- 08. 주문 관리 모음  (주문이 들어올 때마다 사용)
--
-- 사용법: 이 파일 전체를 실행하지 마세요!
--   1) 원하는 블록 하나만 복사
--   2) 주문 번호(숫자)와 '따옴표 안의 값'만 바꾸기
--   3) SQL Editor 에 붙여넣고 [Run]
--
-- 주문 상태 순서: '접수' → '제조 중' → '픽업 가능' → '완료'
-- 손님은 마이페이지 [주문 내역]에서 바뀐 상태를 볼 수 있습니다.
-- 손님은 '접수' 상태일 때만 직접 취소할 수 있습니다.
-- =========================================================


-- ---------------------------------------------------------
-- [A] 처리할 주문 보기 (완료·취소를 뺀 주문, 픽업 시간이 빠른 순)
-- ---------------------------------------------------------
select o.id                                              as 주문번호,
       o.status                                          as 상태,
       to_char(o.pickup_at at time zone 'Asia/Seoul', 'MM-DD HH24:MI') as 픽업시간,
       coalesce(u.raw_user_meta_data ->> 'name',
                u.raw_user_meta_data ->> 'full_name', '') as 이름,
       coalesce(u.raw_user_meta_data ->> 'phone', '')    as 전화번호,
       string_agg(
         i.menu_name
         || coalesce(' ' || upper(i.temperature), '')
         || case when i.size = 'large' then ' 라지' else '' end
         || case when i.extra_shots > 0 then ' 샷+' || i.extra_shots else '' end
         || ' x' || i.quantity,
         ', ' order by i.id)                             as 메뉴,
       o.total_price                                     as 합계,
       coalesce(o.request, '')                           as 요청사항
from orders o
join auth.users u on u.id = o.user_id
join order_items i on i.order_id = o.id
where o.status not in ('완료', '취소')
group by o.id, u.id
order by o.pickup_at;


-- ---------------------------------------------------------
-- [B] 주문 상태 바꾸기 (주문 번호와 상태만 바꾸기)
--     상태는 '접수', '제조 중', '픽업 가능', '완료', '취소' 중 하나
-- ---------------------------------------------------------
update orders set status = '제조 중'   where id = 1;
update orders set status = '픽업 가능' where id = 1;
update orders set status = '완료'      where id = 1;


-- ---------------------------------------------------------
-- [C] 오늘 들어온 주문 전체 + 오늘 매출 (취소 제외)
-- ---------------------------------------------------------
select id as 주문번호, status as 상태, total_price as 합계,
       to_char(created_at at time zone 'Asia/Seoul', 'HH24:MI') as 주문시각
from orders
where (created_at at time zone 'Asia/Seoul')::date = (now() at time zone 'Asia/Seoul')::date
order by id;

select count(*) as "오늘 주문 수", coalesce(sum(total_price), 0) as "오늘 매출"
from orders
where status <> '취소'
  and (created_at at time zone 'Asia/Seoul')::date = (now() at time zone 'Asia/Seoul')::date;


-- ---------------------------------------------------------
-- [D] 주문 하나 자세히 보기 (주문 번호만 바꾸기)
-- ---------------------------------------------------------
select menu_name as 메뉴, temperature as 온도, size as 사이즈,
       extra_shots as 추가샷, quantity as 수량, unit_price as "1개 가격",
       unit_price * quantity as 금액
from order_items
where order_id = 1
order by id;


-- ---------------------------------------------------------
-- [E] 메뉴 옵션 바꾸기 (06번에서 정한 옵션을 바꿀 때)
--     temperature: 'both'(HOT/ICE) / 'hot'(HOT만) / 'ice'(ICE만) / 'none'(없음)
--     size_option: true 면 레귤러/라지(+500원), shot_option: true 면 샷 추가(+500원)
-- ---------------------------------------------------------
update menu_items
set temperature = 'ice', size_option = true, shot_option = false
where name = '레몬에이드';
