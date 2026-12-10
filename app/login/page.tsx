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
    <div className="relative min-h-[100dvh] flex items-center justify-center bg-slate-950 overflow-hidden px-4 py-8 text-slate-100 selection:bg-indigo-500 selection:text-white">
      {/* 2x2 Background Photo Grid */}
      <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-0 pointer-events-none">
        <img src="/1.png" alt="bg1" className="w-full h-full object-cover opacity-35" />
        <img src="/2.png" alt="bg2" className="w-full h-full object-cover opacity-35" />
        <img src="/3.png" alt="bg3" className="w-full h-full object-cover opacity-35" />
        <img src="/4.png" alt="bg4" className="w-full h-full object-cover opacity-35" />
      </div>

      {/* Dark Slate / Indigo Gradient Overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/75 via-slate-950/80 to-indigo-950/85 pointer-events-none" />

      {/* Top Logo */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-10 rounded-2xl bg-slate-900/75 border border-white/10 p-2 backdrop-blur-md shadow-lg">
        <img src="/logo.png" alt="Logo" className="w-11 h-11 sm:w-14 sm:h-14 object-contain" />
      </div>

      {/* Glassmorphism Login Card */}
      <div className="relative z-10 w-full max-w-md rounded-3xl bg-slate-900/85 border border-white/15 backdrop-blur-xl shadow-2xl p-6 sm:p-8">
        <div className="text-center mb-6">
          <span className="inline-block text-xs font-semibold uppercase tracking-wider text-indigo-400 mb-1">
            Lambac Praise Team
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Team Portal Login
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Sign in to manage setlists, songs, and team schedules.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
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
              className="w-full px-4 py-3 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 transition"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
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
              className="w-full px-4 py-3 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 transition"
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={handleLogin}
              disabled={isBusy}
              className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white py-3 px-4 rounded-xl transition text-sm sm:text-base font-semibold shadow-lg shadow-indigo-600/25 cursor-pointer"
            >
              {loggingIn ? "Signing in..." : "Login"}
            </button>

            <button
              type="button"
              onClick={handleSignup}
              disabled={isBusy}
              className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white py-3 px-4 rounded-xl transition text-sm sm:text-base font-semibold shadow-lg shadow-emerald-600/20 cursor-pointer"
            >
              {signingUp ? "Creating..." : "Signup"}
            </button>
          </div>

          {message && (
            <div
              className={`mt-4 text-xs sm:text-sm px-4 py-3 rounded-xl border ${
                message.type === "success"
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-400/30"
                  : "bg-rose-500/10 text-rose-300 border-rose-400/30"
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