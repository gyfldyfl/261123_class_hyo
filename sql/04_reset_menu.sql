-- =========================================================
-- 04. 메뉴 처음 상태로 되돌리기  (꼬였을 때만 사용)
-- 현재 메뉴를 모두 지우고, 02번의 기본 메뉴 8개를 다시 넣습니다.
-- 주의: 직접 추가하거나 고친 메뉴도 모두 사라집니다!
--       회원들의 찜 목록도 함께 사라집니다. (주문 내역은 메뉴 이름·가격이 따로 저장돼 있어서 남아요)
-- 사용법: 전체 복사 → SQL Editor 에 붙여넣기 → [Run]
-- =========================================================

-- 전부 지우고 번호도 1부터 다시 시작
-- (찜·주문 표가 메뉴를 가리키고 있어서 truncate 대신 delete 사용)
delete from menu_items;
alter table menu_items alter column id restart with 1;

-- 기본 메뉴 8개 다시 넣기
-- 마지막 세 칸: 온도(both/hot/ice/none), 사이즈 고르기, 샷 추가 고르기
insert into menu_items (category, name, description, detail, price, image_url, sort_order, temperature, size_option, shot_option) values
  ('Coffee',     '카페라떼',         '부드러운 우유와 에스프레소',   '매일 아침 로스팅한 하우스 블렌드 에스프레소에 고소한 우유를 더했습니다. 라떼아트는 바리스타가 한 잔씩 직접 그려요.', 5000, 'images/cafe-latte.jpg',       1, 'both', true , true),
  ('Coffee',     '오늘의 핸드드립',  '바리스타가 고른 싱글오리진',   '그날 가장 맛이 좋은 싱글오리진 원두를 골라 한 잔씩 천천히 내립니다. 원두 이야기는 바리스타에게 물어봐 주세요.', 6000, 'images/hand-drip-coffee.jpg', 2, 'both', true , false),
  ('Non-Coffee', '딸기라떼',         '생딸기를 갈아 넣은 시즌 메뉴', '제철 생딸기를 매장에서 직접 갈아 우유와 섞었습니다. 딸기가 나오는 겨울부터 봄까지만 만날 수 있어요.', 6000, 'images/strawberry-latte.jpg', 3, 'ice' , true , false),
  ('Non-Coffee', '레몬에이드',       '직접 담근 레몬청과 탄산',      '레몬을 얇게 썰어 직접 담근 수제 레몬청에 탄산수를 더해 상큼하게 만들었습니다.', 5500, 'images/lemonade.jpg',         4, 'ice' , true , false),
  ('Dessert',    '티라미수',         '마스카포네 크림과 초콜릿',     '에스프레소에 적신 시트 위에 마스카포네 크림을 듬뿍 올리고 다크 초콜릿으로 마무리했습니다.', 6500, 'images/tiramisu.jpg',         5, 'none', false, false),
  ('Dessert',    '라떼 & 쿠키 세트', '카페라떼와 수제 초코칩 쿠키',  '카페라떼 한 잔과 매일 굽는 수제 초코칩 쿠키를 함께 즐기는 세트입니다. 단품보다 500원 저렴해요.', 7000, 'images/latte-cookie-set.jpg', 6, 'both', false, false),
  ('Coffee',     '아메리카노',       '고소하고 깔끔한 기본의 맛',    '하우스 블렌드 에스프레소에 물을 더한 가장 기본적인 커피입니다. 고소하고 깔끔한 맛이 특징이에요.', 4500, null,                          7, 'both', true , true),
  ('Coffee',     '바닐라라떼',       '은은한 바닐라 향',             '직접 만든 바닐라 시럽을 넣어 은은하게 달콤한 라떼입니다. 너무 달지 않게 만들었어요.', 5500, null,                          8, 'both', true , true);

-- 확인
select id, category, name, price, sort_order from menu_items order by sort_order;
