/* =========================================================
   헤더 오른쪽 위: Cart(담은 개수) · My · Login/Logout (모든 페이지 공용)
   필요: supabase-client.js → utils.js → cart-store.js 다음에 불러오기
   ========================================================= */

const headerLogin = document.getElementById('header-login');
const headerMy = document.getElementById('header-my');
const headerCart = document.getElementById('header-cart');
const cartCount = document.getElementById('cart-count');

// 로그인해야만 볼 수 있는 페이지 (여기서 로그아웃하면 홈으로 보냄)
const MEMBER_ONLY_PAGES = ['mypage.html', 'order.html'];


/* ---------- Cart 옆 숫자: 담은 개수 ---------- */
function updateCartCount() {
  const count = cartStore.count();
  cartCount.textContent = count > 0 ? String(count) : '';
  cartCount.hidden = count === 0;
  headerCart.setAttribute('aria-label', count > 0 ? `장바구니 ${count}개` : '장바구니');
}

updateCartCount();
// 이 페이지에서 담거나 뺐을 때
window.addEventListener('cart-change', updateCartCount);
// 다른 탭에서 담거나 뺐을 때
window.addEventListener('storage', (e) => {
  if (e.key === CART_STORAGE_KEY) updateCartCount();
});


/* ---------- 로그인 상태면 My 보이기 + Login → Logout ---------- */
async function logout() {
  await supabaseAuth.signOut();
  const page = window.location.pathname.split('/').pop();
  if (MEMBER_ONLY_PAGES.includes(page)) {
    window.location.href = 'index.html';
  } else {
    window.location.reload();
  }
}

(async () => {
  const session = await supabaseAuth.getValidSession();
  if (!session) return;

  headerMy.hidden = false;
  headerLogin.textContent = 'Logout';
  headerLogin.href = '#';
  headerLogin.removeAttribute('aria-current');
  headerLogin.classList.add('header-logout');   // 휴대폰 화면에서는 숨김 (마이페이지에 로그아웃 버튼이 있음)
  headerLogin.addEventListener('click', (e) => {
    e.preventDefault();
    logout();
  });
})();
