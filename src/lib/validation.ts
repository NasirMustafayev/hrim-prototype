import { z } from "zod";

/**
 * Sign-in form rules. Messages are i18n keys, not text, so the form can show
 * them in the user's language.
 */
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "auth.emailRequired")
    .email("auth.emailInvalid"),
  password: z.string().min(1, "auth.passwordRequired"),
});

export type LoginValues = z.infer<typeof loginSchema>;

/** Map a failed parse to one i18n key per field, ignoring fields that passed. */
export function loginErrors(values: unknown): Partial<Record<keyof LoginValues, string>> {
  const result = loginSchema.safeParse(values);
  if (result.success) return {};
  const errors: Partial<Record<keyof LoginValues, string>> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as keyof LoginValues;
    if (!errors[field]) errors[field] = issue.message;
  }
  return errors;
}
