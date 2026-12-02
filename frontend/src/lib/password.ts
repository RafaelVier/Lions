// RN57: senha forte, igual ao PasswordPolicy do backend.
export const STRONG_PASSWORD_HINT =
  'Mínimo de 8 caracteres, com letra maiúscula, minúscula, número e caractere especial.';

export function isStrongPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    password.length <= 72 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}
