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


/* ---------- 요청 중에는 버튼을 잠가서 두 번 눌리지 않게 ---------- */
function setBusy(form, busy, busyText) {
  const button = form.querySelector('button[type="submit"]');
  if (!button.dataset.label) button.dataset.label = button.textContent;
  button.disabled = busy;
  button.textContent = busy ? busyText : button.dataset.label;
}
