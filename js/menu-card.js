/* =========================================================
   메뉴 카드 (홈 메뉴 + 마이페이지 찜한 메뉴 공용)
   1. 찜(하트): 로그인한 회원의 찜 목록을 Supabase favorites 표에 저장
   2. 메뉴 카드 만들기: 사진 · 분류 · 이름 · 설명 · 가격 · [♡] [담기]
   3. 옵션 선택 창: [담기]를 누르면 HOT/ICE · 사이즈 · 샷 추가 · 수량을 고르고 장바구니에 담음
   필요: supabase-client.js → utils.js → cart-store.js 다음에 불러오기
   ========================================================= */


/* ---------- 1. 찜 ---------- */
const favoriteStore = {
  ids: new Set(),     // 내가 찜한 메뉴 번호들

  // 로그인한 상태면 내 찜 목록 불러오기
  async load() {
    const session = await supabaseAuth.getValidSession();
    if (!session) return;
    try {
      const rows = await supabaseRest('favorites?select=menu_item_id');
      this.ids = new Set(rows.map((row) => row.menu_item_id));
    } catch (error) {
      console.error('찜 목록 불러오기 실패:', error);
    }
  },

  has(menuId) {
    return this.ids.has(menuId);
  },
};

// 하트 모양 바꾸기: 찜함 ♥ / 안 함 ♡
function setHeartState(button, menuName, isOn) {
  button.textContent = isOn ? '♥\uFE0E' : '♡\uFE0E';   // \uFE0E: 이모지 말고 글자 하트로
  button.setAttribute('aria-pressed', String(isOn));
  button.setAttribute('aria-label', isOn ? `${menuName} 찜 풀기` : `${menuName} 찜하기`);
}

