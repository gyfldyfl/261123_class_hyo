/* =========================================================
   로그인 화면 동작 (login.html 전용)
   필요: js/supabase-client.js → js/auth-common.js 순서로 먼저 불러오기
   ========================================================= */

const loginForm = document.getElementById('login-form');


/* ---------- 로그인 후 돌아갈 페이지 ---------- */
// 예: 찜하려다 로그인 화면으로 온 경우 login.html?next=index.html%23menu
//     → 로그인 후 다시 메뉴로 돌아감 (next가 없으면 메인 화면)
// 소셜 로그인은 카카오·구글 화면을 다녀오느라 주소의 next가 사라지므로 잠깐 저장해 둠
const NEXT_STORAGE_KEY = 'mellowbean-next';
const ALLOWED_NEXT_PAGES = ['index.html', 'cart.html', 'order.html', 'mypage.html'];

// 우리 사이트의 정해진 페이지만 허용 (다른 사이트로 보내는 속임수 방지)
function readSafeNext(value) {
  if (!value) return null;
  const [page, hash] = value.split('#');
  if (!ALLOWED_NEXT_PAGES.includes(page)) return null;
  if (hash !== undefined && !/^[a-z-]+$/.test(hash)) return null;
  return value;
}

const nextPage = readSafeNext(new URLSearchParams(window.location.search).get('next'));
const isOAuthReturn = /access_token|error/.test(window.location.hash + window.location.search);
try {
  if (nextPage) sessionStorage.setItem(NEXT_STORAGE_KEY, nextPage);
  else if (!isOAuthReturn) sessionStorage.removeItem(NEXT_STORAGE_KEY);   // 예전에 남은 값 지우기
} catch (e) {
  // 저장소를 못 쓰는 환경이면 그냥 넘어감
}

function goNext() {
  let next = nextPage;
  try {
    next = next || readSafeNext(sessionStorage.getItem(NEXT_STORAGE_KEY));
    sessionStorage.removeItem(NEXT_STORAGE_KEY);
  } catch (e) {
    // 무시
  }
  window.location.href = next || 'index.html';
}


/* ---------- 회원가입을 마치고 넘어온 경우 ---------- */
// signup.html 에서 가입 완료 → login.html?joined=1 로 이동해 옴
if (new URLSearchParams(window.location.search).get('joined') === '1') {
  showMessage('회원가입이 완료되었습니다. 로그인해 주세요.', 'success');
  try {
    const joinedEmail = sessionStorage.getItem(JOINED_EMAIL_KEY);
    if (joinedEmail) {
      loginForm.email.value = joinedEmail;   // 가입한 이메일을 미리 채워줌
      loginForm.password.focus();
      sessionStorage.removeItem(JOINED_EMAIL_KEY);
    }
  } catch (e) {
    // 저장소를 못 쓰는 환경이면 그냥 넘어감
  }
}


/* ---------- 로그인 ---------- */
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = loginForm.email.value.trim();
  const password = loginForm.password.value;

  if (!email) return showMessage('이메일을 입력해 주세요.', 'error');
  if (!EMAIL_PATTERN.test(email)) return showMessage('이메일 형식이 올바르지 않습니다.', 'error');
  if (!password) return showMessage('비밀번호를 입력해 주세요.', 'error');

  setBusy(loginForm, true, '로그인 중…');
  try {
    await supabaseAuth.signIn(email, password);
    showMessage('로그인되었습니다. 잠시 후 이동합니다.', 'success');
    // 메시지를 잠깐 보여준 뒤 원래 보던 페이지(없으면 메인 화면)로
    setTimeout(goNext, 1000);
  } catch (error) {
    showMessage(toKoreanError(error), 'error');
    setBusy(loginForm, false);
  }
});


/* ---------- 소셜 로그인 ---------- */
const PROVIDER_NAMES = { kakao: '카카오', google: '구글', apple: 'Apple' };

// 카카오/구글 로그인을 마치고 이 페이지로 돌아온 경우
const oauthResult = supabaseAuth.takeSessionFromUrl();
if (oauthResult?.ok) {
  showMessage('로그인되었습니다. 잠시 후 이동합니다.', 'success');
  setTimeout(goNext, 1000);
} else if (oauthResult) {
  console.error('소셜 로그인 실패:', oauthResult);
  showMessage(
    oauthResult.code === 'access_denied'
      ? '소셜 로그인이 취소되었습니다.'
      : '소셜 로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.',
    'error',
  );
}

document.querySelectorAll('.social-btn').forEach((button) => {
  button.addEventListener('click', async () => {
    const provider = button.dataset.provider;
    const name = PROVIDER_NAMES[provider];

    // 소셜 로그인은 웹 주소(http://...)로 열었을 때만 돌아올 수 있음
    // 파일을 더블클릭해서 연 상태(file://...)에서는 로그인 후 돌아올 주소가 없음
    if (window.location.protocol === 'file:') {
      showMessage('소셜 로그인은 VS Code의 Live Server처럼 웹 주소(http://...)로 사이트를 열어야 사용할 수 있습니다.', 'error');
      return;
    }

    // Supabase에서 해당 소셜 로그인이 켜져 있는지 먼저 확인
    try {
      const enabled = await supabaseAuth.getEnabledProviders();
      if (!enabled[provider]) {
        showMessage(`${name} 로그인이 아직 설정되지 않았습니다. 관리자에게 문의해 주세요.`, 'error');
        return;
      }
    } catch (error) {
      showMessage(toKoreanError(error), 'error');
      return;
    }

    // 로그인 후 이 페이지(login.html)로 돌아오게 함 → 위의 takeSessionFromUrl()이 처리
    const redirectTo = window.location.href.split(/[?#]/)[0];
    supabaseAuth.signInWithOAuth(provider, redirectTo);
  });
});


/* ---------- 아이디 찾기 ---------- */
// 이 사이트는 이메일이 곧 아이디. Supabase는 보안상 이메일 목록 조회를 막아 둠
document.getElementById('find-id').addEventListener('click', () => {
  showMessage('Mellow Bean의 아이디는 가입하신 이메일 주소입니다.', 'success');
});


/* ---------- 비밀번호 찾기 ---------- */
// 로그인 칸에 적힌 이메일로 비밀번호 재설정 메일을 보냄
document.getElementById('find-password').addEventListener('click', async () => {
  const email = loginForm.email.value.trim();
  if (!email || !EMAIL_PATTERN.test(email)) {
    showMessage('이메일 칸에 가입한 이메일을 입력한 뒤 [비밀번호 찾기]를 눌러 주세요.', 'error');
    loginForm.email.focus();
    return;
  }

  try {
    await supabaseAuth.resetPassword(email);
    // 가입 여부를 알려주지 않는 것이 안전 (다른 사람이 가입 여부를 확인하지 못하게)
    showMessage(`${email} 로 가입된 계정이 있다면 비밀번호 재설정 메일을 보냈습니다. 메일함을 확인해 주세요.`, 'success');
  } catch (error) {
    showMessage(toKoreanError(error), 'error');
  }
});
