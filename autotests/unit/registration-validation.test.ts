import assert from "node:assert/strict";
import test from "node:test";
import {
  validateRegistration,
  type RegistrationValues,
} from "../../src/lib/registration-validation.ts";

const validRegistration: RegistrationValues = {
  firstName: "Анна",
  lastName: "Иванова",
  email: "anna@example.com",
  password: "secure-pass-123",
  passwordConfirmation: "secure-pass-123",
  consent: true,
};

test("accepts a complete registration", () => {
  assert.deepEqual(validateRegistration(validRegistration), {});
});

test("requires a first name", () => {
  assert.ok(validateRegistration({ ...validRegistration, firstName: " " }).firstName);
});

test("requires a valid recovery email", () => {
  assert.ok(validateRegistration({ ...validRegistration, email: "not-an-email" }).email);
});

test("requires a password confirmation and privacy consent", () => {
  const errors = validateRegistration({
    ...validRegistration,
    passwordConfirmation: "",
    consent: false,
  });
  assert.ok(errors.passwordConfirmation);
  assert.ok(errors.consent);
});
