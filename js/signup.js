/* =========================================================
   회원가입 화면 동작 (signup.html 전용)
   필요: js/supabase-client.js → js/auth-common.js 순서로 먼저 불러오기

   흐름: 정보 입력 → [가입하기] → Supabase에 회원 생성
         → "가입 완료" 메시지 → 로그인 화면(login.html?joined=1)으로 이동
   ========================================================= */

const signupForm = document.getElementById('signup-form');

// 전화번호: 숫자와 하이픈만, 9~11자리 숫자 (예: 010-1234-5678, 0212345678)
const PHONE_PATTERN = /^0\d{1,2}-?\d{3,4}-?\d{4}$/;


/* ---------- 입력값 검사 (Supabase에 보내기 전에 먼저 확인) ---------- */
function validateSignup({ name, email, password, passwordConfirm, phone }) {
  if (!name) return ['name', '이름을 입력해 주세요.'];
  if (!email) return ['email', '이메일을 입력해 주세요.'];
  if (!EMAIL_PATTERN.test(email)) return ['email', '이메일 형식이 올바르지 않습니다.'];
  if (password.length < 6) return ['password', '비밀번호는 6자 이상이어야 합니다.'];
  if (password !== passwordConfirm) return ['passwordConfirm', '비밀번호 확인이 일치하지 않습니다.'];
  if (phone && !PHONE_PATTERN.test(phone)) return ['phone', '전화번호 형식이 올바르지 않습니다. (예: 010-1234-5678)'];
  return null;
}


/* ---------- 가입하기 ---------- */
signupForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const values = {
    name: signupForm.name.value.trim(),
    email: signupForm.email.value.trim(),
    password: signupForm.password.value,
    passwordConfirm: signupForm.passwordConfirm.value,
    phone: signupForm.phone.value.trim(),
  };

  const invalid = validateSignup(values);
  if (invalid) {
    const [field, message] = invalid;
    showMessage(message, 'error');
    signupForm[field].focus();
    return;
  }

  setBusy(signupForm, true, '가입 중…');
  try {
    // Supabase로 전송: 이메일·비밀번호 + 추가 정보(이름, 전화번호)
    const result = await supabaseAuth.signUp(values.email, values.password, {
      name: values.name,
      phone: values.phone || null,
    });

    // 이미 가입된 이메일이면 Supabase가 오류 대신 "identities가 빈 사용자"를 돌려주는 경우가 있음
    const identities = result.identities ?? result.user?.identities;
    if (Array.isArray(identities) && identities.length === 0) {
      showMessage('이미 가입된 이메일입니다. 로그인해 주세요.', 'error');
      setBusy(signupForm, false);
      return;
    }

    // 가입과 동시에 받은 로그인 상태는 끊고, 로그인 화면에서 직접 로그인하게 함
    if (result.access_token) {
      try {
        await supabaseAuthRequest('logout', {}, result.access_token);
      } catch (logoutError) {
        // 실패해도 가입은 완료된 상태이므로 계속 진행
      }
    }

    // 로그인 화면에 이메일을 미리 채워주기 위해 잠깐 저장
    try {
      sessionStorage.setItem(JOINED_EMAIL_KEY, values.email);
    } catch (storageError) {
      // 저장소를 못 쓰는 환경이면 그냥 넘어감
    }

    showMessage(`${values.name}님, 회원가입이 완료되었습니다. 로그인 화면으로 이동합니다.`, 'success');
    signupForm.reset();
    setTimeout(() => { window.location.href = 'login.html?joined=1'; }, 1500);
  } catch (error) {
    showMessage(toKoreanError(error), 'error');
    setBusy(signupForm, false);
  }
});
