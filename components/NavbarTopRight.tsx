"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { usePathname, useRouter } from "next/navigation";

const navItems = [
  { label: "Home", href: "/welcome", icon: "🎄" },
  { label: "Songs", href: "/songs", icon: "🎸" },
  { label: "Setlists", href: "/setlists", icon: "🎼" },
  { label: "Availability", href: "/availability", icon: "📅" },
];

export default function NavbarTopRight() {
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session && pathname !== "/login") {
        router.replace("/login");
      }
    });

    return () => listener.subscription.unsubscribe();
  }, [pathname, router]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await supabase.auth.signOut();
      localStorage.clear();
      sessionStorage.clear();
      router.replace("/login");
    } finally {
      setLoggingOut(false);
    }
  }

  function handleNavigate(href: string) {
    setMenuOpen(false);
    router.push(href);
  }

  return (
    <nav
      aria-label="Primary Navigation"
      className="w-full px-4 sm:px-6 pt-3 sm:pt-4 flex items-center justify-end"
    >
      {/* Desktop Navigation */}
      <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-950/85 border border-amber-400/25 backdrop-blur-md shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <button
              key={item.href}
              type="button"
              onClick={() => handleNavigate(item.href)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-medium transition-all cursor-pointer ${
                isActive
                  ? "bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-emerald-500/20 text-amber-200 border border-amber-400/45 shadow-[0_0_15px_rgba(251,191,36,0.18)]"
                  : "text-slate-300 hover:text-amber-100 hover:bg-white/5 border border-transparent"
              }`}
            >
              <span className="text-xs">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          );
        })}

        <div className="h-4 w-px bg-amber-400/20 mx-1" />

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="px-3.5 py-1.5 rounded-full text-sm font-semibold bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 disabled:opacity-60 text-white shadow-md shadow-red-950/40 transition-all cursor-pointer"
        >
          {loggingOut ? "Logging out..." : "Logout"}
        </button>
      </div>

      {/* Mobile Menu Toggle Button */}
      <div className="md:hidden relative">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-label="Toggle navigation menu"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-950/90 border border-amber-400/30 backdrop-blur-md text-sm font-medium text-amber-100 shadow-lg active:scale-95 transition"
        >
          <span>🎄</span>
          <span>Menu</span>
          <span className="text-amber-400 text-xs">{menuOpen ? "✕" : "☰"}</span>
        </button>

        {/* Mobile Dropdown Panel */}
        {menuOpen && (
          <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-slate-950/95 border border-amber-400/30 backdrop-blur-xl shadow-[0_15px_40px_rgba(0,0,0,0.75)] p-2 flex flex-col gap-1 z-50">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => handleNavigate(item.href)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium transition flex items-center justify-between ${
                    isActive
                      ? "bg-gradient-to-r from-amber-500/25 to-emerald-500/15 text-amber-200 border border-amber-400/40"
                      : "text-slate-200 hover:bg-white/10"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span>{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  {isActive && (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                  )}
                </button>
              );
            })}

            <div className="my-1 border-t border-amber-400/20" />

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-semibold text-rose-300 hover:bg-red-500/20 disabled:opacity-60 transition flex items-center justify-between"
            >
              <span>{loggingOut ? "Logging out..." : "Logout"}</span>
              <span className="text-xs">↗</span>
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}