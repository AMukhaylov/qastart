export type RegistrationValues = {
  firstName: string;
  email: string;
  password: string;
  consent: boolean;
};

export type RegistrationErrors = Partial<Record<keyof RegistrationValues, string>>;

export function validateRegistration(values: RegistrationValues): RegistrationErrors {
  const errors: RegistrationErrors = {};
  const firstName = values.firstName.trim();
  const email = values.email.trim();
  const passwordBytes = new TextEncoder().encode(values.password).length;

  if (firstName.length < 2) errors.firstName = "Укажи имя (не короче 2 символов).";
  else if (firstName.length > 60) errors.firstName = "Имя должно быть не длиннее 60 символов.";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    errors.email = "Укажи корректный email для восстановления пароля.";
  }

  if (values.password.length < 8) errors.password = "Пароль должен быть не короче 8 символов.";
  else if (passwordBytes > 72)
    errors.password = "Пароль должен занимать не больше 72 байт. Попробуй сделать его короче.";
  if (!values.consent) errors.consent = "Подтверди согласие на обработку персональных данных.";
  return errors;
}
