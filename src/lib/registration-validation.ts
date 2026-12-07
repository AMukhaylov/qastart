export type RegistrationContactType = "telegram" | "vk" | "max";

export type RegistrationValues = {
  firstName: string;
  lastName: string;
  email: string;
  contactType: RegistrationContactType;
  contact: string;
  consent: boolean;
};

export type RegistrationErrors = Partial<Record<keyof RegistrationValues, string>>;

export function validateRegistration(values: RegistrationValues): RegistrationErrors {
  const errors: RegistrationErrors = {};
  const firstName = values.firstName.trim();
  const lastName = values.lastName.trim();
  const email = values.email.trim();
  const contact = values.contact.trim();

  if (firstName.length < 2) errors.firstName = "Укажи имя (не короче 2 символов).";
  else if (firstName.length > 60) errors.firstName = "Имя должно быть не длиннее 60 символов.";

  if (lastName.length > 60) errors.lastName = "Фамилия должна быть не длиннее 60 символов.";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    errors.email = "Укажи корректный email для восстановления пароля.";
  }

  if (contact.length < 2) errors.contact = "Укажи контакт, по которому наставник сможет написать.";
  else if (contact.length > 200) errors.contact = "Контакт должен быть не длиннее 200 символов.";
  if (!values.consent) errors.consent = "Подтверди согласие на обработку персональных данных.";
  return errors;
}
