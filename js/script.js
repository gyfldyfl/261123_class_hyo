/* =========================================================
   Mellow Bean 스크립트
   1. 모바일 ☰ 메뉴 열기/닫기
   2. Supabase에서 메뉴 불러오기 → 카드 그리기
   3. 페이지 번호 (한 페이지에 12개)
   ※ 카드 모양·찜·담기는 js/menu-card.js, 헤더 Login/Logout은 js/site-header.js
   ========================================================= */


/* ---------- 1. 모바일 ☰ 메뉴 ---------- */
const toggle = document.querySelector('.nav-toggle');
const nav = document.querySelector('.site-nav');

// ☰ 버튼을 누르면 메뉴를 열거나 닫는다
toggle.addEventListener('click', () => {
  const isOpen = nav.classList.toggle('is-open');
  toggle.setAttribute('aria-expanded', isOpen);
  toggle.setAttribute('aria-label', isOpen ? '메뉴 닫기' : '메뉴 열기');
  toggle.textContent = isOpen ? '✕' : '☰';
});

// 메뉴 닫기
function closeMenu() {
  nav.classList.remove('is-open');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-label', '메뉴 열기');
  toggle.textContent = '☰';
}

// 메뉴 항목을 누르면 해당 섹션으로 이동하면서 메뉴를 닫는다
nav.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', closeMenu);
});

// 키보드 Esc 키로도 닫기
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenu();
});

// 화면을 태블릿 이상으로 넓히면 열려 있던 모바일 메뉴 상태 초기화
window.matchMedia('(min-width: 768px)').addEventListener('change', closeMenu);


/* ---------- 2. Supabase에서 메뉴 불러오기 ---------- */
// 주소와 공개 키는 js/supabase-client.js 에 있음 (index.html에서 먼저 불러옴)
// 보안은 Supabase의 RLS 규칙이 담당: 방문자는 "판매 중인 메뉴 읽기"만 가능

const PAGE_SIZE = 12;        // 한 페이지에 보여줄 메뉴 수

const menuStatus = document.getElementById('menu-status');
const menuGrid = document.getElementById('menu-grid');
const pagination = document.getElementById('menu-pagination');

let menus = [];              // 불러온 전체 메뉴
let currentPage = 1;

// Supabase에서 판매 중인 메뉴를 순서대로 가져오기
async function loadMenus() {
  const url = `${SUPABASE_URL}/rest/v1/menu_items`
    + '?select=id,category,name,description,detail,price,image_url,temperature,size_option,shot_option'
    + '&order=sort_order.asc,id.asc';

  try {
    // 메뉴와 내 찜 목록(로그인한 경우)을 동시에 불러오기
    const [res] = await Promise.all([
      fetch(url, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } }),
      favoriteStore.load(),
    ]);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    menus = await res.json();

    if (menus.length === 0) {
      showStatus('준비 중인 메뉴입니다.');
      return;
    }
    menuStatus.hidden = true;
    renderPage(1);
  } catch (err) {
    console.error('메뉴 불러오기 실패:', err);
    showStatus('메뉴를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
}

function showStatus(text) {
  menuStatus.textContent = text;
  menuStatus.hidden = false;
}

// 메뉴 카드 1개 만들기 (js/menu-card.js)
// 로그인 안 한 사람이 하트를 누르면 로그인 후 다시 메뉴로 돌아옴
function createCard(menu) {
  return createMenuCard(menu, { loginNext: 'index.html#menu' });
}


/* ---------- 3. 페이지 그리기 + 페이지 번호 ---------- */
function renderPage(page) {
  const totalPages = Math.ceil(menus.length / PAGE_SIZE);
  currentPage = Math.min(Math.max(page, 1), totalPages);

  // 이번 페이지에 해당하는 메뉴만 잘라서 카드로 그리기
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageMenus = menus.slice(start, start + PAGE_SIZE);
  menuGrid.replaceChildren(...pageMenus.map(createCard));

  renderPagination(totalPages);
}

function renderPagination(totalPages) {
  // 1페이지뿐이면 번호를 숨김 (.pagination:empty)
  if (totalPages <= 1) {
    pagination.replaceChildren();
    return;
  }

  const buttons = [];
  buttons.push(createPageButton('‹', currentPage - 1, '이전 페이지', currentPage === 1));
  for (let i = 1; i <= totalPages; i++) {
    buttons.push(createPageButton(String(i), i, `${i}페이지`, false, i === currentPage));
  }
  buttons.push(createPageButton('›', currentPage + 1, '다음 페이지', currentPage === totalPages));
  pagination.replaceChildren(...buttons);
}

function createPageButton(label, page, ariaLabel, disabled, isCurrent = false) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'page-btn';
  btn.textContent = label;
  btn.setAttribute('aria-label', ariaLabel);
  btn.disabled = disabled;
  if (isCurrent) btn.setAttribute('aria-current', 'page');

  btn.addEventListener('click', () => {
    renderPage(page);
    // 페이지를 바꾸면 메뉴 제목 위치로 이동 (움직임 최소 원칙: 부드러운 스크롤 없음)
    document.getElementById('menu').scrollIntoView();
  });
  return btn;
}


// 시작: 페이지가 열리면 메뉴 불러오기
loadMenus();
