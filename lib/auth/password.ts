// Regras de senha aplicadas na interface (o Supabase Auth aplica as suas no servidor).
const COMMON = ["12345678", "123456789", "1234567890", "senha123", "password", "qwerty", "guiasaude", "piumhi", "abcdefgh"];

export type PasswordCheck = { ok: boolean; issues: string[] };

export function checkPassword(password: string, email = ""): PasswordCheck {
  const issues: string[] = [];
  if (password.length < 10) issues.push("Use pelo menos 10 caracteres.");
  if (password.length > 72) issues.push("Use no máximo 72 caracteres.");
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/\d/.test(password)) issues.push("Combine letras e números.");
  const lower = password.toLowerCase();
  const local = email.split("@")[0]?.toLowerCase() ?? "";
  if (local.length >= 4 && lower.includes(local)) issues.push("Não use o seu e-mail na senha.");
  if (COMMON.some((word) => lower.includes(word))) issues.push("Evite sequências e palavras óbvias.");
  if (/^(.)\1+$/.test(password)) issues.push("Evite repetir o mesmo caractere.");
  return { ok: issues.length === 0, issues };
}

export function isValidEmail(email: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()) && email.trim().length <= 254;
}
