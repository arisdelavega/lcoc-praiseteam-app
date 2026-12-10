"use client";

import NavbarTopRight from "../../components/NavbarTopRight";
import { supabase } from "../../lib/supabaseClient";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function WelcomePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function checkSession() {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        router.replace("/login");
      } else {
        setLoading(false);
      }
    }
    checkSession();
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-slate-950 text-white px-4">
        <div className="animate-pulse text-slate-400 text-xs sm:text-sm tracking-widest uppercase text-center">
          Loading Lambac Praise Team...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col justify-between relative bg-slate-950 text-white overflow-x-hidden selection:bg-indigo-500 selection:text-white">
      {/* Fixed Background Layer (mas smooth sa iOS Safari & Android Chrome kaysa bg-fixed) */}
      <div
        className="fixed inset-0 bg-cover bg-center bg-no-repeat z-0 scale-105"
        style={{ backgroundImage: "url('/bg.png')" }}
        aria-hidden="true"
      />

      {/* Modern Dark Gradient Overlay */}
      <div
        className="fixed inset-0 bg-gradient-to-b from-slate-950/85 via-slate-900/80 to-slate-950/95 backdrop-blur-[2px] z-0"
        aria-hidden="true"
      />

      {/* Top Navigation */}
      <header className="relative z-20 w-full">
        <NavbarTopRight />
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 lg:px-8 pt-16 pb-10 sm:py-12 max-w-5xl mx-auto w-full">
        {/* Badge / Tag */}
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] sm:text-xs font-medium bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 mb-3 sm:mb-4 backdrop-blur-md">
          <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-indigo-400 animate-pulse" />
          Church of Christ • Lambac
        </span>

        {/* Hero Heading */}
        <h1 className="text-2xl xs:text-3xl sm:text-5xl font-extrabold text-center tracking-tight leading-tight bg-gradient-to-r from-white via-slate-100 to-indigo-200 bg-clip-text text-transparent mb-2.5 sm:mb-3 drop-shadow max-w-2xl">
          Lambac Praise Team
        </h1>
        <p className="text-slate-300 text-center max-w-lg text-xs sm:text-base leading-relaxed mb-6 sm:mb-8 px-1">
          Manage weekly worship setlists, browse song chords & keys, and update your team availability in one place.
        </p>

        {/* Quick Action Navigation Cards (1 column sa mobile, 3 columns sa tablet/desktop) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 w-full max-w-3xl mb-7 sm:mb-10">
          <Link
            href="/setlists"
            className="group flex sm:block items-center justify-between p-4 sm:p-5 rounded-xl sm:rounded-2xl bg-white/5 hover:bg-white/10 active:scale-[0.99] border border-white/10 hover:border-indigo-400/50 backdrop-blur-md transition-all duration-200 shadow-lg"
          >
            <div className="pr-3 sm:pr-0">
              <div className="text-indigo-400 font-semibold text-sm sm:text-base mb-0.5 sm:mb-1 flex items-center justify-between">
                <span>Setlists</span>
                <span className="hidden sm:inline group-hover:translate-x-1 transition-transform">
                  →
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-snug">
                View lineup and songs for upcoming services.
              </p>
            </div>
            <span className="sm:hidden text-indigo-400 text-lg font-medium shrink-0">
              →
            </span>
          </Link>

          <Link
            href="/songs"
            className="group flex sm:block items-center justify-between p-4 sm:p-5 rounded-xl sm:rounded-2xl bg-white/5 hover:bg-white/10 active:scale-[0.99] border border-white/10 hover:border-indigo-400/50 backdrop-blur-md transition-all duration-200 shadow-lg"
          >
            <div className="pr-3 sm:pr-0">
              <div className="text-indigo-400 font-semibold text-sm sm:text-base mb-0.5 sm:mb-1 flex items-center justify-between">
                <span>Song Bank</span>
                <span className="hidden sm:inline group-hover:translate-x-1 transition-transform">
                  →
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-snug">
                Browse worship songs, lyrics, and original keys.
              </p>
            </div>
            <span className="sm:hidden text-indigo-400 text-lg font-medium shrink-0">
              →
            </span>
          </Link>

          <Link
            href="/availability"
            className="group flex sm:block items-center justify-between p-4 sm:p-5 rounded-xl sm:rounded-2xl bg-white/5 hover:bg-white/10 active:scale-[0.99] border border-white/10 hover:border-indigo-400/50 backdrop-blur-md transition-all duration-200 shadow-lg"
          >
            <div className="pr-3 sm:pr-0">
              <div className="text-indigo-400 font-semibold text-sm sm:text-base mb-0.5 sm:mb-1 flex items-center justify-between">
                <span>Availability</span>
                <span className="hidden sm:inline group-hover:translate-x-1 transition-transform">
                  →
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-snug">
                Submit your schedule for rehearsals and Sundays.
              </p>
            </div>
            <span className="sm:hidden text-indigo-400 text-lg font-medium shrink-0">
              →
            </span>
          </Link>
        </div>

        {/* Team Showcase Card (Image + Contact Info) */}
        <div className="w-full max-w-3xl rounded-xl sm:rounded-2xl overflow-hidden bg-slate-900/70 border border-white/10 backdrop-blur-xl shadow-2xl">
          <div className="relative aspect-[16/10] sm:aspect-[16/9] w-full overflow-hidden bg-slate-950">
            <img
              src="/musicteam.png"
              alt="Lambac Music Team"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent" />
          </div>

          <div className="p-4 sm:px-8 sm:py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-center sm:text-left w-full sm:w-auto">
              <p className="text-[11px] sm:text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2 sm:mb-1">
                Connect With Us
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-2 sm:gap-x-4 text-xs sm:text-sm">
                <a
                  href="https://www.facebook.com/CocLambac"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center w-full sm:w-auto py-2 sm:py-0 px-3 sm:px-0 rounded-lg bg-white/5 sm:bg-transparent text-indigo-400 hover:text-indigo-300 font-medium transition-colors"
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

            <div className="text-center sm:text-right text-[11px] sm:text-xs text-slate-400 border-t sm:border-t-0 border-white/10 pt-3 sm:pt-0 w-full sm:w-auto">
              <p>Original Website of Lambac Praise Team</p>
              <p className="text-slate-500 mt-0.5">Created by TechTeam</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}