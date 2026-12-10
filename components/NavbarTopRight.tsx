"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { usePathname, useRouter } from "next/navigation";

const navItems = [
  { label: "Home", href: "/welcome" },
  { label: "Songs", href: "/songs" },
  { label: "Setlists", href: "/setlists" },
  { label: "Availability", href: "/availability" },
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
      <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-slate-900/80 border border-white/10 backdrop-blur-md shadow-lg">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <button
              key={item.href}
              type="button"
              onClick={() => handleNavigate(item.href)}
              className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-all cursor-pointer ${
                isActive
                  ? "bg-indigo-500/25 text-indigo-300 border border-indigo-400/40"
                  : "text-slate-300 hover:text-white hover:bg-white/5 border border-transparent"
              }`}
            >
              {item.label}
            </button>
          );
        })}

        <div className="h-4 w-px bg-white/10 mx-1" />

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="px-3.5 py-1.5 rounded-full text-sm font-medium bg-rose-500/90 hover:bg-rose-500 disabled:opacity-60 text-white transition-all cursor-pointer"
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
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900/85 border border-white/15 backdrop-blur-md text-sm font-medium text-white shadow-lg active:scale-95 transition"
        >
          <span>Menu</span>
          <span className="text-indigo-400 text-xs">{menuOpen ? "✕" : "☰"}</span>
        </button>

        {/* Mobile Dropdown Panel */}
        {menuOpen && (
          <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-slate-900/95 border border-white/15 backdrop-blur-xl shadow-2xl p-2 flex flex-col gap-1 z-50">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => handleNavigate(item.href)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium transition flex items-center justify-between ${
                    isActive
                      ? "bg-indigo-500/25 text-indigo-300 border border-indigo-400/30"
                      : "text-slate-200 hover:bg-white/10"
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />}
                </button>
              );
            })}

            <div className="my-1 border-t border-white/10" />

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-60 transition"
            >
              {loggingOut ? "Logging out..." : "Logout"}
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}