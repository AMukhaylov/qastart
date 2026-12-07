import assert from "node:assert/strict";
import test from "node:test";
import {
  validateRegistration,
  type RegistrationValues,
} from "../../src/lib/registration-validation.ts";

const validRegistration: RegistrationValues = {
  firstName: "Анна",
  lastName: "",
  email: "anna@example.com",
  password: "secure-password",
  confirmation: "secure-password",
  contactType: "max",
  contact: "+79990000000",
  consent: true,
};

test("accepts registration with optional surname and MAX contact", () => {
  assert.deepEqual(validateRegistration(validRegistration), {});
});

test("requires a first name", () => {
  assert.ok(validateRegistration({ ...validRegistration, firstName: " " }).firstName);
});

test("rejects malformed registration email", () => {
  assert.ok(validateRegistration({ ...validRegistration, email: "not-an-email" }).email);
});

test("requires matching passwords", () => {
  assert.equal(
    validateRegistration({ ...validRegistration, confirmation: "different-password" }).confirmation,
    "Пароли не совпадают.",
  );
});

test("requires a sufficiently long password", () => {
  assert.ok(
    validateRegistration({ ...validRegistration, password: "short", confirmation: "short" })
      .password,
  );
});

test("requires a contact and privacy consent", () => {
  const errors = validateRegistration({ ...validRegistration, contact: "", consent: false });
  assert.ok(errors.contact);
  assert.ok(errors.consent);
});

test("validates email when it is selected as the contact method", () => {
  assert.ok(
    validateRegistration({ ...validRegistration, contactType: "email", contact: "invalid" })
      .contact,
  );
});
