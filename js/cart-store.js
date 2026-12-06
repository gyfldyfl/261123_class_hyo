/* =========================================================
   장바구니 저장소 (모든 페이지 공용)
   - 장바구니는 이 브라우저(localStorage)에 저장 → 로그인 안 해도 담을 수 있음
   - 주문할 때만 로그인이 필요함
   - 여기서 계산한 가격은 "보여주기용"
     실제 주문 금액은 Supabase의 place_order 함수가 메뉴 표를 보고 다시 계산함
   ========================================================= */

const CART_STORAGE_KEY = 'mellowbean-cart';

// ⚠️ 옵션 가격: sql/06_create_orders.sql 의 place_order 함수와 같은 값이어야 함
const OPTION_PRICES = {
  large: 500,   // 라지 사이즈
  shot: 500,    // 샷 1개 추가
};
const MAX_SHOTS = 2;          // 샷은 최대 2개까지 추가
const MAX_QUANTITY = 20;      // 메뉴 하나당 최대 수량
const MAX_CART_LINES = 30;    // 장바구니에 담을 수 있는 줄 수

// ⚠️ 영업시간: sql/06_create_orders.sql 의 place_order 함수와 같은 값이어야 함
//    (시각은 하루 0시부터 센 "분". 예: 10:00 → 600)
const BUSINESS_HOURS = {
  open: 10 * 60,              // 주문 시작 10:00
  lastOrder: 20 * 60 + 30,    // 라스트오더 20:30 (이 시각부터 주문 불가)
  close: 21 * 60,             // 마감 21:00 (픽업은 이 시각까지)
  closedDay: 'Mon',           // 휴무일: 월요일
  text: '매일 10:00–20:30 (월요일 휴무)',   // 안내 문구
};

// 화면에 보여줄 이름
const TEMPERATURE_LABELS = { hot: 'HOT', ice: 'ICE' };
const SIZE_LABELS = { regular: '레귤러', large: '라지' };


/* ---------- 가격·옵션 계산 ---------- */

// 옵션까지 더한 1개 가격
function calcUnitPrice(basePrice, size, shots) {
  return basePrice
    + (size === 'large' ? OPTION_PRICES.large : 0)
    + (shots || 0) * OPTION_PRICES.shot;
}

// 옵션 설명 한 줄 (예: "ICE · 라지 · 샷 추가 1") / 옵션이 없으면 빈 글자
function describeOptions(item) {
  const parts = [];
  if (item.temperature) parts.push(TEMPERATURE_LABELS[item.temperature]);
  if (item.size) parts.push(SIZE_LABELS[item.size]);
  if (item.shots > 0) parts.push(`샷 추가 ${item.shots}`);
  return parts.join(' · ');
}

// 메뉴 설정(temperature, size_option, shot_option)에 맞는 옵션인지 확인
// (Supabase place_order 함수의 검사와 같은 규칙)
function isValidOptions(menu, item) {
  const temp = item.temperature ?? null;
  if (menu.temperature === 'none' && temp !== null) return false;
  if (menu.temperature === 'both' && !['hot', 'ice'].includes(temp)) return false;
  if ((menu.temperature === 'hot' || menu.temperature === 'ice') && temp !== menu.temperature) return false;

  const size = item.size ?? null;
  if (menu.size_option ? !['regular', 'large'].includes(size) : size !== null) return false;

  const shots = item.shots || 0;
  if (menu.shot_option ? !(shots >= 0 && shots <= MAX_SHOTS) : shots !== 0) return false;
  return true;
}

// 같은 메뉴 + 같은 옵션이면 한 줄로 합치기 위한 이름표
function cartKey(item) {
  return [item.menuId, item.temperature || '-', item.size || '-', item.shots || 0].join('|');
}


/* ---------- 영업시간 ---------- */

