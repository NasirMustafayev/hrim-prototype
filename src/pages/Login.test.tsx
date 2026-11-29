import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Login from "./Login";

const mutate = vi.fn();

vi.mock("@/hooks/use-api-query", () => ({
  useLogin: () => ({ mutate, isPending: false }),
}));
vi.mock("@/auth/AuthProvider", () => ({
  useAuth: () => ({ signIn: vi.fn(), isAuthenticated: false }),
}));
vi.mock("@/theme/ThemeProvider", () => ({
  useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }),
}));
vi.mock("@/components/LanguageSwitcher", () => ({ LanguageSwitcher: () => null }));
vi.mock("@/components/TurnstileWidget", () => ({ TurnstileWidget: () => null }));

const setup = () =>
  render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>
  );

beforeEach(() => mutate.mockClear());

describe("Login form", () => {
  it("shows an error under each empty field and does not submit", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Enter your email address.")).toBeInTheDocument();
    expect(screen.getByText("Enter your password.")).toBeInTheDocument();
    expect(mutate).not.toHaveBeenCalled();
  });

  it("flags a malformed email and marks the field invalid for screen readers", async () => {
    setup();
    await userEvent.type(screen.getByLabelText("Email"), "not-an-email");
    await userEvent.type(screen.getByLabelText("Password"), "secret");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByText("Enter your password.")).not.toBeInTheDocument();
    expect(mutate).not.toHaveBeenCalled();
  });

  it("submits valid credentials", async () => {
    setup();
    await userEvent.type(screen.getByLabelText("Email"), "hr@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "secret");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(mutate).toHaveBeenCalledWith({
      email: "hr@example.com",
      password: "secret",
      turnstileToken: undefined,
    });
  });
});
