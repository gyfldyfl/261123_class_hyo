/* =========================================================
   여러 페이지에서 같이 쓰는 작은 도구 모음
   (모든 페이지에서 supabase-client.js 다음에 불러옴)
   ========================================================= */


// 가격 5000 → "5,000"
function formatPrice(price) {
  return Number(price).toLocaleString('ko-KR');
}

// 가격 5000 → "5,000원"
function formatWon(price) {
  return `${formatPrice(price)}원`;
}

// 날짜·시간 → "12월 6일 오후 3:20"
function formatDateTime(value) {
  return new Date(value).toLocaleString('ko-KR', {
    month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

// 시간만 → "오후 3:20"
function formatTime(value) {
  return new Date(value).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
}

// 날짜만 → "2026. 12. 6."
function formatDate(value) {
  return new Date(value).toLocaleDateString('ko-KR');
}

// 글자 요소 만들기 (textContent 사용 → 데이터에 HTML이 섞여도 안전)
function createText(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text ?? '';
  return el;
}

// 버튼 만들기
function createButton(className, text, ariaLabel) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  btn.textContent = text;
  if (ariaLabel) btn.setAttribute('aria-label', ariaLabel);
  return btn;
}

// 메뉴 사진 칸 만들기 (사진이 없으면 연한 배경 + 로고 글씨)
function createThumb(name, imageUrl, className = 'menu-thumb') {
  if (imageUrl) {
    const img = document.createElement('img');
    img.className = className;
    img.src = imageUrl;
    img.alt = name;
    img.loading = 'lazy';
    img.width = 400;
    img.height = 400;
    // 사진 파일이 없거나 주소가 틀려서 못 불러오면 → 사진 없는 메뉴처럼 로고 글씨 칸으로 바꿈
    img.addEventListener('error', () => img.replaceWith(createEmptyThumb(className)), { once: true });
    return img;
  }
  return createEmptyThumb(className);
}

// 사진 없는 메뉴 칸: 연한 배경 + "Mellow Bean" 글씨
function createEmptyThumb(className) {
  const empty = document.createElement('div');
  empty.className = `${className} menu-thumb--empty`;
  empty.setAttribute('aria-hidden', 'true');
  empty.textContent = 'Mellow Bean';
  return empty;
}

// 로그인 화면으로 보내기 (로그인 후 지금 페이지로 돌아오게)
// next 예: 'mypage.html', 'index.html#menu'
function goToLogin(next) {
  window.location.href = `login.html?next=${encodeURIComponent(next)}`;
}

// 아래쪽에 잠깐 떴다 사라지는 안내 (예: "장바구니에 담았어요")
// link: { href, text } 를 주면 안내 옆에 링크도 보여줌
let toastTimer = null;
function showToast(text, link) {
  let toast = document.getElementById('toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.append(toast);
  }

  const parts = [createText('span', '', text)];
  if (link) {
    const a = createText('a', 'toast-link', link.text);
    a.href = link.href;
    parts.push(a);
  }
  toast.replaceChildren(...parts);
  toast.hidden = false;

  // 3초 뒤 사라짐 (움직임 최소 원칙: 효과 없이 바로 숨김)
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3000);
}
