export type RegistrationContactType = "telegram" | "vk" | "max" | "email";

export type RegistrationValues = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmation: string;
  contactType: RegistrationContactType;
  contact: string;
  consent: boolean;
};

export type RegistrationErrors = Partial<Record<keyof RegistrationValues, string>>;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRegistration(values: RegistrationValues): RegistrationErrors {
  const errors: RegistrationErrors = {};
  const firstName = values.firstName.trim();
  const lastName = values.lastName.trim();
  const email = values.email.trim();
  const contact = values.contact.trim();

  if (firstName.length < 2) errors.firstName = "Укажи имя (не короче 2 символов).";
  else if (firstName.length > 60) errors.firstName = "Имя должно быть не длиннее 60 символов.";

  if (lastName.length > 60) errors.lastName = "Фамилия должна быть не длиннее 60 символов.";

  if (!emailPattern.test(email) || email.length > 254) {
    errors.email = "Проверь адрес электронной почты.";
  }

  if (values.password.length < 10)
    errors.password = "Пароль должен содержать не менее 10 символов.";
  else if (values.password.length > 128)
    errors.password = "Пароль должен быть не длиннее 128 символов.";

  if (values.confirmation !== values.password) errors.confirmation = "Пароли не совпадают.";

  if (contact.length < 2) errors.contact = "Укажи контакт, по которому наставник сможет написать.";
  else if (contact.length > 200) errors.contact = "Контакт должен быть не длиннее 200 символов.";
  else if (
    values.contactType === "email" &&
    (!emailPattern.test(contact) || contact.length > 254)
  ) {
    errors.contact = "Проверь адрес электронной почты для связи.";
  }

  if (!values.consent) errors.consent = "Подтверди согласие на обработку персональных данных.";
  return errors;
}
