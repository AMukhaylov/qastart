export type RegistrationValues = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  passwordConfirmation: string;
  consent: boolean;
};

export type RegistrationErrors = Partial<Record<keyof RegistrationValues, string>>;

export function validateRegistration(values: RegistrationValues): RegistrationErrors {
  const errors: RegistrationErrors = {};
  const firstName = values.firstName.trim();
  const lastName = values.lastName.trim();
  const email = values.email.trim();
  const passwordBytes = new TextEncoder().encode(values.password).length;

  if (firstName.length < 2) errors.firstName = "Укажи имя (не короче 2 символов).";
  else if (firstName.length > 60) errors.firstName = "Имя должно быть не длиннее 60 символов.";

  if (lastName.length < 2) errors.lastName = "Укажи фамилию (не короче 2 символов).";
  else if (lastName.length > 60) errors.lastName = "Фамилия должна быть не длиннее 60 символов.";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    errors.email = "Укажи корректный email для восстановления пароля.";
  }

  if (values.password.length < 8) errors.password = "Пароль должен быть не короче 8 символов.";
  else if (passwordBytes > 72)
    errors.password = "Пароль должен занимать не больше 72 байт. Попробуй сделать его короче.";
  if (!values.passwordConfirmation) {
    errors.passwordConfirmation = "Повтори пароль.";
  } else if (values.password !== values.passwordConfirmation) {
    errors.passwordConfirmation = "Пароли не совпадают.";
  }
  if (!values.consent) errors.consent = "Подтверди согласие на обработку персональных данных.";
  return errors;
}
