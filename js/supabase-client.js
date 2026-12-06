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


/* ---------- 응답 읽기 (Auth·데이터 요청 공통) ---------- */
// 성공하면 받은 데이터, 실패하면 { status, code, message } 형태의 오류를 던짐
async function readSupabaseResponse(res) {
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch (e) {
    data = { message: text };
  }

  if (!res.ok) {
    throw {
      status: res.status,
      code: data.error_code || data.error || String(data.code || ''),
      message: data.msg || data.error_description || data.message || '',
    };
  }
  return data;
}


/* ---------- Auth(회원) API 공통 요청 ---------- */
// method: 'POST'(기본) / 'GET' / 'PUT'
async function supabaseAuthRequest(path, body, accessToken, method = 'POST') {
  const headers = { apikey: SUPABASE_PUBLISHABLE_KEY };
  if (method !== 'GET') headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
      method,
      headers,
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
  } catch (networkError) {
    throw { status: 0, code: 'network_error', message: String(networkError) };
  }
  return readSupabaseResponse(res);
}


/* ---------- 데이터(표) API 요청 ---------- */
// 예: supabaseRest('favorites?select=menu_item_id')
//     supabaseRest('favorites', { method: 'POST', body: { menu_item_id: 3 } })
// 로그인한 상태면 로그인 정보를 함께 보냄 → Supabase가 "누구인지" 알고 RLS 규칙을 적용
async function supabaseRest(path, { method = 'GET', body, prefer } = {}) {
  const headers = { apikey: SUPABASE_PUBLISHABLE_KEY };
  const session = await supabaseAuth.getValidSession();
  if (session) headers.Authorization = `Bearer ${session.access_token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;

  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (networkError) {
    throw { status: 0, code: 'network_error', message: String(networkError) };
  }
  return readSupabaseResponse(res);
}

// Supabase에 만들어 둔 함수 부르기 (예: 주문 넣기 place_order)
function supabaseRpc(name, args = {}) {
  return supabaseRest(`rpc/${name}`, { method: 'POST', body: args });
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
    const session = await this.getValidSession();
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

  // 로그인 정보 가져오기 (비동기)
  // 로그인 정보는 1시간 뒤 만료됨 → 만료가 가까우면 refresh_token 으로 새로 받아서 로그인을 이어 줌
  // 로그인 안 했거나 이어 줄 수 없으면 null
  async getValidSession() {
    let session;
    try {
      session = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY));
    } catch (e) {
      return null;
    }
    if (!session?.access_token) return null;

    // 아직 1분 이상 남았으면 그대로 사용
    if (session.expires_at && session.expires_at * 1000 - 60 * 1000 > Date.now()) return session;

    if (!session.refresh_token) {
      this.clearSession();
      return null;
    }

    // 여러 곳에서 동시에 불러도 새로 받는 요청은 한 번만 보냄
    if (!this.refreshing) {
      this.refreshing = supabaseAuthRequest('token?grant_type=refresh_token', {
        refresh_token: session.refresh_token,
      })
        .then((newSession) => {
          this.saveSession(newSession);
          return newSession;
        })
        .catch((error) => {
          // 인터넷이 끊긴 경우는 로그인 정보를 지우지 않음 (다시 연결되면 이어 받기)
          if (error?.code !== 'network_error') this.clearSession();
          return null;
        })
        .finally(() => {
          this.refreshing = null;
        });
    }
    return this.refreshing;
  },

  // 회원 정보 가져오기 (이메일, 이름, 가입일, 로그인 방식 등)
  async getUser() {
    const session = await this.getValidSession();
    if (!session) return null;
    return supabaseAuthRequest('user', null, session.access_token, 'GET');
  },

  // 비밀번호 바꾸기 (로그인한 상태에서)
  async updatePassword(newPassword) {
    const session = await this.getValidSession();
    if (!session) throw { status: 401, code: 'not_logged_in', message: '' };
    return supabaseAuthRequest('user', { password: newPassword }, session.access_token, 'PUT');
  },

  // 저장된 세션 가져오기 (없거나 만료되면 null, 새로 받지는 않음)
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
