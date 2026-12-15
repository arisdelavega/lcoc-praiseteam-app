"use client";

import { supabase } from "../../lib/supabaseClient";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [signingUp, setSigningUp] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const router = useRouter();

  const isBusy = loggingIn || signingUp;

  // Upsert profile for any user
  async function upsertProfile(user: any) {
    if (!user) return;

    await supabase.from("profiles").upsert({
      id: user.id,
      email: user.email,
      full_name: user.user_metadata?.full_name || user.email,
    });
  }

  // Login handler
  async function handleLogin() {
    if (isBusy) return;
    if (!email.trim() || !password) {
      setMessage({ type: "error", text: "Please enter your email and password." });
      return;
    }

    setLoggingIn(true);
    setMessage(null);

    try {
      const { error: loginError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (loginError) {
        setMessage({ type: "error", text: loginError.message });
        return;
      }

      // Always fetch current user after login
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        setMessage({ type: "error", text: "Failed to retrieve user info." });
        return;
      }

      await upsertProfile(userData.user);
      router.push("/welcome");
    } finally {
      setLoggingIn(false);
    }
  }

  // Signup handler
  async function handleSignup() {
    if (isBusy) return;
    if (!email.trim() || !password) {
      setMessage({ type: "error", text: "Please enter an email and password to sign up." });
      return;
    }

    setSigningUp(true);
    setMessage(null);

    try {
      const { data: signupData, error: signupError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });

      if (signupError) {
        setMessage({ type: "error", text: signupError.message });
        return;
      }

      await upsertProfile(signupData.user);
      router.push("/welcome");
    } finally {
      setSigningUp(false);
    }
  }

  return (
    <div className="relative min-h-[100dvh] flex items-center justify-center bg-[#090d16] overflow-hidden px-4 py-8 text-slate-100 selection:bg-amber-500 selection:text-slate-950">
      {/* 2x2 Background Photo Grid */}
      <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-0 pointer-events-none">
        <img src="/1.png" alt="bg1" className="w-full h-full object-cover opacity-30" />
        <img src="/2.png" alt="bg2" className="w-full h-full object-cover opacity-30" />
        <img src="/3.png" alt="bg3" className="w-full h-full object-cover opacity-30" />
        <img src="/4.png" alt="bg4" className="w-full h-full object-cover opacity-30" />
      </div>

      {/* Festive Midnight / Crimson / Emerald Gradient Overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#090d16]/80 via-[#150c18]/85 to-[#070b12]/92 pointer-events-none" />

      {/* Warm Christmas Ambient Glows */}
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
        <img src="/logo.png" alt="Logo" className="w-11 h-11 sm:w-14 sm:h-14 object-contain" />
      </div>

      {/* Glassmorphism Christmas Login Card */}
      <div className="relative z-10 w-full max-w-md rounded-3xl bg-slate-900/88 border border-amber-400/25 backdrop-blur-xl shadow-[0_15px_50px_rgba(0,0,0,0.65)] p-6 sm:p-8">
        <div className="text-center mb-6">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-400/30 mb-2">
            <span>🎄</span>
            <span>Lambac Praise Team</span>
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-amber-200 via-white to-amber-300 bg-clip-text text-transparent">
            Team Portal Login
          </h1>
          <p className="text-xs sm:text-sm text-slate-300/80 mt-1">
            Sign in to manage setlists, songs, and team schedules.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-amber-200/85 mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setMessage(null);
              }}
              placeholder="name@example.com"
              className="w-full px-4 py-3 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-amber-200/85 mb-1.5">
              Password
            </label>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setMessage(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleLogin();
              }}
              placeholder="Enter your password"
              className="w-full px-4 py-3 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 transition"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={handleLogin}
              disabled={isBusy}
              className="flex-1 bg-gradient-to-r from-red-600 via-amber-600 to-amber-500 hover:brightness-110 disabled:opacity-50 text-white py-3 px-4 rounded-xl transition text-sm sm:text-base font-semibold shadow-lg shadow-amber-950/40 cursor-pointer"
            >
              {loggingIn ? "Signing in..." : "Login"}
            </button>

            <button
              type="button"
              onClick={handleSignup}
              disabled={isBusy}
              className="flex-1 bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 disabled:opacity-50 text-white py-3 px-4 rounded-xl transition text-sm sm:text-base font-semibold shadow-lg shadow-emerald-950/40 cursor-pointer"
            >
              {signingUp ? "Creating..." : "Signup"}
            </button>
          </div>

          {message && (
            <div
              className={`mt-4 text-xs sm:text-sm px-4 py-3 rounded-xl border ${
                message.type === "success"
                  ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/35"
                  : "bg-rose-500/15 text-rose-200 border-rose-400/35"
              }`}
            >
              {message.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}