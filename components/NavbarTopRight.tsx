"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "../lib/supabaseClient";

const navItems = [
  { label: "Home", href: "/welcome", icon: "🎄" },
  { label: "Songs", href: "/songs", icon: "🎸" },
  { label: "Setlists", href: "/setlists", icon: "🎼" },
  { label: "Availability", href: "/availability", icon: "📅" },
] as const;

export default function NavbarTopRight() {
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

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

  // Close mobile dropdown on outside click or Escape key
  useEffect(() => {
    if (!menuOpen) return;

    function handleClickOutside(e: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    }

    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await supabase.auth.signOut();
      sessionStorage.clear();
      router.replace("/login");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <nav
      aria-label="Primary Navigation"
      className="w-full px-4 sm:px-6 pt-3 sm:pt-4 flex items-center justify-between gap-3"
    >
      {/* Left Brand Link */}
      <Link
        href="/welcome"
        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-slate-950/75 border border-amber-400/20 hover:border-amber-400/45 backdrop-blur-md transition shrink-0"
      >
        <img
          src="/logo.png"
          alt="LCOC Praise Team"
          className="w-6 h-6 object-contain"
        />
        <span className="hidden sm:inline text-xs font-bold tracking-wide text-amber-200">
          LCOC Praise Team
        </span>
      </Link>

      {/* Desktop Navigation */}
      <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-950/85 border border-amber-400/25 backdrop-blur-md shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-medium transition-all ${
                isActive
                  ? "bg-gradient-to-r from-amber-500/25 via-amber-400/20 to-emerald-500/20 text-amber-200 border border-amber-400/45 shadow-[0_0_15px_rgba(251,191,36,0.18)]"
                  : "text-slate-300 hover:text-amber-100 hover:bg-white/5 border border-transparent"
              }`}
            >
              <span className="text-xs" aria-hidden="true">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}

        <div className="h-4 w-px bg-amber-400/20 mx-1" aria-hidden="true" />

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
      <div ref={menuContainerRef} className="md:hidden relative">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-label="Toggle navigation menu"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-950/90 border border-amber-400/30 backdrop-blur-md text-sm font-medium text-amber-100 shadow-lg active:scale-95 transition cursor-pointer"
        >
          <span aria-hidden="true">🎄</span>
          <span>Menu</span>
          <span className="text-amber-400 text-xs" aria-hidden="true">
            {menuOpen ? "✕" : "☰"}
          </span>
        </button>

        {/* Mobile Dropdown Panel */}
        {menuOpen && (
          <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-slate-950/95 border border-amber-400/30 backdrop-blur-xl shadow-[0_15px_40px_rgba(0,0,0,0.75)] p-2 flex flex-col gap-1 z-50">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium transition flex items-center justify-between ${
                    isActive
                      ? "bg-gradient-to-r from-amber-500/25 to-emerald-500/15 text-amber-200 border border-amber-400/40"
                      : "text-slate-200 hover:bg-white/10"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span aria-hidden="true">{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  {isActive && (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                  )}
                </Link>
              );
            })}

            <div className="my-1 border-t border-amber-400/20" />

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-semibold text-rose-300 hover:bg-red-500/20 disabled:opacity-60 transition flex items-center justify-between cursor-pointer"
            >
              <span>{loggingOut ? "Logging out..." : "Logout"}</span>
              <span className="text-xs" aria-hidden="true">
                ↗
              </span>
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}