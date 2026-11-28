// Mensagens de erro de autenticação em português (sem revelar se uma conta existe).
type AuthLikeError = { code?: string; message?: string; status?: number; name?: string } | null | undefined;

const byCode: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  invalid_grant: "E-mail ou senha incorretos.",
  email_not_confirmed: "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.",
  user_banned: "Esta conta está temporariamente bloqueada. Fale com a administração do Guia Saúde.",
  over_request_rate_limit: "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.",
  over_email_send_rate_limit: "Muitos e-mails enviados em pouco tempo. Aguarde alguns minutos e tente novamente.",
  weak_password: "A senha é fraca. Use pelo menos 10 caracteres, com letras e números.",
  same_password: "A nova senha precisa ser diferente da atual.",
  session_expired: "Sua sessão expirou. Entre novamente.",
  session_not_found: "Sua sessão expirou. Entre novamente.",
  refresh_token_not_found: "Sua sessão expirou. Entre novamente.",
  refresh_token_already_used: "Sua sessão expirou. Entre novamente.",
  otp_expired: "O link expirou ou já foi usado. Solicite um novo.",
  flow_state_expired: "O link expirou. Solicite um novo.",
  flow_state_not_found: "Abra o link no mesmo navegador em que você fez a solicitação, ou solicite um novo.",
  bad_code_verifier: "Abra o link no mesmo navegador em que você fez a solicitação, ou solicite um novo.",
  mfa_verification_failed: "Código inválido. Confira o aplicativo autenticador e tente novamente.",
  mfa_challenge_expired: "O código expirou. Gere um novo no aplicativo autenticador.",
  mfa_factor_not_found: "Autenticação em dois fatores não encontrada. Configure novamente.",
  insufficient_aal: "Esta ação exige a verificação em dois fatores.",
  reauthentication_needed: "Por segurança, entre novamente para concluir esta ação.",
  signup_disabled: "O cadastro é feito apenas por convite.",
  email_address_invalid: "Informe um e-mail válido.",
  validation_failed: "Confira os dados informados.",
};

export function translateAuthError(error: AuthLikeError): string {
  if (!error) return "";
  if (error.code && byCode[error.code]) return byCode[error.code];
  const message = (error.message ?? "").toLowerCase();
  if (message.includes("invalid login credentials")) return byCode.invalid_credentials;
  if (message.includes("email not confirmed")) return byCode.email_not_confirmed;
  if (message.includes("rate limit") || error.status === 429) return byCode.over_request_rate_limit;
  if (message.includes("password should") || message.includes("weak")) return byCode.weak_password;
  if (message.includes("expired") || message.includes("invalid refresh token")) return byCode.session_expired;
  if (message.includes("failed to fetch") || message.includes("network")) return "Sem conexão com o servidor. Verifique sua internet e tente novamente.";
  if (error.code === "42501" || message.includes("permission") || message.includes("sem permissão")) return "Você não tem permissão para esta ação.";
  return "Não foi possível concluir a operação. Tente novamente.";
}
