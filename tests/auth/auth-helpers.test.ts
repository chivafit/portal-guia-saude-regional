// Testes das regras de autenticação executadas no navegador (etapa 8).
// A autorização real fica no banco (RLS + funções authz); estes testes cobrem
// redirecionamento seguro, mensagens, senha, limite de tentativas e leitura dos links.
import test from "node:test";
import assert from "node:assert/strict";
import { safeNext, homeFor } from "../../lib/auth/redirect";
import { checkPassword, isValidEmail } from "../../lib/auth/password";
import { waitMs, recordFailure, clearFailures, type ThrottleStorage } from "../../lib/auth/throttle";
import { translateAuthError } from "../../lib/auth/messages";
import { can, isExternal, isStaff, normalizeAccess, parseAuthRedirect } from "../../lib/auth/access";

test("safeNext aceita apenas caminhos internos", () => {
  assert.equal(safeNext("/painel/"), "/painel/");
  assert.equal(safeNext("%2Fadmin%2F%3Fx%3D1"), "/admin/?x=1");
  for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "/javascript:alert(1)", "evil", "%2F%2Fevil.com", "/login/", "/recuperar-senha/", "/redefinir-senha/?a", "/confirmar-email", "%E0%A4%A", "/a\u0000b"]) {
    assert.equal(safeNext(bad), "/minha-conta/", bad);
  }
  assert.equal(safeNext(null, "/x/"), "/x/");
});

test("homeFor escolhe o destino pelo tipo de acesso", () => {
  assert.equal(homeFor(null), "/minha-conta/");
  assert.equal(homeFor({ roles: [{ staff: true }] }), "/admin/");
  assert.equal(homeFor({ roles: [{ staff: false }], professionals: [{}] }), "/painel/");
  assert.equal(homeFor({ roles: [] }), "/minha-conta/");
});

test("checkPassword exige senha forte", () => {
  assert.equal(checkPassword("curta1").ok, false);
  assert.equal(checkPassword("somenteletras").ok, false);
  assert.equal(checkPassword("12345678901").ok, false);
  assert.equal(checkPassword("guiasaude2026x").ok, false);
  assert.equal(checkPassword("mariasilva99x", "mariasilva@exemplo.com").ok, false);
  assert.equal(checkPassword("a".repeat(73) + "1").ok, false);
  assert.equal(checkPassword("Ipe-amarelo-42-serra").ok, true);
});

test("isValidEmail", () => {
  assert.equal(isValidEmail("pessoa@exemplo.com.br"), true);
  assert.equal(isValidEmail(" pessoa@exemplo.com "), true);
  for (const bad of ["", "pessoa", "pessoa@", "a b@c.d", "@x.com"]) assert.equal(isValidEmail(bad), false, bad);
});

function memory(): ThrottleStorage {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

test("throttle libera 5 tentativas e depois espera crescente", () => {
  const storage = memory();
  const t0 = 1_000_000_000;
  for (let i = 0; i < 4; i++) recordFailure(storage, "a@b.c", t0 + i);
  assert.equal(waitMs(storage, "a@b.c", t0 + 10), 0);
  recordFailure(storage, "a@b.c", t0 + 5);
  assert.ok(waitMs(storage, "a@b.c", t0 + 5) > 29_000);
  recordFailure(storage, "a@b.c", t0 + 6);
  assert.ok(waitMs(storage, "a@b.c", t0 + 6) > 59_000);
  assert.equal(waitMs(storage, "a@b.c", t0 + 16 * 60 * 1000), 0, "janela de 15 min expira");
  assert.equal(waitMs(storage, "outra@b.c", t0 + 6), 0, "separado por e-mail");
  clearFailures(storage, "a@b.c");
  assert.equal(waitMs(storage, "a@b.c", t0 + 7), 0);
  storage.setItem("gs-throttle:x", "{corrompido");
  assert.equal(waitMs(storage, "x"), 0);
});

test("translateAuthError responde em português sem revelar contas", () => {
  assert.equal(translateAuthError({ code: "invalid_credentials" }), "E-mail ou senha incorretos.");
  assert.equal(translateAuthError({ message: "Invalid login credentials" }), "E-mail ou senha incorretos.");
  assert.match(translateAuthError({ status: 429, message: "x" }), /Muitas tentativas/);
  assert.match(translateAuthError({ code: "otp_expired" }), /expirou/);
  assert.match(translateAuthError({ code: "42501", message: "denied" }), /permissão/);
  assert.match(translateAuthError({ message: "Failed to fetch" }), /conexão/);
  assert.equal(translateAuthError(null), "");
  assert.doesNotMatch(translateAuthError({ message: "User not found" }), /not found|não encontrad/i);
});

test("normalizeAccess e verificações de permissão", () => {
  const empty = normalizeAccess(null);
  assert.equal(empty.authenticated, false);
  assert.equal(can(empty, "users.invite"), false);
  const editor = normalizeAccess({ authenticated: true, status: "active", roles: [{ role: "editor", label: "Editor", staff: true, city_id: null }], permissions: ["content.manage"] });
  assert.equal(can(editor, "content.manage"), true);
  assert.equal(can(editor, "content.publish"), false);
  assert.equal(isStaff(editor), true);
  assert.equal(isExternal(editor), false);
  const suspended = normalizeAccess({ ...editor, status: "suspended" });
  assert.equal(can(suspended, "content.manage"), false);
  assert.equal(isStaff(suspended), false);
  const pro = normalizeAccess({ authenticated: true, status: "active", roles: "lixo", professionals: [{ id: "1", name: "X" }] });
  assert.deepEqual(pro.roles, []);
  assert.equal(isExternal(pro), true);
});

test("parseAuthRedirect lê código PKCE, token_hash e erros", () => {
  assert.equal(parseAuthRedirect("?code=abc", "").code, "abc");
  const otp = parseAuthRedirect("?token_hash=h1&type=invite", "");
  assert.equal(otp.tokenHash, "h1");
  assert.equal(otp.type, "invite");
  const implicit = parseAuthRedirect("", "#access_token=a&refresh_token=r&type=recovery");
  assert.equal(implicit.accessToken, "a");
  assert.equal(implicit.refreshToken, "r");
  assert.equal(implicit.type, "recovery");
  const err = parseAuthRedirect("?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid", "");
  assert.equal(err.errorCode, "otp_expired");
  assert.equal(err.error, "Email link is invalid");
  assert.equal(parseAuthRedirect("?access_token=x", "").accessToken, undefined, "tokens só pelo fragmento");
});
