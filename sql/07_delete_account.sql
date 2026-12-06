-- =========================================================
-- 07. 회원 탈퇴 기능 만들기  (06번 실행 후 한 번 실행)
-- 사용법: 전체 복사 → Supabase > SQL Editor 에 붙여넣기 → [Run]
-- 성공하면: "Success. No rows returned"
-- 여러 번 실행해도 안전함
--
-- 사이트의 공개 키로는 회원 계정을 지울 수 없어서, 이 함수가 대신 지워 줍니다.
-- 탈퇴하면 그 회원의 찜 목록과 주문 내역도 함께 지워집니다 (on delete cascade).
-- =========================================================

-- 비밀번호 확인에 쓰는 도구 (Supabase에는 보통 이미 켜져 있음)
create extension if not exists pgcrypto with schema extensions;

create or replace function public.delete_my_account(p_password text default null)
returns void
language plpgsql
security definer                  -- 회원 계정 표(auth.users)를 지울 수 있는 권한으로 실행
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_hash    text;
begin
  if v_user_id is null then raise exception 'not_logged_in'; end if;

  -- 이메일로 가입한 회원이면 비밀번호가 맞는지 확인
  -- (구글·카카오로만 가입한 회원은 비밀번호가 없어서 확인 창으로만 확인)
  select encrypted_password into v_hash from auth.users where id = v_user_id;
  if coalesce(v_hash, '') <> '' then
    if p_password is null or extensions.crypt(p_password, v_hash) <> v_hash then
      raise exception 'wrong_password';
    end if;
  end if;

  -- 계정 삭제 → 찜·주문도 자동으로 함께 삭제
  delete from auth.users where id = v_user_id;
end;
$$;

-- 로그인한 회원만 쓸 수 있게
revoke execute on function public.delete_my_account(text) from public, anon;
grant  execute on function public.delete_my_account(text) to authenticated;
