/* =========================================================
   마이페이지 (mypage.html 전용)
   탭 4개: 내 정보 | 주문 내역 | 찜한 메뉴 | 계정 관리
   - 로그인 안 했으면 로그인 화면으로 보냄
   - 주소 끝에 #orders, #favorites, #account 를 붙이면 그 탭이 바로 열림
   ========================================================= */

const TAB_NAMES = ['info', 'orders', 'favorites', 'account'];
const tabs = document.querySelectorAll('.tab');

let currentUser = null;      // Supabase에서 받은 회원 정보
let hasPassword = true;      // 이메일로 가입한 회원이면 true (구글·카카오만 쓰면 false)
const loadedTabs = new Set(); // 이미 불러온 탭 (다시 누를 때 또 불러오지 않게)


/* ---------- 1. 탭 ---------- */
function selectTab(name, { moveFocus = false } = {}) {
  if (!TAB_NAMES.includes(name)) name = 'info';

  tabs.forEach((tab) => {
    const isSelected = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', String(isSelected));
    tab.tabIndex = isSelected ? 0 : -1;
    document.getElementById(`panel-${tab.dataset.tab}`).hidden = !isSelected;
    if (isSelected && moveFocus) tab.focus();
  });

  // 다른 탭의 메시지는 숨김
  document.getElementById('auth-message').hidden = true;
  // 주소에도 표시 (새로고침해도 같은 탭)
  history.replaceState(null, '', `#${name}`);

  // 처음 여는 탭이면 내용 불러오기
  if (!loadedTabs.has(name)) {
    loadedTabs.add(name);
    if (name === 'orders') loadOrders();
    if (name === 'favorites') loadFavorites();
  }
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(tab.dataset.tab));

  // 키보드: ← → 로 탭 이동
  tab.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const diff = e.key === 'ArrowRight' ? 1 : -1;
    const next = tabs[(index + diff + tabs.length) % tabs.length];
    selectTab(next.dataset.tab, { moveFocus: true });
  });
});


/* ---------- 2. 내 정보 ---------- */
const PROVIDER_LABELS = { email: '이메일', google: '구글', kakao: '카카오', apple: 'Apple' };

function showUserInfo(user) {
  const meta = user.user_metadata || {};
  // 이메일 가입: name / 구글: full_name 또는 name / 카카오: name 또는 nickname
  const name = meta.name || meta.full_name || meta.nickname || meta.user_name || '';
  const providers = user.app_metadata?.providers || [user.app_metadata?.provider].filter(Boolean);
  hasPassword = providers.includes('email');

  document.getElementById('mypage-hello').textContent = name ? `${name}님, 반가워요.` : '반가워요.';
  document.getElementById('info-name').textContent = name || '-';
  document.getElementById('info-email').textContent = user.email || '-';
  document.getElementById('info-phone').textContent = meta.phone || '등록하지 않음';
  document.getElementById('info-joined').textContent = formatDate(user.created_at);
  document.getElementById('info-provider').textContent =
    providers.map((p) => PROVIDER_LABELS[p] || p).join(', ') || '-';

  // 계정 관리 탭: 비밀번호가 없는 회원은 비밀번호 칸을 숨김
  document.getElementById('password-block').hidden = !hasPassword;
  document.getElementById('password-social').hidden = hasPassword;
  document.getElementById('withdraw-password-field').hidden = !hasPassword;
  document.getElementById('password-username').value = user.email || '';
}


/* ---------- 3. 주문 내역 ---------- */
const ORDER_STATUS_CLASS = {
  '접수': 'is-received',
  '제조 중': 'is-making',
  '픽업 가능': 'is-ready',
  '완료': 'is-done',
  '취소': 'is-canceled',
};

const ordersStatus = document.getElementById('orders-status');
const ordersEmpty = document.getElementById('orders-empty');
const orderHistory = document.getElementById('order-history');

async function loadOrders() {
  ordersStatus.textContent = '주문 내역을 불러오는 중…';
  ordersStatus.hidden = false;
  ordersEmpty.hidden = true;
  try {
    const orders = await supabaseRest(
      'orders?select=id,status,pickup_at,request,total_price,created_at,'
      + 'order_items(id,menu_name,temperature,size,extra_shots,quantity,unit_price)'
      + '&order=created_at.desc&limit=50',
    );
    ordersStatus.hidden = true;
    ordersEmpty.hidden = orders.length > 0;
    orderHistory.replaceChildren(...orders.map(createOrderCard));
  } catch (error) {
    console.error('주문 내역 불러오기 실패:', error);
    ordersStatus.textContent = toKoreanDataError(error);
    loadedTabs.delete('orders');   // 다음에 탭을 누르면 다시 시도
  }
}

