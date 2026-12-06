/* =========================================================
   장바구니 화면 (cart.html 전용)
   - 담은 메뉴 보기, 수량 바꾸기, 빼기, 합계
   - [주문하기] → order.html (로그인 안 했으면 거기서 로그인 화면으로 보냄)
   ========================================================= */

const cartList = document.getElementById('cart-list');
const cartEmpty = document.getElementById('cart-empty');
const cartSummary = document.getElementById('cart-summary');
const cartTotal = document.getElementById('cart-total');


/* ---------- 목록 그리기 ---------- */
function renderCart() {
  const items = cartStore.getItems();
  cartList.replaceChildren(...items.map(createCartRow));
  updateSummary(items);
}

// 합계 + 비었을 때 안내
function updateSummary(items = cartStore.getItems()) {
  const isEmpty = items.length === 0;
  cartEmpty.hidden = !isEmpty;
  cartSummary.hidden = isEmpty;
  cartTotal.textContent = formatWon(cartStore.total(items));
}

// 담은 메뉴 한 줄
function createCartRow(item) {
  const key = cartKey(item);
  const unitPrice = calcUnitPrice(item.basePrice, item.size, item.shots);

  const li = document.createElement('li');
  li.className = 'cart-item';

  // 왼쪽: 사진 / 가운데: 이름 · 옵션 · 1개 가격
  const info = document.createElement('div');
  info.className = 'cart-info';
  info.append(
    createText('h2', 'cart-name', item.name),
    createText('p', 'cart-options', describeOptions(item) || '옵션 없음'),
    createText('p', 'cart-unit', `1개 ${formatWon(unitPrice)}`),
  );

  // 수량 [−] n [+]
  const minusBtn = createButton('qty-btn', '−', `${item.name} 수량 줄이기`);
  const qtyValue = createText('span', 'qty-value', String(item.quantity));
  const plusBtn = createButton('qty-btn', '+', `${item.name} 수량 늘리기`);
  const stepper = document.createElement('div');
  stepper.className = 'qty-stepper';
  stepper.append(minusBtn, qtyValue, plusBtn);

  const lineTotal = createText('p', 'cart-line-total', '');
  const removeBtn = createButton('text-link cart-remove', '삭제', `${item.name} 빼기`);

  const controls = document.createElement('div');
  controls.className = 'cart-controls';
  controls.append(stepper, lineTotal, removeBtn);

  // 수량이 바뀌면 이 줄의 숫자와 합계만 다시 표시 (목록 전체를 다시 그리지 않음)
  function showQuantity(quantity) {
    qtyValue.textContent = String(quantity);
    lineTotal.textContent = formatWon(unitPrice * quantity);
    minusBtn.disabled = quantity <= 1;
    plusBtn.disabled = quantity >= MAX_QUANTITY;
  }
  showQuantity(item.quantity);

  function changeQuantity(diff) {
    const current = Number(qtyValue.textContent);
    const next = Math.min(Math.max(current + diff, 1), MAX_QUANTITY);
    cartStore.setQuantity(key, next);
    showQuantity(next);
    updateSummary();
  }
  minusBtn.addEventListener('click', () => changeQuantity(-1));
  plusBtn.addEventListener('click', () => changeQuantity(1));

  removeBtn.addEventListener('click', () => {
    cartStore.remove(key);
    li.remove();
    updateSummary();
    showToast(`장바구니에서 뺐어요: ${item.name}`);
  });

  li.append(createThumb(item.name, item.imageUrl, 'cart-thumb'), info, controls);
  return li;
}


/* ---------- 영업시간이 아니면 안내 (장바구니에 담아 두는 건 언제나 가능) ---------- */
function updateHoursNote() {
  const availability = orderAvailability();
  const note = document.getElementById('cart-hours');
  note.textContent = availability.open ? '' : `${availability.message} 장바구니에 담아 두었다가 주문해 주세요.`;
  note.hidden = availability.open;
}
updateHoursNote();
setInterval(updateHoursNote, 60 * 1000);


/* ---------- 시작 ---------- */
// 1) 저장된 장바구니를 바로 보여주고
renderCart();

// 2) Supabase의 최신 메뉴 정보(가격·판매 여부)로 고친 뒤 다시 그림
cartStore.refreshFromMenus()
  .then(({ removed }) => {
    renderCart();
    if (removed.length > 0) {
      showMessage(`판매가 끝났거나 옵션이 바뀐 메뉴를 장바구니에서 뺐어요: ${removed.join(', ')}`, 'error');
    }
  })
  .catch((error) => {
    // 인터넷이 끊겨도 저장된 장바구니는 그대로 보여줌
    console.error('메뉴 정보 확인 실패:', error);
  });

// 다른 탭에서 장바구니를 바꾸면 이 화면도 맞춰서 다시 그림
window.addEventListener('storage', (e) => {
  if (e.key === CART_STORAGE_KEY) renderCart();
});
