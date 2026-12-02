/* =========================================================
   Mellow Bean 스크립트
   1. 모바일 ☰ 메뉴 열기/닫기
   2. Supabase에서 메뉴 불러오기 → 카드 그리기
   3. 페이지 번호 (한 페이지에 12개)
   ※ 메뉴 사진에 마우스를 올리면 긴 설명이 사진 위에 보임 (터치 기기는 누르면 보임)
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


/* ---------- 우측 상단 Login / Logout ---------- */
// 로그인되어 있으면 Login 대신 Logout을 보여주고, 누르면 로그아웃
const headerLogin = document.getElementById('header-login');
if (supabaseAuth.getSession()) {
  headerLogin.textContent = 'Logout';
  headerLogin.href = '#';
  headerLogin.addEventListener('click', async (e) => {
    e.preventDefault();
    await supabaseAuth.signOut();
    headerLogin.textContent = 'Login';
    window.location.reload();
  });
}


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
    + '?select=id,category,name,description,detail,price,image_url'
    + '&order=sort_order.asc,id.asc';

  try {
    const res = await fetch(url, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } });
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

// 가격 5000 → "5,000"
function formatPrice(price) {
  return Number(price).toLocaleString('ko-KR');
}

// 사진 칸 만들기 (사진이 없으면 연한 배경 + 로고 글씨)
function createThumb(menu) {
  if (menu.image_url) {
    const img = document.createElement('img');
    img.className = 'menu-thumb';
    img.src = menu.image_url;
    img.alt = menu.name;
    img.loading = 'lazy';
    img.width = 400;
    img.height = 400;
    return img;
  }
  const empty = document.createElement('div');
  empty.className = 'menu-thumb menu-thumb--empty';
  empty.setAttribute('aria-hidden', 'true');
  empty.textContent = 'Mellow Bean';
  return empty;
}

// 글자 요소 만들기 (textContent 사용 → 데이터에 HTML이 섞여도 안전)
function createText(tag, className, text) {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text ?? '';
  return el;
}

// 마우스가 없는 기기(휴대폰·태블릿)인지 확인
const isTouch = window.matchMedia('(hover: none)');

// 메뉴 카드 1개 만들기
function createCard(menu) {
  const card = document.createElement('article');
  card.className = 'menu-card';

  // 사진 칸 + 그 위에 겹쳐지는 설명 (긴 설명이 없으면 한 줄 설명을 보여줌)
  const media = document.createElement('div');
  media.className = 'menu-media';
  media.tabIndex = 0;          // 키보드 Tab으로 선택해도 설명이 보이게
  media.append(
    createThumb(menu),
    createText('p', 'menu-overlay', menu.detail || menu.description),
  );

  // 터치 기기: 사진을 누르면 설명 보이기 / 다시 누르면 숨기기
  media.addEventListener('click', () => {
    if (!isTouch.matches) return;
    const wasActive = media.classList.contains('is-active');
    menuGrid.querySelectorAll('.menu-media.is-active')
      .forEach((el) => el.classList.remove('is-active'));
    if (!wasActive) media.classList.add('is-active');
  });

  card.append(
    media,
    createText('p', 'menu-category', menu.category),
    createText('h3', 'menu-name', menu.name),
    createText('p', 'menu-desc', menu.description),
    createText('p', 'menu-price', formatPrice(menu.price)),
  );
  return card;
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