// 주문 1건 카드
function createOrderCard(order) {
  const li = document.createElement('li');
  li.className = 'order-card';

  // 윗줄: 주문 번호 · 주문 시각 / 상태
  const head = document.createElement('div');
  head.className = 'order-card-head';
  head.append(
    createText('p', 'order-card-title', `#${order.id} · ${formatDateTime(order.created_at)}`),
    createText('span', `status-badge ${ORDER_STATUS_CLASS[order.status] || ''}`, order.status),
  );

  // 메뉴 목록
  const lines = document.createElement('ul');
  lines.className = 'order-lines';
  [...order.order_items].sort((a, b) => a.id - b.id).forEach((item) => {
    const optionText = describeOptions({
      temperature: item.temperature, size: item.size, shots: item.extra_shots,
    });
    const line = document.createElement('li');
    line.className = 'order-line';
    const left = document.createElement('div');
    left.append(createText('p', 'order-line-name', `${item.menu_name} × ${item.quantity}`));
    if (optionText) left.append(createText('p', 'text-sub', optionText));
    line.append(left, createText('p', 'order-line-price', formatWon(item.unit_price * item.quantity)));
    lines.append(line);
  });

  const info = document.createElement('div');
  info.className = 'order-card-info';
  info.append(createText('p', 'text-sub', `픽업 예정 ${formatDateTime(order.pickup_at)} · 매장에서 결제`));
  if (order.request) info.append(createText('p', 'text-sub', `요청 사항: ${order.request}`));

  const total = document.createElement('p');
  total.className = 'cart-total';
  total.append(createText('span', '', '합계'), createText('strong', '', formatWon(order.total_price)));

  li.append(head, lines, info, total);

  // '접수' 상태일 때만 손님이 직접 취소 가능
  if (order.status === '접수') {
    const cancelBtn = createButton('btn btn-outline order-cancel', '주문 취소', `주문 #${order.id} 취소`);
    cancelBtn.addEventListener('click', () => cancelOrder(order.id, cancelBtn));
    li.append(cancelBtn);
  }
  return li;
}

async function cancelOrder(orderId, button) {
  if (!window.confirm(`주문 #${orderId}을 취소할까요?`)) return;
  button.disabled = true;
  try {
    await supabaseRpc('cancel_order', { p_order_id: orderId });
    await loadOrders();
    showMessage(`주문 #${orderId}을 취소했어요.`, 'success');
  } catch (error) {
    console.error('주문 취소 실패:', error);
    showMessage(toKoreanDataError(error), 'error');
    button.disabled = false;
    // 그 사이에 상태가 바뀌었을 수 있으니 목록을 새로 불러옴
    if (error?.message === 'cannot_cancel') loadOrders();
  }
}


/* ---------- 4. 찜한 메뉴 ---------- */
const favoritesStatus = document.getElementById('favorites-status');
const favoritesEmpty = document.getElementById('favorites-empty');
const favoritesGrid = document.getElementById('favorites-grid');

async function loadFavorites() {
  favoritesStatus.textContent = '찜한 메뉴를 불러오는 중…';
  favoritesStatus.hidden = false;
  try {
    // 찜 목록 + 각 메뉴의 정보를 한 번에 (판매가 끝난 메뉴는 menu_items가 비어서 옴)
    const rows = await supabaseRest(
      'favorites?select=created_at,menu_items(id,category,name,description,detail,price,image_url,'
      + 'temperature,size_option,shot_option)&order=created_at.desc',
    );
    const menus = rows.map((row) => row.menu_items).filter(Boolean);
    favoriteStore.ids = new Set(menus.map((menu) => menu.id));

    favoritesStatus.hidden = true;
    favoritesGrid.replaceChildren(...menus.map((menu) => {
      const card = createMenuCard(menu, {
        loginNext: 'mypage.html#favorites',
        // 하트를 다시 눌러 찜을 풀면 카드를 목록에서 지움
        onUnfavorite: () => {
          card.remove();
          favoritesEmpty.hidden = favoritesGrid.children.length > 0;
        },
      });
      return card;
    }));
    favoritesEmpty.hidden = menus.length > 0;
  } catch (error) {
    console.error('찜한 메뉴 불러오기 실패:', error);
    favoritesStatus.textContent = toKoreanDataError(error);
    loadedTabs.delete('favorites');
  }
}


