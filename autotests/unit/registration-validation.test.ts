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

test("requires a valid recovery email", () => {
  assert.ok(validateRegistration({ ...validRegistration, email: "not-an-email" }).email);
});

test("requires a contact and privacy consent", () => {
  const errors = validateRegistration({ ...validRegistration, contact: "", consent: false });
  assert.ok(errors.contact);
  assert.ok(errors.consent);
});
