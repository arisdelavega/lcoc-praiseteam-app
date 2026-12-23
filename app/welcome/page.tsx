"use client";

import NavbarTopRight from "../../components/NavbarTopRight";
import { supabase } from "../../lib/supabaseClient";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type UpcomingSetlist = {
  id: string;
  date: string;
  name: string | null;
  song_leader: string | null;
  backup_singers: string | null;
  drummer: string | null;
  guitar: string | null;
  acoustic: string | null;
  piano: string | null;
  bass: string | null;
};

type QuickStats = {
  songsCount: number;
  requestsCount: number;
  upcomingCount: number;
};

function formatReadableDate(dateStr: string) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getCountdownLabel(dateStr: string): string {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return "";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(y, m - 1, d);
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "Today!";
  if (diffDays === 1) return "Tomorrow";
  return `In ${diffDays} days`;
}

export default function WelcomePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [userName, setUserName] = useState<string>("");
  const [nextLineup, setNextLineup] = useState<UpcomingSetlist | null>(null);
  const [myRoles, setMyRoles] = useState<string[]>([]);
  const [stats, setStats] = useState<QuickStats>({
    songsCount: 0,
    requestsCount: 0,
    upcomingCount: 0,
  });

  useEffect(() => {
    let active = true;

    async function checkSessionAndSchedule() {
      const { data } = await supabase.auth.getSession();
      if (!active) return;

      if (!data.session) {
        router.replace("/login");
        return;
      }

      const user = data.session.user;

      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(now.getDate()).padStart(2, "0")}`;

      // Fetch profile, upcoming setlists, and quick counts in parallel
      const [
        { data: profile },
        { data: upcomingList },
        { count: songsCount },
        { count: requestsCount },
        { count: upcomingCount },
      ] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase
          .from("setlists")
          .select(
            "id, date, name, song_leader, backup_singers, drummer, guitar, acoustic, piano, bass"
          )
          .gte("date", todayStr)
          .order("date", { ascending: true })
          .limit(5),
        supabase.from("songs").select("id", { count: "exact", head: true }),
        supabase.from("song_requests").select("id", { count: "exact", head: true }),
        supabase
          .from("setlists")
          .select("id", { count: "exact", head: true })
          .gte("date", todayStr),
      ]);

      if (!active) return;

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

      const resolvedName = (profileName || metaName || fallbackEmailName).trim();
      setUserName(resolvedName);
      setStats({
        songsCount: songsCount ?? 0,
        requestsCount: requestsCount ?? 0,
        upcomingCount: upcomingCount ?? 0,
      });

      if (upcomingList && upcomingList.length > 0) {
        const searchTokens = resolvedName
          .toLowerCase()
          .split(/\s+/)
          .filter((t: string) => t.length >= 3);

        const matchesUser = (fieldVal: string | null) => {
          if (!fieldVal) return false;
          const lower = fieldVal.toLowerCase();
          if (lower.includes(resolvedName.toLowerCase())) return true;
          return searchTokens.some((token: string) => lower.includes(token));
        };

        let targetSetlist = upcomingList[0] as UpcomingSetlist;
        let detectedRoles: string[] = [];

        for (const sl of upcomingList as UpcomingSetlist[]) {
          const roles: string[] = [];
          if (matchesUser(sl.song_leader)) roles.push("Song Leader");
          if (matchesUser(sl.backup_singers)) roles.push("Backup Singer");
          if (matchesUser(sl.drummer)) roles.push("Drummer");
          if (matchesUser(sl.guitar)) roles.push("Electric Guitar");
          if (matchesUser(sl.acoustic)) roles.push("Acoustic Guitar");
          if (matchesUser(sl.piano)) roles.push("Piano / Keys");
          if (matchesUser(sl.bass)) roles.push("Bass");

          if (roles.length > 0) {
            targetSetlist = sl;
            detectedRoles = roles;
            break;
          }
        }

        setNextLineup(targetSetlist);
        setMyRoles(detectedRoles);
      }

      setLoading(false);
    }

    checkSessionAndSchedule();
    return () => {
      active = false;
    };
  }, [router]);

  const lineupAssignments = useMemo(() => {
    if (!nextLineup) return [];
    return [
      { icon: "🎤", role: "Song Leader", matchKey: "Song Leader", person: nextLineup.song_leader, isVocal: true },
      { icon: "🎶", role: "Backup", matchKey: "Backup Singer", person: nextLineup.backup_singers, isVocal: true },
      { icon: "🥁", role: "Drums", matchKey: "Drummer", person: nextLineup.drummer, isVocal: false },
      { icon: "🎸", role: "Electric", matchKey: "Electric Guitar", person: nextLineup.guitar, isVocal: false },
      { icon: "🪕", role: "Acoustic", matchKey: "Acoustic Guitar", person: nextLineup.acoustic, isVocal: false },
      { icon: "🎹", role: "Keys", matchKey: "Piano / Keys", person: nextLineup.piano, isVocal: false },
      { icon: "🎸", role: "Bass", matchKey: "Bass", person: nextLineup.bass, isVocal: false },
    ];
  }, [nextLineup]);

  const countdownLabel = nextLineup ? getCountdownLabel(nextLineup.date) : "";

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
      <style>{`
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

      {/* Festive Dark Gradient Overlay */}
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

      {/* Subtle Falling Snowflakes */}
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
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 lg:px-8 pt-14 pb-10 sm:py-10 max-w-5xl mx-auto w-full">
        {/* Festive Badge */}
        <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-medium bg-gradient-to-r from-red-500/20 via-amber-500/20 to-emerald-500/20 text-amber-200 border border-amber-400/35 mb-3 backdrop-blur-md shadow-[0_0_20px_rgba(251,191,36,0.15)]">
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
        <h1 className="text-2xl xs:text-3xl sm:text-5xl font-extrabold text-center tracking-tight leading-tight bg-gradient-to-r from-amber-200 via-white to-amber-300 bg-clip-text text-transparent mb-2 drop-shadow-[0_2px_18px_rgba(251,191,36,0.2)] max-w-2xl">
          Lambac Praise Team
        </h1>
        <p className="text-slate-200/90 text-center max-w-lg text-xs sm:text-base leading-relaxed mb-5 sm:mb-6 px-1">
          Manage weekly worship setlists, request new worship songs, and update your team availability in one place.
        </p>

        {/* Live Team Quick Stats */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 w-full max-w-3xl mb-4 sm:mb-5">
          <div className="rounded-xl bg-slate-900/70 border border-amber-400/20 px-3 py-2 text-center backdrop-blur-md">
            <p className="text-base sm:text-xl font-extrabold text-amber-300">{stats.upcomingCount}</p>
            <p className="text-[10px] sm:text-xs text-slate-400">Upcoming Setlists</p>
          </div>
          <div className="rounded-xl bg-slate-900/70 border border-emerald-400/20 px-3 py-2 text-center backdrop-blur-md">
            <p className="text-base sm:text-xl font-extrabold text-emerald-300">{stats.songsCount}</p>
            <p className="text-[10px] sm:text-xs text-slate-400">Songs in Bank</p>
          </div>
          <div className="rounded-xl bg-slate-900/70 border border-white/10 px-3 py-2 text-center backdrop-blur-md">
            <p className="text-base sm:text-xl font-extrabold text-sky-300">{stats.requestsCount}</p>
            <p className="text-[10px] sm:text-xs text-slate-400">Song Requests</p>
          </div>
        </div>

        {/* --- MY UPCOMING SCHEDULE & ASSIGNED LINEUP CARD --- */}
        <div className="w-full max-w-3xl mb-5 sm:mb-6">
          {nextLineup ? (
            <Link
              href="/setlists"
              className="group block rounded-2xl bg-gradient-to-r from-amber-500/15 via-slate-900/90 to-emerald-500/15 border border-amber-400/35 hover:border-amber-300/70 p-4 sm:px-6 sm:py-5 backdrop-blur-md shadow-[0_8px_30px_rgba(0,0,0,0.45)] transition-all space-y-3.5"
            >
              {/* Top Row: Service Title + Date + Countdown + CTA */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-400/20 text-amber-200 border border-amber-400/40">
                      <span>📌</span>
                      <span>
                        {myRoles.length > 0
                          ? `Your Lineup (${myRoles.join(" & ")})`
                          : "Next Worship Service"}
                      </span>
                    </span>
                    <span className="text-xs font-semibold text-emerald-300">
                      {formatReadableDate(nextLineup.date)}
                    </span>
                    {countdownLabel && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/35">
                        {countdownLabel}
                      </span>
                    )}
                  </div>

                  <p className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                    {nextLineup.name || "Sunday Worship Service"}
                  </p>
                </div>

                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-200 group-hover:translate-x-1 transition-transform shrink-0">
                  <span>Open Setlist &amp; Chords</span>
                  <span>→</span>
                </span>
              </div>

              {/* Assigned Vocals & Musicians Grid */}
              <div className="pt-3 border-t border-amber-400/15 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {lineupAssignments.map((item) => {
                  const hasAssignee = Boolean(item.person && item.person.trim());
                  const isMyRole = myRoles.includes(item.matchKey);

                  return (
                    <div
                      key={item.role}
                      className={`px-2.5 py-2 rounded-xl border text-xs flex flex-col justify-between transition ${
                        isMyRole
                          ? "bg-amber-500/25 border-amber-300 ring-1 ring-amber-300/60"
                          : hasAssignee
                            ? item.isVocal
                              ? "bg-amber-500/15 border-amber-400/35"
                              : "bg-slate-800/80 border-white/10"
                            : "bg-slate-950/50 border-white/5 opacity-60"
                      }`}
                    >
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-300/85 flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1">
                          <span>{item.icon}</span>
                          <span>{item.role}</span>
                        </span>
                        {isMyRole && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-300 text-slate-950 text-[9px] font-extrabold">
                            YOU
                          </span>
                        )}
                      </span>
                      <span
                        className={`mt-0.5 font-bold truncate ${
                          hasAssignee ? "text-white" : "text-slate-500"
                        }`}
                      >
                        {hasAssignee ? item.person : "—"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Link>
          ) : (
            <div className="rounded-2xl bg-slate-900/70 border border-amber-400/20 px-4 py-3 text-center text-xs sm:text-sm text-slate-300 backdrop-blur-md">
              <span>📅 No upcoming setlists scheduled yet. </span>
              <Link href="/setlists" className="text-amber-300 font-semibold hover:underline">
                Create one now →
              </Link>
            </div>
          )}
        </div>

        {/* Quick Action Navigation Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 w-full max-w-3xl mb-7 sm:mb-9">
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
                View lineup, Stage Mode, and copy for GC.
              </p>
            </div>
            <span className="sm:hidden text-amber-300 text-lg font-medium shrink-0">→</span>
          </Link>

          <Link
            href="/songs"
            className="group relative overflow-hidden flex sm:block items-center justify-between p-4 sm:p-5 rounded-xl sm:rounded-2xl bg-gradient-to-br from-amber-950/40 via-white/[0.05] to-yellow-950/30 hover:from-amber-900/50 hover:to-yellow-900/40 active:scale-[0.99] border border-amber-400/25 hover:border-amber-300/70 backdrop-blur-md transition-all duration-200 shadow-lg"
          >
            <div className="pr-3 sm:pr-0">
              <div className="text-amber-300 font-semibold text-sm sm:text-base mb-0.5 sm:mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <span>🎸</span>
                  <span>Song Bank &amp; Requests</span>
                </span>
                <span className="hidden sm:inline text-amber-300 group-hover:translate-x-1 transition-transform">
                  →
                </span>
              </div>
              <p className="text-xs text-slate-300/80 leading-snug">
                Browse chords or suggest &amp; upvote new songs.
              </p>
            </div>
            <span className="sm:hidden text-amber-300 text-lg font-medium shrink-0">→</span>
          </Link>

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
            <span className="sm:hidden text-amber-300 text-lg font-medium shrink-0">→</span>
          </Link>
        </div>

        {/* Team Showcase Card */}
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