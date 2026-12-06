/* =========================================================
   주문하기 화면 (order.html 전용)
   흐름: 로그인 확인 → 장바구니를 최신 메뉴 정보로 확인 → 픽업 시간·요청 사항 고르기
        → [주문하기] → Supabase place_order 함수가 가격을 다시 계산해서 저장
        → 장바구니 비우기 → "주문이 접수됐어요" 화면
   ========================================================= */

const orderForm = document.getElementById('order-form');
const orderLoading = document.getElementById('order-loading');
const orderEmpty = document.getElementById('order-empty');
const orderLines = document.getElementById('order-lines');
const orderTotal = document.getElementById('order-total');
const pickupNote = document.getElementById('pickup-note');
const requestInput = document.getElementById('order-request');
const requestCount = document.getElementById('request-count');
const orderDone = document.getElementById('order-done');
const orderClosed = document.getElementById('order-closed');
const orderSubmit = document.getElementById('order-submit');
let isSubmitting = false;   // 주문을 보내는 중에는 버튼을 다시 켜지 않음


/* ---------- 주문 메뉴 목록 (보기만) ---------- */
function renderOrderLines(items) {
  orderLines.replaceChildren(...items.map((item) => {
    const unitPrice = calcUnitPrice(item.basePrice, item.size, item.shots);
    const li = document.createElement('li');
    li.className = 'order-line';

    const left = document.createElement('div');
    left.append(createText('p', 'order-line-name', `${item.name} × ${item.quantity}`));
    const optionText = describeOptions(item);
    if (optionText) left.append(createText('p', 'text-sub', optionText));

    li.append(left, createText('p', 'order-line-price', formatWon(unitPrice * item.quantity)));
    return li;
  }));

  const total = formatWon(cartStore.total(items));
  orderTotal.textContent = total;
  orderSubmit.textContent = `${total} 주문하기`;
}


/* ---------- 영업시간 + 픽업 시간 ---------- */
function selectedPickupMinutes() {
  return Number(orderForm.pickup.value);
}

// 영업시간 확인 → 주문 버튼 켜고 끄기 / 마감(21:00) 뒤가 되는 픽업 시간은 못 고르게
// (최종 확인은 Supabase place_order 함수가 한 번 더 함)
function updateOrderTime() {
  const availability = orderAvailability();
  orderClosed.textContent = availability.message || '';
  orderClosed.hidden = availability.open;
  if (!isSubmitting) orderSubmit.disabled = !availability.open;

  const radios = [...orderForm.querySelectorAll('input[name=pickup]')];
  radios.forEach((radio) => {
    radio.disabled = availability.open && !isPickupBeforeClose(Number(radio.value));
  });
  // 고른 시간이 막혔으면 고를 수 있는 가장 빠른 시간으로
  const checked = radios.find((radio) => radio.checked);
  if (checked?.disabled) {
    const firstOk = radios.find((radio) => !radio.disabled);
    if (firstOk) firstOk.checked = true;
  }

  // 안내: "오후 3:20쯤 준비돼요."
  const pickupAt = Date.now() + selectedPickupMinutes() * 60 * 1000;
  pickupNote.textContent = availability.open ? `${formatTime(pickupAt)}쯤 준비돼요.` : '';
}

orderForm.addEventListener('change', updateOrderTime);
setInterval(updateOrderTime, 30 * 1000);   // 시간이 지나면 다시 확인 (라스트오더 지나면 버튼 꺼짐)


/* ---------- 요청 사항 글자 수 ---------- */
requestInput.addEventListener('input', () => {
  requestCount.textContent = String(requestInput.value.length);
});


/* ---------- 주문하기 ---------- */
orderForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const items = cartStore.getItems();
  if (items.length === 0) {
    showMessage('주문할 메뉴가 없어요.', 'error');
    return;
  }

  const availability = orderAvailability();
  if (!availability.open) {
    showMessage(availability.message, 'error');
    return;
  }

  isSubmitting = true;
  setBusy(orderForm, true, '주문하는 중…');
  try {
    // 가격은 보내지 않음: Supabase가 메뉴 표를 보고 직접 계산
    const result = await supabaseRpc('place_order', {
      p_items: items.map((item) => ({
        menu_item_id: item.menuId,
        temperature: item.temperature,
        size: item.size,
        extra_shots: item.shots || 0,
        quantity: item.quantity,
      })),
      p_pickup_minutes: selectedPickupMinutes(),
      p_request: requestInput.value.trim() || null,
    });

    cartStore.clear();
    showDone(result);
  } catch (error) {
    console.error('주문 실패:', error);
    showMessage(toKoreanDataError(error), 'error');
    isSubmitting = false;
    setBusy(orderForm, false);
    updateOrderTime();
  }
});

// 주문 완료 화면
function showDone(result) {
  document.getElementById('done-id').textContent = `#${result.id}`;
  document.getElementById('done-pickup').textContent = `${formatDateTime(result.pickup_at)}쯤`;
  document.getElementById('done-total').textContent = formatWon(result.total_price);

  orderForm.hidden = true;
  document.getElementById('auth-message').hidden = true;
  orderDone.hidden = false;
  document.getElementById('done-title').focus();   // 화면 낭독기가 완료 안내를 바로 읽도록
  window.scrollTo(0, 0);
}


/* ---------- 시작 ---------- */
(async () => {
  // 로그인 안 했으면 로그인 화면으로 (로그인 후 다시 이 화면으로 돌아옴)
  const session = await supabaseAuth.getValidSession();
  if (!session) {
    goToLogin('order.html');
    return;
  }

  // 장바구니를 최신 메뉴 정보(가격·판매 여부)로 확인
  let items = cartStore.getItems();
  try {
    const result = await cartStore.refreshFromMenus();
    items = result.items;
    if (result.removed.length > 0) {
      showMessage(`판매가 끝났거나 옵션이 바뀐 메뉴를 뺐어요: ${result.removed.join(', ')}`, 'error');
    }
  } catch (error) {
    console.error('메뉴 정보 확인 실패:', error);
    showMessage('메뉴 정보를 확인하지 못했어요. 인터넷 연결을 확인해 주세요.', 'error');
  }

  orderLoading.hidden = true;
  if (items.length === 0) {
    orderEmpty.hidden = false;
    return;
  }

  renderOrderLines(items);
  updateOrderTime();
  orderForm.hidden = false;
})();
