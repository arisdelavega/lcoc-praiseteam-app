import Link from "next/link";

export default function Home() {
  return (
    <main className="relative min-h-[100dvh] flex items-center justify-center bg-[#090d16] overflow-hidden px-4 py-8 text-slate-100 selection:bg-amber-500 selection:text-slate-950">
      {/* Subtle Background Layer */}
      <div
        className="fixed inset-0 bg-cover bg-center bg-no-repeat z-0 scale-105 opacity-25"
        style={{ backgroundImage: "url('/bg.png')" }}
        aria-hidden="true"
      />

      {/* Festive Midnight / Crimson / Emerald Gradient Overlay */}
      <div
        className="fixed inset-0 bg-gradient-to-b from-[#090d16]/85 via-[#150c18]/90 to-[#070b12]/95 pointer-events-none z-0"
        aria-hidden="true"
      />

      {/* Warm Christmas Ambient Glows */}
      <div
        className="fixed -top-24 left-1/2 -translate-x-1/2 w-[460px] h-[220px] rounded-full bg-amber-500/15 blur-[110px] pointer-events-none z-0"
        aria-hidden="true"
      />
      <div
        className="fixed bottom-0 left-0 w-[300px] h-[300px] rounded-full bg-red-600/10 blur-[120px] pointer-events-none z-0"
        aria-hidden="true"
      />
      <div
        className="fixed bottom-0 right-0 w-[300px] h-[300px] rounded-full bg-emerald-600/10 blur-[120px] pointer-events-none z-0"
        aria-hidden="true"
      />

      {/* Glassmorphism Christmas Landing Card */}
      <div className="relative z-10 w-full max-w-md rounded-3xl bg-slate-900/88 border border-amber-400/25 backdrop-blur-xl shadow-[0_15px_50px_rgba(0,0,0,0.65)] p-7 sm:p-9 text-center">
        {/* Logo */}
        <div className="mx-auto mb-4 w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-950/80 border border-amber-400/30 p-2.5 flex items-center justify-center shadow-lg">
          <img
            src="/logo.png"
            alt="LCOC Praise Team Logo"
            className="w-full h-full object-contain"
          />
        </div>

        {/* Festive Badge */}
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-400/30 mb-3">
          <span>🎄</span>
          <span>Church of Christ • Lambac</span>
          <span>✨</span>
        </span>

        {/* Title */}
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight bg-gradient-to-r from-amber-200 via-white to-amber-300 bg-clip-text text-transparent mb-3">
          LCOC Praise Team
        </h1>

        <p className="text-slate-300/85 text-sm sm:text-base leading-relaxed mb-7">
          Merry Christmas! Click below to login and access your worship setlists, chords, and team schedules.
        </p>

        {/* Festive CTA Button */}
        <Link
          href="/login"
          className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-7 py-3.5 rounded-xl bg-gradient-to-r from-red-600 via-amber-600 to-emerald-600 hover:brightness-110 active:scale-[0.99] text-white text-sm sm:text-base font-semibold shadow-lg shadow-amber-950/40 transition-all"
        >
          <span>🎶</span>
          <span>Go to Login</span>
          <span>→</span>
        </Link>
      </div>
    </main>
  );
}