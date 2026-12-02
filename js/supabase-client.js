/* =========================================================
   Supabase 연결 (공용)
   - Publishable Key(공개 키)만 사용. 사이트에 노출되어도 괜찮은 키입니다.
   - Secret Key(비밀 키)는 절대 이 파일이나 사이트 코드에 넣지 마세요.
   - 라이브러리 없이 fetch로 Supabase API를 직접 호출합니다.
   ========================================================= */

const SUPABASE_URL = 'https://lfqkkfzxtmnbmspqtpbl.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_AlZ95RVj7o2E9ryeJMQ4jw_rKqfSiOm';

// 로그인 정보(세션)를 브라우저에 저장할 때 쓰는 이름
const SESSION_STORAGE_KEY = 'mellowbean-session';


/* ---------- Auth(회원) API 공통 요청 ---------- */
// 실패하면 { status, code, message } 형태의 오류를 던짐
async function supabaseAuthRequest(path, body, accessToken) {
  const headers = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    'Content-Type': 'application/json',
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body ?? {}),
    });
  } catch (networkError) {
    throw { status: 0, code: 'network_error', message: String(networkError) };
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : {};

  if (!res.ok) {
    throw {
      status: res.status,
      code: data.error_code || data.error || String(data.code || ''),
      message: data.msg || data.error_description || data.message || '',
    };
  }
  return data;
}


/* ---------- 회원 기능 모음 ---------- */
const supabaseAuth = {
  // 회원가입
  // profile: 이름·전화번호 같은 추가 정보 → Supabase 회원 정보(user metadata)에 함께 저장
  signUp(email, password, profile = {}) {
    return supabaseAuthRequest('signup', { email, password, data: profile });
  },

  // 로그인 → 성공하면 세션을 브라우저에 저장
  async signIn(email, password) {
    const session = await supabaseAuthRequest('token?grant_type=password', { email, password });
    this.saveSession(session);
    return session;
  },

  // 소셜 로그인 (provider: 'kakao', 'google', 'apple')
  // 카카오/구글/애플 로그인 화면으로 이동 → 로그인 후 redirectTo 주소로 돌아옴
  // 돌아온 주소 끝(#access_token=...)에 로그인 정보가 붙어 있음 → takeSessionFromUrl()로 저장
  signInWithOAuth(provider, redirectTo) {
    const url = `${SUPABASE_URL}/auth/v1/authorize`
      + `?provider=${encodeURIComponent(provider)}`
      + `&redirect_to=${encodeURIComponent(redirectTo)}`;
    window.location.href = url;
  },

  // Supabase에서 켜져 있는 소셜 로그인 목록 확인 (예: { kakao: true, google: false })
  async getEnabledProviders() {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
    });
    if (!res.ok) throw { status: res.status, code: 'settings_failed', message: '' };
    const settings = await res.json();
    return settings.external || {};
  },

  // 소셜 로그인 후 돌아온 주소에서 로그인 정보 꺼내기
  // 성공: 세션 저장 후 { ok: true } / 실패: { ok: false, code, message } / 해당 없음: null
  takeSessionFromUrl() {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    const error = hash.get('error') || query.get('error');

    if (!hash.get('access_token') && !error) return null;

    // 주소창에 남은 로그인 정보 지우기 (뒤로 가기·공유 시 노출 방지)
    history.replaceState(null, '', window.location.pathname);

    if (error) {
      return {
        ok: false,
        code: hash.get('error_code') || query.get('error_code') || error,
        message: hash.get('error_description') || query.get('error_description') || '',
      };
    }

    const expiresIn = Number(hash.get('expires_in')) || 3600;
    this.saveSession({
      access_token: hash.get('access_token'),
      refresh_token: hash.get('refresh_token'),
      token_type: hash.get('token_type'),
      expires_in: expiresIn,
      expires_at: Number(hash.get('expires_at')) || Math.floor(Date.now() / 1000) + expiresIn,
    });
    return { ok: true };
  },

  // 비밀번호 재설정 메일 보내기
  resetPassword(email) {
    return supabaseAuthRequest('recover', { email });
  },

  // 로그아웃 → 서버 세션 종료 + 브라우저에 저장된 세션 삭제
  async signOut() {
    const session = this.getSession();
    if (session?.access_token) {
      try {
        await supabaseAuthRequest('logout', {}, session.access_token);
      } catch (e) {
        // 이미 만료된 세션이어도 브라우저 정보는 지움
      }
    }
    this.clearSession();
  },

  saveSession(session) {
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch (e) {
      // 시크릿 모드 등에서 저장이 막혀도 로그인 자체는 성공으로 처리
    }
  },

  // 저장된 세션 가져오기 (없거나 만료되면 null)
  getSession() {
    try {
      const session = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY));
      if (!session?.expires_at) return null;
      if (session.expires_at * 1000 < Date.now()) return null;  // 만료됨
      return session;
    } catch (e) {
      return null;
    }
  },

  clearSession() {
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch (e) {
      // 무시
    }
  },
};
