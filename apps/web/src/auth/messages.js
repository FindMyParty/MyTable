// Supabase Auth error codes → what to tell the person.
const MESSAGES = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  email_not_confirmed: 'Confirme seu e-mail antes de entrar. Procure a mensagem do MyTable na sua caixa de entrada.',
  user_already_exists: 'Já existe uma conta com este e-mail. Tente entrar.',
  weak_password: 'Escolha uma senha mais forte, com pelo menos 8 caracteres.',
  same_password: 'A nova senha precisa ser diferente da atual.',
  over_email_send_rate_limit: 'Muitos e-mails enviados. Aguarde alguns minutos e tente de novo.',
  over_request_rate_limit: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
  signup_disabled: 'Novos cadastros estão fechados no momento.',
  email_address_invalid: 'Este endereço de e-mail não é válido.',
  email_address_not_authorized: 'O envio de e-mails ainda não foi configurado para este site.',
  otp_expired: 'Este link expirou ou já foi usado. Peça um novo.',
};

export function authMessage(error) {
  if (error?.name === 'AuthRetryableFetchError') return 'Sem conexão com o servidor. Verifique sua internet.';
  return MESSAGES[error?.code] || 'Não foi possível concluir. Tente de novo em instantes.';
}
