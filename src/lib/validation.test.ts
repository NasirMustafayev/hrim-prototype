import { describe, expect, it } from "vitest";
import { loginErrors } from "./validation";

describe("loginErrors", () => {
  it("requires both fields when the form is empty", () => {
    expect(loginErrors({ email: "", password: "" })).toEqual({
      email: "auth.emailRequired",
      password: "auth.passwordRequired",
    });
  });

  it("treats a whitespace-only email as empty", () => {
    expect(loginErrors({ email: "   ", password: "secret" })).toEqual({
      email: "auth.emailRequired",
    });
  });

  it("rejects a malformed email but not the password", () => {
    expect(loginErrors({ email: "not-an-email", password: "secret" })).toEqual({
      email: "auth.emailInvalid",
    });
  });

  it("returns no errors for valid input", () => {
    expect(loginErrors({ email: "hr@example.com", password: "secret" })).toEqual({});
  });
});
