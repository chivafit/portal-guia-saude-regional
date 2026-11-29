import test from "node:test";
import assert from "node:assert/strict";
import { classifySupabaseKey } from "../../lib/supabase/key-guard.mjs";

const jwt = (payload: Record<string, unknown>) =>
  `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url")}.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.assinatura`;

test("chave publishable é aceita", () => {
  assert.equal(classifySupabaseKey("sb_publishable_BPCzD5obK8Fw_WoNEboPMA_0jT9HF6q"), "publishable");
});

test("JWT anon legado é aceito como anon", () => {
  assert.equal(classifySupabaseKey(jwt({ iss: "supabase", ref: "mzhoocsabzcfrcyuhjoa", role: "anon", iat: 1, exp: 2 })), "anon");
});

test("JWT service_role é recusado em qualquer ordem de campos (sem depender do base64)", () => {
  const orders = [
    { iss: "supabase", ref: "mzhoocsabzcfrcyuhjoa", role: "service_role", iat: 1795791056, exp: 2111367056 },
    { role: "service_role", iss: "supabase" },
    { a: "x", role: "service_role" },
    { ab: "x", role: "service_role" },
  ];
  for (const payload of orders) assert.equal(classifySupabaseKey(jwt(payload)), "privileged");
});

test("JWT sem papel ou com outro papel é recusado", () => {
  assert.equal(classifySupabaseKey(jwt({ iss: "supabase" })), "privileged");
  assert.equal(classifySupabaseKey(jwt({ role: "authenticated" })), "privileged");
});

test("sb_secret é recusada; vazio e lixo são identificados", () => {
  assert.equal(classifySupabaseKey("sb_secret_abc123"), "privileged");
  assert.equal(classifySupabaseKey(""), "empty");
  assert.equal(classifySupabaseKey("qualquer-coisa"), "invalid");
  assert.equal(classifySupabaseKey("a.%%%.c"), "invalid");
});
