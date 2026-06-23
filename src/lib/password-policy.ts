/**
 * Política de senha de usuário do sistema.
 *
 * Fonte única no frontend do comprimento mínimo de senha — espelha
 * `App\Util\Password::MIN_LENGTH` no backend (ez-call-api). Consumida pelos
 * schemas de cadastro de usuário e de auto-edição de perfil, e pelo helpTip
 * dos campos de senha, para que os pontos não divirjam.
 *
 * @module lib/password-policy
 */

/** Comprimento mínimo de senha (válido para cadastro de usuário e perfil próprio). */
export const PASSWORD_MIN_LENGTH = 6;

/** Mensagem de erro padrão (PT-BR) para senha abaixo do mínimo. */
export const PASSWORD_MIN_MESSAGE = `Senha deve ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres`;

/** Texto de ajuda exibido abaixo do campo de senha. */
export const PASSWORD_HINT = `Mínimo de ${PASSWORD_MIN_LENGTH} caracteres`;
