"use client";

import NavbarTopRight from "../../components/NavbarTopRight";
import { supabase } from "../../lib/supabaseClient";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function WelcomePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [userName, setUserName] = useState<string>("");

  useEffect(() => {
    async function checkSession() {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        router.replace("/login");
      } else {
        const user = data.session.user;

        // Kunin ang profile ng naka-login mula sa 'profiles' table
        const { data: profile, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();

        if (error) {
          console.error("Error fetching profile:", error.message);
        }

        const profileName =
          profile?.full_name ||
          profile?.name ||
          profile?.display_name ||
          profile?.username;

        const metaName =
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.user_metadata?.first_name;

        const fallbackEmailName = user.email
          ? user.email.split("@")[0]
          : "Team Member";

        setUserName(profileName || metaName || fallbackEmailName);
        setLoading(false);
      }
    }
    checkSession();
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[#090d16] text-amber-200 px-4">
        <div className="animate-pulse text-xs sm:text-sm tracking-widest uppercase text-center flex items-center gap-2">
          <span>✨</span>
          <span>Loading Lambac Praise Team...</span>
          <span>✨</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col justify-between relative bg-[#090d16] text-white overflow-x-hidden selection:bg-amber-500 selection:text-slate-950">
      {/* Custom Keyframes para sa Subtle Snowfall */}
      <style jsx>{`
        @keyframes snowfall {
          0% {
            transform: translateY(-10vh) translateX(0);
            opacity: 0;
          }
          15% {
            opacity: 0.85;
          }
          85% {
            opacity: 0.85;
          }
          100% {
            transform: translateY(105vh) translateX(20px);
            opacity: 0;
          }
        }
        .snowflake {
          position: fixed;
          top: -10px;
          color: #fef3c7;
          user-select: none;
          pointer-events: none;
          z-index: 5;
          animation: snowfall linear infinite;
        }
      `}</style>

      {/* Fixed Background Layer */}
      <div
        className="fixed inset-0 bg-cover bg-center bg-no-repeat z-0 scale-105"
        style={{ backgroundImage: "url('/bg.png')" }}
        aria-hidden="true"
      />

      {/* Festive Dark Gradient Overlay (Deep Midnight + Warm Crimson & Emerald Glow) */}
      <div
        className="fixed inset-0 bg-gradient-to-b from-[#0a0f1d]/90 via-[#130d18]/85 to-[#070b12]/95 backdrop-blur-[2px] z-0"
        aria-hidden="true"
      />

      {/* Warm Christmas Ambient Lights */}
      <div
        className="fixed -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[260px] rounded-full bg-amber-500/15 blur-[110px] pointer-events-none z-0"
        aria-hidden="true"
      />
      <div
        className="fixed bottom-0 left-0 w-[340px] h-[340px] rounded-full bg-red-600/10 blur-[120px] pointer-events-none z-0"
        aria-hidden="true"
      />
      <div
        className="fixed bottom-0 right-0 w-[340px] h-[340px] rounded-full bg-emerald-600/10 blur-[120px] pointer-events-none z-0"
        aria-hidden="true"
      />

      {/* Subtle Falling Snowflakes (Lightweight, hindi nakaka-lag sa mobile) */}
      <div aria-hidden="true">
        <span className="snowflake text-xs" style={{ left: "8%", animationDuration: "11s", animationDelay: "0s" }}>❄</span>
        <span className="snowflake text-[10px]" style={{ left: "22%", animationDuration: "14s", animationDelay: "2s" }}>•</span>
        <span className="snowflake text-sm" style={{ left: "37%", animationDuration: "12s", animationDelay: "4s" }}>❄</span>
        <span className="snowflake text-[10px]" style={{ left: "53%", animationDuration: "15s", animationDelay: "1s" }}>•</span>
        <span className="snowflake text-xs" style={{ left: "68%", animationDuration: "10s", animationDelay: "3s" }}>❄</span>
        <span className="snowflake text-[10px]" style={{ left: "81%", animationDuration: "13s", animationDelay: "5s" }}>•</span>
        <span className="snowflake text-xs" style={{ left: "92%", animationDuration: "12s", animationDelay: "1.5s" }}>❄</span>
      </div>

      {/* Top Navigation */}
      <header className="relative z-20 w-full">
        <NavbarTopRight />
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 lg:px-8 pt-16 pb-10 sm:py-12 max-w-5xl mx-auto w-full">
        {/* Festive Badge / Tag */}
        <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-medium bg-gradient-to-r from-red-500/20 via-amber-500/20 to-emerald-500/20 text-amber-200 border border-amber-400/35 mb-3 sm:mb-4 backdrop-blur-md shadow-[0_0_20px_rgba(251,191,36,0.15)]">
          <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-amber-400 animate-ping" />
          <span>🎄 Church of Christ • Lambac • Christmas Season ✨</span>
        </span>

        {/* Personalized Welcome Pill */}
        <div className="mb-2 px-4 py-1.5 rounded-full bg-white/[0.06] border border-amber-300/25 backdrop-blur-md shadow-sm">
          <p className="text-amber-200/90 font-medium text-xs sm:text-sm tracking-wide text-center">
            Merry Christmas &amp; Welcome,{" "}
            <span className="text-white font-bold capitalize underline decoration-amber-400/60 underline-offset-4">
              {userName}
            </span>
            ! 🎶
          </p>
        </div>

        {/* Hero Heading */}
        <h1 className="text-2xl xs:text-3xl sm:text-5xl font-extrabold text-center tracking-tight leading-tight bg-gradient-to-r from-amber-200 via-white to-amber-300 bg-clip-text text-transparent mb-2.5 sm:mb-3 drop-shadow-[0_2px_18px_rgba(251,191,36,0.2)] max-w-2xl">
          Lambac Praise Team
        </h1>
        <p className="text-slate-200/90 text-center max-w-lg text-xs sm:text-base leading-relaxed mb-6 sm:mb-8 px-1">
          Manage weekly worship setlists, browse Christmas &amp; worship song chords, and update your team availability in one place.
        </p>

        {/* Quick Action Navigation Cards (Christmas Color-Coded Accents) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 w-full max-w-3xl mb-7 sm:mb-10">
          {/* Card 1: Crimson & Gold */}
          <Link
            href="/setlists"
            className="group relative overflow-hidden flex sm:block items-center justify-between p-4 sm:p-5 rounded-xl sm:rounded-2xl bg-gradient-to-br from-red-950/40 via-white/[0.05] to-amber-950/30 hover:from-red-900/50 hover:to-amber-900/40 active:scale-[0.99] border border-red-400/25 hover:border-amber-400/60 backdrop-blur-md transition-all duration-200 shadow-lg"
          >
            <div className="pr-3 sm:pr-0">
              <div className="text-amber-300 font-semibold text-sm sm:text-base mb-0.5 sm:mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <span>🎼</span>
                  <span>Setlists</span>
                </span>
                <span className="hidden sm:inline text-amber-300 group-hover:translate-x-1 transition-transform">
                  →
                </span>
              </div>
              <p className="text-xs text-slate-300/80 leading-snug">
                View lineup and songs for upcoming services.
              </p>
            </div>
            <span className="sm:hidden text-amber-300 text-lg font-medium shrink-0">
              →
            </span>
          </Link>

          {/* Card 2: Warm Gold */}
          <Link
            href="/songs"
            className="group relative overflow-hidden flex sm:block items-center justify-between p-4 sm:p-5 rounded-xl sm:rounded-2xl bg-gradient-to-br from-amber-950/40 via-white/[0.05] to-yellow-950/30 hover:from-amber-900/50 hover:to-yellow-900/40 active:scale-[0.99] border border-amber-400/25 hover:border-amber-300/70 backdrop-blur-md transition-all duration-200 shadow-lg"
          >
            <div className="pr-3 sm:pr-0">
              <div className="text-amber-300 font-semibold text-sm sm:text-base mb-0.5 sm:mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <span>🎸</span>
                  <span>Song Bank</span>
                </span>
                <span className="hidden sm:inline text-amber-300 group-hover:translate-x-1 transition-transform">
                  →
                </span>
              </div>
              <p className="text-xs text-slate-300/80 leading-snug">
                Browse worship songs, lyrics, and original keys.
              </p>
            </div>
            <span className="sm:hidden text-amber-300 text-lg font-medium shrink-0">
              →
            </span>
          </Link>

          {/* Card 3: Evergreen Emerald & Gold */}
          <Link
            href="/availability"
            className="group relative overflow-hidden flex sm:block items-center justify-between p-4 sm:p-5 rounded-xl sm:rounded-2xl bg-gradient-to-br from-emerald-950/40 via-white/[0.05] to-teal-950/30 hover:from-emerald-900/50 hover:to-teal-900/40 active:scale-[0.99] border border-emerald-400/25 hover:border-amber-400/60 backdrop-blur-md transition-all duration-200 shadow-lg"
          >
            <div className="pr-3 sm:pr-0">
              <div className="text-amber-300 font-semibold text-sm sm:text-base mb-0.5 sm:mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <span>📅</span>
                  <span>Availability</span>
                </span>
                <span className="hidden sm:inline text-amber-300 group-hover:translate-x-1 transition-transform">
                  →
                </span>
              </div>
              <p className="text-xs text-slate-300/80 leading-snug">
                Submit your schedule for rehearsals and Sundays.
              </p>
            </div>
            <span className="sm:hidden text-amber-300 text-lg font-medium shrink-0">
              →
            </span>
          </Link>
        </div>

        {/* Team Showcase Card (Image + Contact Info with Festive Gold Trim) */}
        <div className="w-full max-w-3xl rounded-xl sm:rounded-2xl overflow-hidden bg-slate-900/75 border border-amber-400/25 backdrop-blur-xl shadow-[0_10px_40px_rgba(0,0,0,0.6)]">
          <div className="relative aspect-[16/10] sm:aspect-[16/9] w-full overflow-hidden bg-slate-950">
            <img
              src="/musicteam.png"
              alt="Lambac Music Team"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090d16] via-[#090d16]/20 to-transparent" />
            <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/50 border border-amber-400/30 backdrop-blur-md text-[11px] text-amber-200 font-medium">
                <span>⭐</span>
                <span>Serving the Lord with Gladness</span>
              </span>
            </div>
          </div>

          <div className="p-4 sm:px-8 sm:py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-center sm:text-left w-full sm:w-auto">
              <p className="text-[11px] sm:text-xs uppercase tracking-wider text-amber-300/80 font-semibold mb-2 sm:mb-1">
                Connect With Us
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-2 sm:gap-x-4 text-xs sm:text-sm">
                <a
                  href="https://www.facebook.com/CocLambac"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center w-full sm:w-auto py-2 sm:py-0 px-3 sm:px-0 rounded-lg bg-white/5 sm:bg-transparent text-amber-300 hover:text-amber-200 font-medium transition-colors"
                >
                  Facebook: Coc Lambac ↗
                </a>
                <span className="text-slate-600 hidden sm:inline">•</span>
                <a
                  href="mailto:coclambac1908@gmail.com"
                  className="inline-flex items-center justify-center w-full sm:w-auto py-2 sm:py-0 px-3 sm:px-0 rounded-lg bg-white/5 sm:bg-transparent text-slate-300 hover:text-white break-all transition-colors"
                >
                  coclambac1908@gmail.com
                </a>
              </div>
            </div>

            <div className="text-center sm:text-right text-[11px] sm:text-xs text-slate-400 border-t sm:border-t-0 border-amber-400/15 pt-3 sm:pt-0 w-full sm:w-auto">
              <p className="text-slate-300">Original Website of Lambac Praise Team</p>
              <p className="text-amber-400/70 mt-0.5">Created by TechTeam • 🎄 2026</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}