// 한국 시각으로 { day: 'Mon'~'Sun', minutes: 0시부터 센 분 } (다른 나라에서 접속해도 한국 기준)
function seoulClock(time = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Seoul', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(time));
  const get = (type) => parts.find((p) => p.type === type).value;
  return { day: get('weekday'), minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

// 지금 주문할 수 있는지
// 돌려주는 값: { open: true } 또는 { open: false, message: '안내 문구' }
function orderAvailability(time = Date.now()) {
  const { day, minutes } = seoulClock(time);
  if (day === BUSINESS_HOURS.closedDay) {
    return { open: false, message: `오늘(월요일)은 쉬는 날이에요. 주문 가능 시간: ${BUSINESS_HOURS.text}` };
  }
  if (minutes < BUSINESS_HOURS.open || minutes >= BUSINESS_HOURS.lastOrder) {
    return { open: false, message: `지금은 주문을 받지 않아요. 주문 가능 시간: ${BUSINESS_HOURS.text}` };
  }
  return { open: true };
}

// 몇 분 뒤 픽업이 마감(21:00) 전인지
function isPickupBeforeClose(pickupMinutes, time = Date.now()) {
  const { minutes } = seoulClock(time + pickupMinutes * 60 * 1000);
  return minutes <= BUSINESS_HOURS.close && minutes >= BUSINESS_HOURS.open;
}


/* ---------- 장바구니 ---------- */
const cartStore = {
  // 담긴 목록
  // 한 줄: { menuId, name, imageUrl, basePrice, temperature, size, shots, quantity }
  getItems() {
    try {
      const items = JSON.parse(localStorage.getItem(CART_STORAGE_KEY));
      return Array.isArray(items) ? items : [];
    } catch (e) {
      return [];
    }
  },

  // 저장 + 다른 곳(헤더의 Cart 숫자 등)에 "바뀌었어요" 알림
  save(items) {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch (e) {
      // 시크릿 모드 등에서 저장이 막히면 이번 화면에서만 유지됨
    }
    window.dispatchEvent(new CustomEvent('cart-change'));
  },

  // 담기: 같은 메뉴·같은 옵션이 이미 있으면 수량만 더함
  // 성공하면 true, 장바구니가 가득 찼으면 false
  add(newItem) {
    const items = this.getItems();
    const same = items.find((item) => cartKey(item) === cartKey(newItem));
    if (same) {
      same.quantity = Math.min(same.quantity + newItem.quantity, MAX_QUANTITY);
    } else {
      if (items.length >= MAX_CART_LINES) return false;
      items.push(newItem);
    }
    this.save(items);
    return true;
  },

  setQuantity(key, quantity) {
    const items = this.getItems();
    const item = items.find((it) => cartKey(it) === key);
    if (!item) return;
    item.quantity = Math.min(Math.max(quantity, 1), MAX_QUANTITY);
    this.save(items);
  },

  remove(key) {
    this.save(this.getItems().filter((item) => cartKey(item) !== key));
  },

  clear() {
    this.save([]);
  },

  // 담긴 개수 (수량 합계)
  count() {
    return this.getItems().reduce((sum, item) => sum + item.quantity, 0);
  },

  // 합계 금액 (보여주기용)
  total(items = this.getItems()) {
    return items.reduce(
      (sum, item) => sum + calcUnitPrice(item.basePrice, item.size, item.shots) * item.quantity,
      0,
    );
  },

  // Supabase의 최신 메뉴 정보로 장바구니 고치기
  // - 이름·가격·사진이 바뀌었으면 새 값으로
  // - 판매가 끝났거나 옵션이 바뀐 메뉴는 장바구니에서 뺌
  // 돌려주는 값: { items: 남은 목록, removed: 뺀 메뉴 이름 목록 }
  async refreshFromMenus() {
    const items = this.getItems();
    if (items.length === 0) return { items, removed: [] };

    const ids = [...new Set(items.map((item) => Number(item.menuId)))].filter(Number.isInteger);
    const menus = await supabaseRest(
      'menu_items?select=id,name,price,image_url,temperature,size_option,shot_option'
      + `&id=in.(${ids.join(',')})`,
    );
    const menuById = new Map(menus.map((menu) => [menu.id, menu]));

    const kept = [];
    const removed = [];
    items.forEach((item) => {
      const menu = menuById.get(Number(item.menuId));
      if (!menu || !isValidOptions(menu, item)) {
        removed.push(item.name);
        return;
      }
      kept.push({ ...item, name: menu.name, basePrice: menu.price, imageUrl: menu.image_url });
    });

    this.save(kept);
    return { items: kept, removed };
  },
};