/* ---------- 5. 비밀번호 변경 ---------- */
const passwordForm = document.getElementById('password-form');

passwordForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const current = passwordForm.current.value;
  const next = passwordForm.next.value;
  const confirmValue = passwordForm.confirm.value;

  if (!current) return showMessage('지금 비밀번호를 입력해 주세요.', 'error');
  if (next.length < 6) return showMessage('새 비밀번호는 6자 이상이어야 해요.', 'error');
  if (next !== confirmValue) return showMessage('새 비밀번호 확인이 일치하지 않아요.', 'error');
  if (next === current) return showMessage('지금 비밀번호와 다른 비밀번호를 입력해 주세요.', 'error');

  setBusy(passwordForm, true, '바꾸는 중…');
  try {
    // 1) 지금 비밀번호가 맞는지 확인 (다시 로그인해 봄)
    try {
      await supabaseAuth.signIn(currentUser.email, current);
    } catch (error) {
      const wrong = error?.code === 'invalid_credentials' || error?.status === 400;
      showMessage(wrong ? '지금 비밀번호가 틀렸어요.' : toKoreanError(error), 'error');
      return;
    }
    // 2) 새 비밀번호로 바꾸기
    await supabaseAuth.updatePassword(next);
    passwordForm.reset();
    passwordForm.username.value = currentUser.email || '';
    showMessage('비밀번호를 바꿨어요. 다음 로그인부터 새 비밀번호를 써 주세요.', 'success');
  } catch (error) {
    console.error('비밀번호 변경 실패:', error);
    showMessage(
      error?.code === 'same_password' ? '지금 비밀번호와 다른 비밀번호를 입력해 주세요.' : toKoreanError(error),
      'error',
    );
  } finally {
    setBusy(passwordForm, false);
  }
});


/* ---------- 6. 회원 탈퇴 ---------- */
const withdrawForm = document.getElementById('withdraw-form');

withdrawForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const password = withdrawForm.password.value;

  if (hasPassword && !password) {
    showMessage('탈퇴하려면 비밀번호를 입력해 주세요.', 'error');
    withdrawForm.password.focus();
    return;
  }
  if (!window.confirm('정말 탈퇴할까요?\n내 정보, 찜한 메뉴, 주문 내역이 모두 지워지고 되돌릴 수 없어요.')) return;

  setBusy(withdrawForm, true, '탈퇴하는 중…');
  try {
    await supabaseRpc('delete_my_account', { p_password: hasPassword ? password : null });
    supabaseAuth.clearSession();
    cartStore.clear();
    window.alert('탈퇴가 완료되었어요. 그동안 이용해 주셔서 고마워요.');
    window.location.href = 'index.html';
  } catch (error) {
    console.error('회원 탈퇴 실패:', error);
    showMessage(toKoreanDataError(error), 'error');
    setBusy(withdrawForm, false);
  }
});


/* ---------- 로그아웃 버튼 (js/site-header.js 의 logout 사용) ---------- */
document.getElementById('mypage-logout').addEventListener('click', logout);


/* ---------- 시작 ---------- */
(async () => {
  const hashTab = window.location.hash.slice(1);
  const startTab = TAB_NAMES.includes(hashTab) ? hashTab : 'info';

  // 로그인 안 했으면 로그인 화면으로 (로그인 후 같은 탭으로 돌아옴)
  const session = await supabaseAuth.getValidSession();
  if (!session) {
    goToLogin(`mypage.html#${startTab}`);
    return;
  }

  try {
    currentUser = await supabaseAuth.getUser();
    if (!currentUser) {
      goToLogin(`mypage.html#${startTab}`);
      return;
    }
    showUserInfo(currentUser);
  } catch (error) {
    console.error('회원 정보 불러오기 실패:', error);
    if (error?.status === 401 || error?.status === 403) {
      supabaseAuth.clearSession();
      goToLogin(`mypage.html#${startTab}`);
      return;
    }
    document.getElementById('mypage-hello').textContent = toKoreanError(error);
  }

  selectTab(startTab);
})();
