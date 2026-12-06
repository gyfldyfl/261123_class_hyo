/* =========================================================
   로그인·회원가입 화면 공용 기능
   (login.html, signup.html 에서 supabase-client.js 다음에 불러옴)
   ========================================================= */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 회원가입 완료 후 로그인 화면에 이메일을 미리 채워주기 위한 임시 저장 이름
const JOINED_EMAIL_KEY = 'mellowbean-joined-email';

const messageBox = document.getElementById('auth-message');


/* ---------- 결과 메시지 ---------- */
function showMessage(text, type) {
  messageBox.textContent = text;
  messageBox.className = `auth-message is-${type}`;   // is-success / is-error
  messageBox.hidden = false;
}


/* ---------- Supabase 오류 코드 → 한국어 메시지 ---------- */
function toKoreanError(error) {
  const code = error?.code || '';
  const msg = (error?.message || '').toLowerCase();

  if (code === 'network_error') return '인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
  if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) {
    // Supabase는 보안상 "없는 이메일"과 "틀린 비밀번호"를 구분해 주지 않음
    return '이메일 또는 비밀번호가 틀렸습니다.';
  }
  if (code === 'email_not_confirmed') return '이메일 인증이 아직 안 됐습니다. 받은 메일함에서 인증 링크를 눌러 주세요.';
  if (code === 'user_already_exists' || code === 'email_exists' || msg.includes('already registered')) {
    return '이미 가입된 이메일입니다. 로그인해 주세요.';
  }
  if (code === 'weak_password' || msg.includes('password should be')) return '비밀번호는 6자 이상이어야 합니다.';
  if (code === 'email_address_invalid' || msg.includes('invalid format')) return '이메일 형식이 올바르지 않습니다.';
  if (code === 'email_address_not_authorized') return '이 이메일 주소로는 메일을 보낼 수 없습니다. 관리자에게 문의해 주세요.';
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || error?.status === 429) {
    return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
  }
  if (code === 'signup_disabled') return '지금은 회원가입을 받지 않고 있습니다.';
  if (code === 'user_not_found') return '가입되지 않은 이메일입니다.';
  return '문제가 생겼습니다. 잠시 후 다시 시도해 주세요.';
}


/* ---------- 주문·찜·탈퇴 오류 → 한국어 메시지 ---------- */
// Supabase 함수(place_order 등)가 보낸 오류 이름을 사람이 읽을 수 있는 말로 바꿈
const DATA_ERROR_MESSAGES = {
  not_logged_in: '로그인이 끝났어요. 다시 로그인해 주세요.',
  empty_cart: '주문할 메뉴가 없어요.',
  too_many_items: '한 번에 30가지까지 주문할 수 있어요.',
  invalid_quantity: '수량은 1개부터 20개까지 고를 수 있어요.',
  invalid_pickup: '픽업 시간을 다시 골라 주세요.',
  request_too_long: '요청 사항은 100자까지 쓸 수 있어요.',
  menu_unavailable: '판매가 끝난 메뉴가 있어요. 장바구니를 다시 확인해 주세요.',
  invalid_option: '메뉴 옵션이 바뀌었어요. 장바구니에서 빼고 다시 담아 주세요.',
  cannot_cancel: '이미 만들기 시작한 주문은 취소할 수 없어요. 매장에 연락해 주세요.',
  wrong_password: '비밀번호가 틀렸어요.',
  closed_today: '오늘(월요일)은 쉬는 날이라 주문을 받지 않아요.',
  closed_now: '지금은 주문을 받지 않아요. 주문 가능 시간: 매일 10:00–20:30 (월요일 휴무)',
  pickup_after_close: '마감(21:00) 전에 픽업할 수 있는 시간으로 골라 주세요.',
};

function toKoreanDataError(error) {
  const message = error?.message || '';
  if (DATA_ERROR_MESSAGES[message]) return DATA_ERROR_MESSAGES[message];

  // 로그인 정보가 만료됨
  if (error?.status === 401 || error?.code === 'PGRST301') return DATA_ERROR_MESSAGES.not_logged_in;

  // Supabase에 표나 함수가 아직 없음 → sql 폴더의 05~07번 파일을 실행해야 함
  if (['PGRST202', 'PGRST205', '42P01', '42883'].includes(error?.code)) {
    return '이 기능이 아직 준비되지 않았어요. (관리자: sql 폴더의 05~07번 파일을 Supabase에서 실행해 주세요)';
  }
  return toKoreanError(error);
}


/* ---------- 요청 중에는 버튼을 잠가서 두 번 눌리지 않게 ---------- */
function setBusy(form, busy, busyText) {
  const button = form.querySelector('button[type="submit"]');
  if (!button.dataset.label) button.dataset.label = button.textContent;
  button.disabled = busy;
  button.textContent = busy ? busyText : button.dataset.label;
}
