import { User } from "@supabase/supabase-js";

export interface PasswordValidationResult {
  isValid: boolean;
  checks: {
    minLength: boolean;
    hasUppercase: boolean;
    hasLowercase: boolean;
    hasNumber: boolean;
    hasSpecial: boolean;
  };
  errorMessage: string | null;
}

const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export function validateEmailFormat(rawEmail: string): {
  isValid: boolean;
  normalized: string;
  errorMessage: string | null;
} {
  const normalized = rawEmail.trim();
  if (!normalized) {
    return { isValid: false, normalized, errorMessage: "Email address is required." };
  }
  if (normalized.length > 254 || !STRICT_EMAIL_REGEX.test(normalized)) {
    return {
      isValid: false,
      normalized,
      errorMessage: "Please enter a valid email address (e.g. name@example.com).",
    };
  }
  return { isValid: true, normalized, errorMessage: null };
}

export function validatePasswordStrength(password: string): PasswordValidationResult {
  const checks = {
    minLength: password.length >= 8,
    hasUppercase: /[A-Z]/.test(password),
    hasLowercase: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9\s]/.test(password),
  };

  const isValid =
    checks.minLength &&
    checks.hasUppercase &&
    checks.hasLowercase &&
    checks.hasNumber &&
    checks.hasSpecial;

  let errorMessage: string | null = null;
  if (!isValid) {
    errorMessage =
      "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.";
  }

  return { isValid, checks, errorMessage };
}

/**
 * Checks whether a Supabase Auth user has a genuinely confirmed email.
 * Prevents unverified email/password accounts from entering protected routes
 * even if a Supabase project temporarily issues a session before confirmation.
 */
export function isSupabaseUserEmailVerified(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.email_confirmed_at) return true;

  // OAuth providers (e.g., Google) mark email_verified in metadata when confirmed by provider
  const appMeta = user.app_metadata as Record<string, unknown> | undefined;
  const userMeta = user.user_metadata as Record<string, unknown> | undefined;
  if (appMeta?.provider === "google" && userMeta?.email_verified === true) {
    return true;
  }

  return false;
}
