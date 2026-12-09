import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Dumbbell,
  KeyRound,
  Lock,
  Mail,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import { getMissingSupabaseMessage, getSupabaseClient } from "@/lib/supabase";
import {
  isSupabaseUserEmailVerified,
  validateEmailFormat,
  validatePasswordStrength,
} from "@/lib/validation";
import { useApp } from "@/context/AppContext";

type AuthMode = "login" | "register" | "verify_pending" | "forgot" | "reset";

export const AuthView: React.FC = () => {
  const {
    supabaseConfigured,
    isRecoveryMode,
    pendingVerificationEmail,
    setPendingVerificationEmail,
    authBannerMessage,
    clearAuthBanner,
    clearRecoveryMode,
  } = useApp();

  const [mode, setMode] = useState<AuthMode>(
    isRecoveryMode
      ? "reset"
      : pendingVerificationEmail
        ? "verify_pending"
        : "login"
  );
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState(pendingVerificationEmail || "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isRecoveryMode) {
      setMode("reset");
    } else if (pendingVerificationEmail) {
      setEmail(pendingVerificationEmail);
      setMode("verify_pending");
    }
  }, [isRecoveryMode, pendingVerificationEmail]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const activeMode: AuthMode = isRecoveryMode ? "reset" : mode;
  const missingEnvText = getMissingSupabaseMessage();
  const passwordStrength = validatePasswordStrength(password);

  const handleResendVerification = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const targetEmail = (pendingVerificationEmail || email).trim();
    const emailCheck = validateEmailFormat(targetEmail);
    if (!emailCheck.isValid) {
      setErrorMsg(emailCheck.errorMessage);
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMsg("Supabase configuration is required before sending verification emails.");
      return;
    }

    if (resendCooldown > 0) return;
    setIsResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: emailCheck.normalized,
        options: {
          emailRedirectTo: window.location.origin,
        },
      });
      if (error) throw error;
      setInfoMsg(
        `Verification email resent to ${emailCheck.normalized}. Check your inbox and spam folder.`
      );
      setResendCooldown(60);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Could not resend verification email. Please wait a moment and try again."
      );
    } finally {
      setIsResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    clearAuthBanner();

    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMsg(
        "Supabase credentials are not configured yet. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to register or sign in."
      );
      return;
    }

    if (activeMode === "forgot") {
      const emailCheck = validateEmailFormat(email);
      if (!emailCheck.isValid) {
        setErrorMsg(emailCheck.errorMessage);
        return;
      }
      setIsLoading(true);
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(
          emailCheck.normalized,
          {
            redirectTo: window.location.origin,
          }
        );
        if (error) throw error;
        setInfoMsg(
          `Password reset instructions sent to ${emailCheck.normalized}.`
        );
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Could not send password reset email."
        );
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (activeMode === "reset") {
      if (!passwordStrength.isValid) {
        setErrorMsg(passwordStrength.errorMessage);
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg("Passwords do not match.");
        return;
      }
      setIsLoading(true);
      try {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        clearRecoveryMode();
        setMode("login");
        setPassword("");
        setConfirmPassword("");
        setInfoMsg("Password updated successfully.");
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to update password."
        );
      } finally {
        setIsLoading(false);
      }
      return;
    }

    const emailCheck = validateEmailFormat(email);
    if (!emailCheck.isValid) {
      setErrorMsg(emailCheck.errorMessage);
      return;
    }

    if (activeMode === "register") {
      if (!displayName.trim()) {
        setErrorMsg("Display name is required.");
        return;
      }
      if (!passwordStrength.isValid) {
        setErrorMsg(passwordStrength.errorMessage);
        return;
      }

      setIsLoading(true);
      try {
        const { data, error } = await supabase.auth.signUp({
          email: emailCheck.normalized,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { display_name: displayName.trim() },
          },
        });
        if (error) throw error;

        // Enforce mandatory verification even if Supabase project auto-issued an unconfirmed session
        if (data.session && !isSupabaseUserEmailVerified(data.session.user)) {
          await supabase.auth.signOut();
        }

        // Supabase returns user with empty identities if email is already registered when email enum protection is on
        if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          setErrorMsg(
            "An account with this email already exists. Please sign in or reset your password."
          );
          setMode("login");
          return;
        }

        setPendingVerificationEmail(emailCheck.normalized);
        setPassword("");
        setMode("verify_pending");
        setInfoMsg(
          `A verification email has been sent to ${emailCheck.normalized}. Verify your email address before signing in.`
        );
        setResendCooldown(60);
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error ? err.message : "Could not register account."
        );
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Login
    if (!password) {
      setErrorMsg("Please enter your password.");
      return;
    }

    setIsLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: emailCheck.normalized,
        password,
      });

      if (error) {
        const msgLower = error.message.toLowerCase();
        if (
          msgLower.includes("email not confirmed") ||
          msgLower.includes("not confirmed")
        ) {
          setPendingVerificationEmail(emailCheck.normalized);
          setMode("verify_pending");
          setErrorMsg(
            "Your email address is not verified yet. Please verify your email or resend the confirmation link below."
          );
          return;
        }
        throw error;
      }

      if (data.user && !isSupabaseUserEmailVerified(data.user)) {
        await supabase.auth.signOut();
        setPendingVerificationEmail(emailCheck.normalized);
        setMode("verify_pending");
        setErrorMsg(
          "Your email must be verified before accessing IronTrack. Check your inbox or resend the verification email."
        );
        return;
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Invalid email or password."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    clearAuthBanner();
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin,
          queryParams: {
            access_type: "offline",
            prompt: "select_account",
          },
        },
      });
      if (error) throw error;
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Google Sign In requires Google OAuth to be enabled in your Supabase Authentication Providers."
      );
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#090B12] flex items-center justify-center p-4 sm:p-6">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="ambient-orb absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#818CF8]/15 blur-3xl" />
        <div className="ambient-orb absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-[#A78BFA]/15 blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="relative z-10 w-full max-w-md space-y-5"
      >
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-gradient text-[#090B12] shadow-accent-glow">
            <Dumbbell className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#F1F5F9]">IronTrack</h1>
            <p className="text-sm text-[#94A3B8]">
              Verified cloud strength tracking, attendance & progression
            </p>
          </div>
        </div>

        {/* Supabase Required Setup Banner */}
        {!supabaseConfigured && (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-amber-200">
                  Supabase Configuration Required
                </p>
                <p className="text-amber-100/80 leading-relaxed">
                  {missingEnvText}. Configure{" "}
                  <code className="rounded bg-black/40 px-1 py-0.5 font-mono text-amber-200">
                    VITE_SUPABASE_URL
                  </code>{" "}
                  and{" "}
                  <code className="rounded bg-black/40 px-1 py-0.5 font-mono text-amber-200">
                    VITE_SUPABASE_ANON_KEY
                  </code>{" "}
                  in <code className="font-mono">.env.local</code> and enable Email Confirmation
                  in your Supabase Auth settings. See{" "}
                  <code className="font-mono">SUPABASE_SETUP.md</code>.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Auth Card */}
        <div className="glass-card rounded-2xl p-6 shadow-glass space-y-5">
          {(activeMode === "login" || activeMode === "register") && (
            <div className="grid grid-cols-2 rounded-xl border border-[#252A38] bg-[#090B12] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`min-h-[40px] rounded-lg text-sm font-semibold transition ${
                  activeMode === "login"
                    ? "bg-brand-gradient text-[#090B12]"
                    : "text-[#94A3B8] hover:text-[#F1F5F9]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`min-h-[40px] rounded-lg text-sm font-semibold transition ${
                  activeMode === "register"
                    ? "bg-brand-gradient text-[#090B12]"
                    : "text-[#94A3B8] hover:text-[#F1F5F9]"
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {authBannerMessage && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              {authBannerMessage}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-[#34D399]/35 bg-[#34D399]/10 px-3.5 py-2.5 text-xs text-[#34D399]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{infoMsg}</span>
            </div>
          )}

          {/* Verify Email Pending Screen */}
          {activeMode === "verify_pending" ? (
            <div className="space-y-5 py-2">
              <div className="flex flex-col items-center text-center space-y-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#818CF8]/40 bg-[#818CF8]/15 text-[#818CF8]">
                  <MailCheck className="h-7 w-7" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-[#F1F5F9]">
                    Verify Your Email Address
                  </h2>
                  <p className="text-xs leading-relaxed text-[#94A3B8]">
                    Mandatory email verification is required before entering IronTrack. Click
                    the confirmation link sent to:
                  </p>
                  <p className="font-mono text-xs font-semibold text-[#F1F5F9]">
                    {pendingVerificationEmail || email}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={isResending || resendCooldown > 0 || !supabaseConfigured}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-brand-gradient px-4 text-sm font-semibold text-[#090B12] transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${isResending ? "animate-spin" : ""}`}
                  />
                  <span>
                    {resendCooldown > 0
                      ? `Resend Verification Email (${resendCooldown}s)`
                      : isResending
                        ? "Sending Email..."
                        : "Resend Verification Email"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPendingVerificationEmail(null);
                    setMode("login");
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-[#252A38] bg-[#090B12] text-xs font-semibold text-[#94A3B8] transition hover:border-[#3B4258] hover:text-[#F1F5F9]"
                >
                  Back to Sign In
                </button>
              </div>
            </div>
          ) : (
            <>
              {activeMode === "forgot" && (
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold text-[#F1F5F9]">
                    Forgot Password
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Enter your verified account email to receive a password reset link.
                  </p>
                </div>
              )}

              {activeMode === "reset" && (
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold text-[#F1F5F9]">
                    Set New Password
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Create a strong password meeting all security requirements.
                  </p>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {activeMode === "register" && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[#94A3B8]">
                      Display Name
                    </label>
                    <div className="relative">
                      <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Alex Mercer"
                        className="min-h-[46px] w-full rounded-xl border border-[#252A38] bg-[#090B12] pl-10 pr-4 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:border-[#818CF8] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {activeMode !== "reset" && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[#94A3B8]">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="athlete@domain.com"
                        autoComplete="email"
                        className="min-h-[46px] w-full rounded-xl border border-[#252A38] bg-[#090B12] pl-10 pr-4 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:border-[#818CF8] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {activeMode !== "forgot" && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-medium text-[#94A3B8]">
                        {activeMode === "reset" ? "New Password" : "Password"}
                      </label>
                      {activeMode === "login" && supabaseConfigured && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode("forgot");
                            setErrorMsg(null);
                            setInfoMsg(null);
                          }}
                          className="py-1 px-1.5 -mr-1.5 text-xs font-medium text-[#818CF8] hover:text-[#A78BFA]"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          activeMode === "login"
                            ? "Enter your password"
                            : "Create a strong password"
                        }
                        autoComplete={
                          activeMode === "login" ? "current-password" : "new-password"
                        }
                        className="min-h-[46px] w-full rounded-xl border border-[#252A38] bg-[#090B12] pl-10 pr-4 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:border-[#818CF8] focus:outline-none"
                      />
                    </div>

                    {(activeMode === "register" || activeMode === "reset") && (
                      <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#252A38] bg-[#090B12]/70 p-2.5 text-[11px]">
                        {[
                          { ok: passwordStrength.checks.minLength, label: "8+ characters" },
                          { ok: passwordStrength.checks.hasUppercase, label: "Uppercase (A-Z)" },
                          { ok: passwordStrength.checks.hasLowercase, label: "Lowercase (a-z)" },
                          { ok: passwordStrength.checks.hasNumber, label: "Number (0-9)" },
                          { ok: passwordStrength.checks.hasSpecial, label: "Special (!@#$...)" },
                        ].map((rule) => (
                          <div
                            key={rule.label}
                            className={`flex items-center gap-1.5 ${
                              rule.ok ? "text-[#34D399]" : "text-[#64748B]"
                            }`}
                          >
                            <Check className="h-3 w-3 shrink-0" />
                            <span>{rule.label}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeMode === "reset" && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[#94A3B8]">
                      Confirm New Password
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat new password"
                        className="min-h-[46px] w-full rounded-xl border border-[#252A38] bg-[#090B12] pl-10 pr-4 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:border-[#818CF8] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoading || !supabaseConfigured}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-gradient px-4 py-2.5 text-sm font-semibold text-[#090B12] shadow-accent-glow transition hover:opacity-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span>
                    {isLoading
                      ? "Please wait..."
                      : activeMode === "login"
                        ? "Sign In"
                        : activeMode === "register"
                          ? "Create Verified Account"
                          : activeMode === "forgot"
                            ? "Send Reset Link"
                            : "Update Password"}
                  </span>
                  {!isLoading && <ArrowRight className="h-4 w-4" />}
                </button>

                {activeMode === "forgot" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="w-full text-center text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9]"
                  >
                    Back to Sign In
                  </button>
                )}
              </form>

              {activeMode !== "forgot" && activeMode !== "reset" && (
                <>
                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-[#252A38]" />
                    <span className="mx-3 shrink text-[11px] uppercase tracking-wider text-[#64748B]">
                      Or
                    </span>
                    <div className="flex-grow border-t border-[#252A38]" />
                  </div>

                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={isLoading || !supabaseConfigured}
                    className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl border border-[#252A38] bg-[#0E121D] px-4 py-2.5 text-sm font-medium text-[#F1F5F9] transition hover:border-[#3B4258] hover:bg-[#191E2E] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#818CF8]" />
                    <span>Continue with Google</span>
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};