// 하트를 눌렀을 때
async function toggleFavorite(menu, button, { loginNext, onUnfavorite }) {
  const session = await supabaseAuth.getValidSession();
  if (!session) {
    // 로그인 안 했으면: 안내 → 확인을 누르면 로그인 화면으로
    if (window.confirm('찜하려면 로그인이 필요해요.\n로그인 화면으로 갈까요?')) goToLogin(loginNext);
    return;
  }

  const wasOn = favoriteStore.has(menu.id);
  button.disabled = true;
  try {
    if (wasOn) {
      await supabaseRest(`favorites?menu_item_id=eq.${menu.id}`, { method: 'DELETE' });
      favoriteStore.ids.delete(menu.id);
    } else {
      await supabaseRest('favorites', {
        method: 'POST',
        body: { menu_item_id: menu.id },
        prefer: 'return=minimal',
      });
      favoriteStore.ids.add(menu.id);
    }
    setHeartState(button, menu.name, !wasOn);
    if (wasOn) {
      showToast('찜을 풀었어요.');
      if (onUnfavorite) onUnfavorite();
    } else {
      showToast('찜했어요.', { href: 'mypage.html#favorites', text: '찜 목록 보기' });
    }
  } catch (error) {
    // 23505: 이미 찜한 메뉴 (다른 탭에서 먼저 찜한 경우) → 찜한 상태로 맞춤
    if (error?.code === '23505') {
      favoriteStore.ids.add(menu.id);
      setHeartState(button, menu.name, true);
    } else {
      console.error('찜 실패:', error);
      showToast('찜하지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
  } finally {
    button.disabled = false;
  }
}


/* ---------- 2. 메뉴 카드 만들기 ---------- */
// 마우스가 없는 기기(휴대폰·태블릿)인지 확인
const isTouch = window.matchMedia('(hover: none)');

// options.loginNext: 로그인 후 돌아올 페이지 (예: 'index.html#menu')
// options.onUnfavorite: 찜을 풀었을 때 할 일 (마이페이지에서는 카드를 지움)
function createMenuCard(menu, options = {}) {
  const card = document.createElement('article');
  card.className = 'menu-card';

  // 사진 칸 + 그 위에 겹쳐지는 설명 (긴 설명이 없으면 한 줄 설명을 보여줌)
  const media = document.createElement('div');
  media.className = 'menu-media';
  media.tabIndex = 0;          // 키보드 Tab으로 선택해도 설명이 보이게
  media.append(
    createThumb(menu.name, menu.image_url),
    createText('p', 'menu-overlay', menu.detail || menu.description),
  );

  // 터치 기기: 사진을 누르면 설명 보이기 / 다시 누르면 숨기기
  media.addEventListener('click', () => {
    if (!isTouch.matches) return;
    const wasActive = media.classList.contains('is-active');
    document.querySelectorAll('.menu-media.is-active')
      .forEach((el) => el.classList.remove('is-active'));
    if (!wasActive) media.classList.add('is-active');
  });

  // 가격 + [♡] [담기]
  const heartBtn = createButton('heart-btn', '♡');
  setHeartState(heartBtn, menu.name, favoriteStore.has(menu.id));
  heartBtn.addEventListener('click', () => toggleFavorite(menu, heartBtn, options));

  const addBtn = createButton('add-btn', '담기', `${menu.name} 장바구니에 담기`);
  addBtn.addEventListener('click', () => openOptionDialog(menu));

  const actions = document.createElement('div');
  actions.className = 'menu-actions';
  actions.append(heartBtn, addBtn);

  const bottom = document.createElement('div');
  bottom.className = 'menu-bottom';
  bottom.append(createText('p', 'menu-price', formatPrice(menu.price)), actions);

  card.append(
    media,
    createText('p', 'menu-category', menu.category),
    createText('h3', 'menu-name', menu.name),
    createText('p', 'menu-desc', menu.description),
    bottom,
  );
  return card;
}


/* ---------- 3. 옵션 선택 창 ---------- */
// 창은 페이지에 하나만 만들어 두고, [담기]를 누를 때마다 내용만 바꿔서 띄움
let optionDialog = null;

// 요소 만들기 도우미: el('p', { className: 'x' }, [자식들])
function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

// 동그라미 대신 네모난 선택 버튼 (라디오 버튼)
// choices: [{ value, label }]
function createChoiceGroup(legendText, name, choices, checkedValue) {
  const chips = choices.map(({ value, label }) => {
    const input = el('input', { type: 'radio', name, value, checked: value === checkedValue });
    return el('label', { className: 'chip' }, [input, el('span', { textContent: label })]);
  });
  return el('fieldset', { className: 'option-group' }, [
    el('legend', { className: 'option-legend', textContent: legendText }),
    el('div', { className: 'chip-row' }, chips),
  ]);
}

function openOptionDialog(menu) {
  if (!optionDialog) {
    optionDialog = el('dialog', { className: 'option-dialog' });
    optionDialog.setAttribute('aria-labelledby', 'option-title');
    // 창 바깥(어두운 부분)을 누르면 닫기
    optionDialog.addEventListener('click', (e) => {
      if (e.target === optionDialog) optionDialog.close();
    });
    document.body.append(optionDialog);
  }

  // 메뉴에 맞는 옵션만 보여줌 (메뉴 표의 temperature, size_option, shot_option)
  const groups = [];
  if (menu.temperature === 'both') {
    groups.push(createChoiceGroup('온도', 'temperature',
      [{ value: 'hot', label: 'HOT' }, { value: 'ice', label: 'ICE' }], 'hot'));
  } else if (menu.temperature === 'hot' || menu.temperature === 'ice') {
    const only = menu.temperature;
    groups.push(createChoiceGroup('온도', 'temperature',
      [{ value: only, label: `${TEMPERATURE_LABELS[only]}만 가능` }], only));
  }
  if (menu.size_option) {
    groups.push(createChoiceGroup('사이즈', 'size', [
      { value: 'regular', label: '레귤러' },
      { value: 'large', label: `라지 +${formatPrice(OPTION_PRICES.large)}` },
    ], 'regular'));
  }
  if (menu.shot_option) {
    const shotChoices = [{ value: '0', label: '없음' }];
    for (let i = 1; i <= MAX_SHOTS; i++) {
      shotChoices.push({ value: String(i), label: `${i}샷 +${formatPrice(OPTION_PRICES.shot * i)}` });
    }
    groups.push(createChoiceGroup('샷 추가', 'shots', shotChoices, '0'));
  }

  // 수량: [−] 1 [+]
  let quantity = 1;
  const qtyValue = el('span', { className: 'qty-value', textContent: '1' });
  qtyValue.setAttribute('aria-live', 'polite');
  const minusBtn = createButton('qty-btn', '−', '수량 줄이기');
  const plusBtn = createButton('qty-btn', '+', '수량 늘리기');
  const qtyGroup = el('div', { className: 'option-group' }, [
    el('p', { className: 'option-legend', textContent: '수량' }),
    el('div', { className: 'qty-stepper' }, [minusBtn, qtyValue, plusBtn]),
  ]);

  const totalText = el('strong', { className: 'option-total-price' });
  const cancelBtn = createButton('btn btn-outline', '취소');
  const submitBtn = el('button', { type: 'submit', className: 'btn', textContent: '담기' });

  const form = el('form', { className: 'option-form' }, [
    el('h2', { className: 'option-title', id: 'option-title', textContent: menu.name }),
    el('p', { className: 'option-base', textContent: formatWon(menu.price) }),
    ...groups,
    qtyGroup,
    el('p', { className: 'option-total' }, [el('span', { textContent: '합계' }), totalText]),
    el('div', { className: 'option-buttons' }, [cancelBtn, submitBtn]),
  ]);

  // 지금 고른 옵션 읽기
  function readChoice() {
    const data = new FormData(form);
    return {
      temperature: data.get('temperature') || null,
      size: data.get('size') || null,
      shots: Number(data.get('shots') || 0),
    };
  }

  // 옵션·수량이 바뀔 때마다 합계 다시 계산
  function updateTotal() {
    const { size, shots } = readChoice();
    totalText.textContent = formatWon(calcUnitPrice(menu.price, size, shots) * quantity);
    qtyValue.textContent = String(quantity);
    minusBtn.disabled = quantity <= 1;
    plusBtn.disabled = quantity >= MAX_QUANTITY;
  }

  minusBtn.addEventListener('click', () => { quantity = Math.max(quantity - 1, 1); updateTotal(); });
  plusBtn.addEventListener('click', () => { quantity = Math.min(quantity + 1, MAX_QUANTITY); updateTotal(); });
  form.addEventListener('change', updateTotal);
  cancelBtn.addEventListener('click', () => optionDialog.close());

  // [담기]
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const choice = readChoice();
    const added = cartStore.add({
      menuId: menu.id,
      name: menu.name,
      imageUrl: menu.image_url,
      basePrice: menu.price,
      ...choice,
      quantity,
    });
    optionDialog.close();
    if (added) {
      showToast('장바구니에 담았어요.', { href: 'cart.html', text: '장바구니 보기' });
    } else {
      showToast(`장바구니에는 ${MAX_CART_LINES}가지까지 담을 수 있어요.`);
    }
  });

  updateTotal();
  optionDialog.replaceChildren(form);
  optionDialog.showModal();
}
