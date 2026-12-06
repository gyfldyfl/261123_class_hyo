-- =========================================================
-- 09. 옵션이 비어 있는 메뉴 3개 옵션 정하기  (한 번만 실행)
-- 사용법: 전체 복사 → Supabase > SQL Editor 에 붙여넣기 → [Run]
-- 성공하면: 맨 아래 표에서 세 메뉴의 옵션이 아래처럼 보임
--
-- 왜 필요한가요?
--   06번 파일은 "메뉴 이름"으로 옵션을 정하는데, 아래 세 메뉴는
--   이름이 바뀌었거나(오늘의 핸드드립 → 오늘의 드립커피) 나중에 추가돼서 옵션이 비어 있었어요.
-- 여러 번 실행해도 안전함
-- =========================================================

-- 오늘의 드립커피: HOT/ICE 고르기, 사이즈 고르기, 샷 추가 없음 (원래 핸드드립과 같게)
update menu_items set temperature = 'both', size_option = true, shot_option = false
 where name = '오늘의 드립커피';

-- 말차라떼: HOT/ICE 고르기, 사이즈 고르기, 샷 추가 없음
update menu_items set temperature = 'both', size_option = true, shot_option = false
 where name = '말차라떼';

-- 콜드브루: ICE만, 사이즈 고르기, 샷 추가 없음
update menu_items set temperature = 'ice', size_option = true, shot_option = false
 where name = '콜드브루';


-- 확인: 전체 메뉴 옵션 (티라미수만 none / false / false 면 정상)
select name, temperature as "온도", size_option as "사이즈", shot_option as "샷 추가"
from menu_items
order by sort_order;
