"use client";

import type { User } from "@supabase/supabase-js";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";

type AuthMode = "login" | "signup";

export default function LoginPage() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const router = useRouter();
  const isBusy = submitting || resetting;

  // Redirect already authenticated users
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active && data.session) {
        router.replace("/welcome");
      }
    });
    return () => {
      active = false;
    };
  }, [router]);

  // Upsert profile safely without blocking login on non-critical errors
  async function upsertProfile(user: User | null, providedName?: string) {
    if (!user) return;
    const { error } = await supabase.from("profiles").upsert({
      id: user.id,
      email: user.email,
      full_name:
        providedName?.trim() ||
        user.user_metadata?.full_name ||
        user.email,
    });
    if (error) {
      console.error("Profile upsert error:", error.message);
    }
  }

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setMessage(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isBusy) return;

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setMessage({
        type: "error",
        text: "Please enter your email and password.",
      });
      return;
    }

    if (mode === "signup" && password.length < 6) {
      setMessage({
        type: "error",
        text: "Password must be at least 6 characters long.",
      });
      return;
    }

    setSubmitting(true);
    setMessage(null);

    try {
      if (mode === "login") {
        const { error: loginError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (loginError) {
          setMessage({ type: "error", text: loginError.message });
          return;
        }

        const { data: userData, error: userError } =
          await supabase.auth.getUser();
        if (userError || !userData.user) {
          setMessage({
            type: "error",
            text: "Failed to retrieve user info. Please try again.",
          });
          return;
        }

        await upsertProfile(userData.user);
        router.replace("/welcome");
      } else {
        const cleanName = fullName.trim();
        const { data: signupData, error: signupError } =
          await supabase.auth.signUp({
            email: cleanEmail,
            password,
            options: {
              data: cleanName ? { full_name: cleanName } : undefined,
            },
          });

        if (signupError) {
          setMessage({ type: "error", text: signupError.message });
          return;
        }

        // If email confirmation is enabled in Supabase, session will be null
        if (!signupData.session) {
          setMessage({
            type: "success",
            text: "Account created! Please check your email to confirm your account before logging in.",
          });
          setMode("login");
          setPassword("");
          return;
        }

        await upsertProfile(signupData.user, cleanName);
        router.replace("/welcome");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPassword() {
    if (isBusy) return;
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setMessage({
        type: "error",
        text: "Enter your email address first so we can send a reset link.",
      });
      return;
    }

    setResetting(true);
    setMessage(null);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) {
        setMessage({ type: "error", text: error.message });
        return;
      }
      setMessage({
        type: "success",
        text: "Password reset link sent! Please check your inbox.",
      });
    } finally {
      setResetting(false);
    }
  }

  return (
    <main className="relative min-h-[100dvh] flex items-center justify-center bg-[#090d16] overflow-hidden px-4 py-8 text-slate-100 selection:bg-amber-500 selection:text-slate-950">
      {/* 2x2 Background Photo Grid */}
      <div
        className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-0 pointer-events-none"
        aria-hidden="true"
      >
        <img src="/1.png" alt="" className="w-full h-full object-cover opacity-30" />
        <img src="/2.png" alt="" className="w-full h-full object-cover opacity-30" />
        <img src="/3.png" alt="" className="w-full h-full object-cover opacity-30" />
        <img src="/4.png" alt="" className="w-full h-full object-cover opacity-30" />
      </div>

      {/* Festive Midnight / Crimson / Emerald Gradient Overlay */}
      <div
        className="absolute inset-0 bg-gradient-to-b from-[#090d16]/80 via-[#150c18]/85 to-[#070b12]/92 pointer-events-none"
        aria-hidden="true"
      />

      {/* Warm Ambient Glows */}
      <div
        className="absolute -top-24 left-1/2 -translate-x-1/2 w-[460px] h-[220px] rounded-full bg-amber-500/15 blur-[110px] pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="absolute bottom-0 right-0 w-[300px] h-[300px] rounded-full bg-emerald-600/10 blur-[120px] pointer-events-none"
        aria-hidden="true"
      />

      {/* Top Logo */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-10 rounded-2xl bg-slate-950/80 border border-amber-400/30 p-2 backdrop-blur-md shadow-[0_8px_25px_rgba(0,0,0,0.5)]">
        <img
          src="/logo.png"
          alt="LCOC Praise Team logo"
          className="w-11 h-11 sm:w-14 sm:h-14 object-contain"
        />
      </div>

      {/* Glassmorphism Login Card */}
      <section className="relative z-10 w-full max-w-md rounded-3xl bg-slate-900/88 border border-amber-400/25 backdrop-blur-xl shadow-[0_15px_50px_rgba(0,0,0,0.65)] p-6 sm:p-8">
        <div className="text-center mb-6">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-400/30 mb-3">
            <span>🎄</span>
            <span>Lambac Praise Team</span>
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-amber-200 via-white to-amber-300 bg-clip-text text-transparent">
            {mode === "login" ? "Welcome Back" : "Join the Team"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300/80 mt-1.5">
            {mode === "login"
              ? "Sign in to access worship setlists, chords, and schedules."
              : "Create your account to view setlists and manage availability."}
          </p>
        </div>

        {/* Mode Switch Tabs */}
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950/70 border border-white/10 mb-5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            onClick={() => switchMode("login")}
            disabled={isBusy}
            className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition cursor-pointer ${
              mode === "login"
                ? "bg-amber-500/20 text-amber-200 border border-amber-400/40 shadow-sm"
                : "text-slate-400 hover:text-slate-200 border border-transparent"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "signup"}
            onClick={() => switchMode("signup")}
            disabled={isBusy}
            className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition cursor-pointer ${
              mode === "signup"
                ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 shadow-sm"
                : "text-slate-400 hover:text-slate-200 border border-transparent"
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {mode === "signup" && (
            <div>
              <label
                htmlFor="full-name"
                className="block text-xs font-medium text-amber-200/85 mb-1.5"
              >
                Full Name
              </label>
              <input
                id="full-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setMessage(null);
                }}
                placeholder="e.g. Juan Dela Cruz"
                className="w-full px-4 py-3 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="email"
              className="block text-xs font-medium text-amber-200/85 mb-1.5"
            >
              Email Address
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setMessage(null);
              }}
              placeholder="name@example.com"
              className="w-full px-4 py-3 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="password"
                className="block text-xs font-medium text-amber-200/85"
              >
                Password
              </label>
              {mode === "login" && (
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={isBusy}
                  className="text-xs text-amber-300/80 hover:text-amber-200 transition cursor-pointer disabled:opacity-50"
                >
                  {resetting ? "Sending..." : "Forgot password?"}
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setMessage(null);
                }}
                placeholder={
                  mode === "login"
                    ? "Enter your password"
                    : "At least 6 characters"
                }
                className="w-full pl-4 pr-11 py-3 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-amber-200 transition cursor-pointer"
              >
                {showPassword ? (
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.8}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3 3l18 18M10.584 10.587A2 2 0 0013.414 13.4M9.88 4.24A10.45 10.45 0 0112 4c4.478 0 8.268 2.943 9.543 7a10.48 10.48 0 01-4.132 5.411M6.228 6.228A10.45 10.45 0 002.457 11c1.275 4.057 5.065 7 9.543 7 1.44 0 2.815-.29 4.063-.814"
                    />
                  </svg>
                ) : (
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.8}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isBusy}
            className={`w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm sm:text-base font-semibold text-white transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shadow-lg ${
              mode === "login"
                ? "bg-gradient-to-r from-red-600 via-amber-600 to-amber-500 hover:brightness-110 shadow-amber-950/40"
                : "bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 shadow-emerald-950/40"
            }`}
          >
            {submitting && (
              <svg
                className="w-4 h-4 animate-spin"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                />
              </svg>
            )}
            <span>
              {mode === "login"
                ? submitting
                  ? "Signing in..."
                  : "Sign In"
                : submitting
                  ? "Creating account..."
                  : "Create Account"}
            </span>
          </button>

          {message && (
            <div
              role="alert"
              aria-live="polite"
              className={`mt-4 flex items-start gap-2.5 text-xs sm:text-sm px-4 py-3 rounded-xl border ${
                message.type === "success"
                  ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/35"
                  : "bg-rose-500/15 text-rose-200 border-rose-400/35"
              }`}
            >
              <span className="mt-0.5 shrink-0" aria-hidden="true">
                {message.type === "success" ? "✓" : "!"}
              </span>
              <span>{message.text}</span>
            </div>
          )}
        </form>
      </section>
    </main>
  );
}