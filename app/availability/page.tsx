"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import NavbarTopRight from "../../components/NavbarTopRight";

type Availability = {
  id: number;
  user_id: string | null;
  date: string;
  available: boolean;
  full_name: string;
  instrument: string | null;
};

type MusicianAssignment = {
  id: number;
  date: string;
  instrument: string;
  musician_name: string;
  created_at: string;
};

const INSTRUMENTS = ["Drum", "Bass", "Guitar", "Acoustic", "Organ", "Pinagkitran"] as const;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

// --- Local Date Formatter (YYYY-MM-DD) ---
function formatDate(d: Date) {
  const year = d.getFullYear();
  const month = (d.getMonth() + 1).toString().padStart(2, "0");
  const day = d.getDate().toString().padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// --- Safe Readable Date Formatter (avoids UTC day-shift bug) ---
function formatReadableDate(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "short",
    month: "long",
    day: "2-digit",
    year: "numeric",
  });
}

function instrumentBadgeStyle(inst: string | null) {
  switch (inst) {
    case "Drum":
      return "bg-red-500/20 text-red-200 border-red-400/35";
    case "Bass":
      return "bg-emerald-500/20 text-emerald-200 border-emerald-400/35";
    case "Guitar":
      return "bg-amber-500/20 text-amber-200 border-amber-400/35";
    case "Acoustic":
      return "bg-orange-500/20 text-orange-200 border-orange-400/35";
    case "Organ":
      return "bg-purple-500/20 text-purple-200 border-purple-400/35";
    case "Pinagkitran":
      return "bg-pink-500/20 text-pink-200 border-pink-400/35";
    default:
      return "bg-slate-700/60 text-amber-100 border-amber-400/20";
  }
}

export default function AvailabilityPage() {
  const [date, setDate] = useState<string>("");
  const [fullName, setFullName] = useState<string>("");
  const [instrument, setInstrument] = useState<string>("");
  const [available, setAvailable] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [summaryList, setSummaryList] = useState<Availability[]>([]);
  const [myName, setMyName] = useState<string>("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showOnlyMine, setShowOnlyMine] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Musician Assignments state
  const [musicianDate, setMusicianDate] = useState<string>("");
  const [musiciansPerInstrument, setMusiciansPerInstrument] = useState<{ [key: string]: string }>({});
  const [musicianLoading, setMusicianLoading] = useState<boolean>(false);
  const [musicianMessage, setMusicianMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [musicianAssignments, setMusicianAssignments] = useState<MusicianAssignment[]>([]);
  const [editingMusicianDate, setEditingMusicianDate] = useState<string | null>(null);
  const [copiedDate, setCopiedDate] = useState<string | null>(null);

  const [currentMonth, setCurrentMonth] = useState<Date>(() => new Date());
  const [selectedMobileDate, setSelectedMobileDate] = useState<string>("");

  const availabilityFormRef = useRef<HTMLElement | null>(null);
  const musicianFormRef = useRef<HTMLElement | null>(null);

  const todayStr = useMemo(() => formatDate(new Date()), []);

  const fetchAllAvailability = useCallback(async () => {
    const today = formatDate(new Date());
    const { data, error } = await supabase
      .from("availability")
      .select("*")
      .gte("date", today)
      .order("date", { ascending: true });
    if (error) console.error(error);
    if (data) setSummaryList(data as Availability[]);
  }, []);

  const fetchMusicianAssignments = useCallback(async () => {
    const today = formatDate(new Date());
    const { data, error } = await supabase
      .from("musician_assignment")
      .select("*")
      .gte("date", today)
      .order("date", { ascending: true });
    if (error) console.error(error);
    if (data) setMusicianAssignments(data as MusicianAssignment[]);
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([fetchAllAvailability(), fetchMusicianAssignments()]);
    setRefreshing(false);
  }, [fetchAllAvailability, fetchMusicianAssignments]);

  useEffect(() => {
    const storedName = localStorage.getItem("myName");
    if (storedName) {
      setMyName(storedName);
      setFullName(storedName);
    }
    setSelectedMobileDate(formatDate(new Date()));
    fetchAllAvailability();
    fetchMusicianAssignments();
  }, [fetchAllAvailability, fetchMusicianAssignments]);

  // --- Filtered Availability List ---
  const visibleSummaryList = useMemo(() => {
    if (!showOnlyMine || !myName.trim()) return summaryList;
    return summaryList.filter((e) => e.full_name.toLowerCase() === myName.trim().toLowerCase());
  }, [summaryList, showOnlyMine, myName]);

  // --- Save Availability ---
  const saveAvailability = async () => {
    if (!date || !fullName.trim()) {
      setMessage({ text: "Please enter your name and select a date.", type: "error" });
      return;
    }
    setLoading(true);
    setMessage(null);

    if (editingId) {
      const { error } = await supabase
        .from("availability")
        .update({ date, instrument: instrument || null, available })
        .eq("id", editingId);
      if (error) {
        setMessage({ text: "Error updating entry.", type: "error" });
      } else {
        setMessage({ text: "Entry updated!", type: "success" });
        setEditingId(null);
        setSelectedMobileDate(date);
        setDate("");
        setInstrument("");
        setAvailable(true);
        await fetchAllAvailability();
      }
    } else {
      const cleanName = fullName.trim();
      const { error } = await supabase.from("availability").insert({
        user_id: null,
        date,
        available,
        full_name: cleanName,
        instrument: instrument || null,
      });
      if (error) {
        setMessage({ text: "Error saving availability.", type: "error" });
      } else {
        setMessage({ text: "Availability saved!", type: "success" });
        localStorage.setItem("myName", cleanName);
        setMyName(cleanName);
        setSelectedMobileDate(date);
        setDate("");
        setInstrument("");
        setAvailable(true);
        await fetchAllAvailability();
      }
    }
    setLoading(false);
  };

  // --- Delete / Edit Availability ---
  const deleteAvailability = async (id: number) => {
    if (!window.confirm("Are you sure you want to delete this entry?")) return;
    const { error } = await supabase.from("availability").delete().eq("id", id);
    if (error) {
      setMessage({ text: "Error deleting entry.", type: "error" });
    } else {
      setMessage({ text: "Entry deleted.", type: "success" });
      await fetchAllAvailability();
    }
  };

  const startEdit = (entry: Availability) => {
    setEditingId(entry.id);
    setDate(entry.date);
    setInstrument(entry.instrument || "");
    setAvailable(entry.available);
    setFullName(entry.full_name);
    setMessage(null);
    availabilityFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDate("");
    setInstrument("");
    setAvailable(true);
    setFullName(myName || "");
    setMessage(null);
  };

  // --- Calendar Grid Generator ---
  const calendarGrid = useMemo(() => {
    const year = currentMonth.getFullYear();
    const mon = currentMonth.getMonth();
    const firstDay = new Date(year, mon, 1);
    const lastDay = new Date(year, mon + 1, 0);

    type DayCell = { dateStr: string; dayNumber: number; entries: Availability[] } | null;
    const grid: DayCell[][] = [];
    let week: DayCell[] = [];

    for (let i = 0; i < firstDay.getDay(); i++) week.push(null);

    for (let day = 1; day <= lastDay.getDate(); day++) {
      const dateStr = formatDate(new Date(year, mon, day));
      const entries = visibleSummaryList
        .filter((e) => e.date === dateStr)
        .sort((a, b) => Number(b.available) - Number(a.available) || b.id - a.id);
      week.push({ dateStr, dayNumber: day, entries });
      if (week.length === 7) {
        grid.push(week);
        week = [];
      }
    }
    while (week.length < 7 && week.length !== 0) week.push(null);
    if (week.length) grid.push(week);

    return grid;
  }, [currentMonth, visibleSummaryList]);

  const monthName = useMemo(
    () => currentMonth.toLocaleString("default", { month: "long", year: "numeric" }),
    [currentMonth]
  );

  const prevMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1));
  const nextMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1));
  const goToToday = () => {
    const now = new Date();
    setCurrentMonth(now);
    setSelectedMobileDate(formatDate(now));
  };

  // --- Musician Assignments Save / Edit / Delete ---
  const saveMusicianAssignment = async () => {
    if (!musicianDate) {
      setMusicianMessage({ text: "Please select a date.", type: "error" });
      return;
    }
    const assignments = Object.entries(musiciansPerInstrument)
      .filter(([, name]) => name.trim() !== "")
      .map(([inst, musician_name]) => ({
        date: musicianDate,
        instrument: inst,
        musician_name: musician_name.trim(),
      }));

    if (!assignments.length) {
      setMusicianMessage({ text: "Enter at least one musician.", type: "error" });
      return;
    }

    setMusicianLoading(true);
    setMusicianMessage(null);

    try {
      if (editingMusicianDate) {
        const { error: deleteError } = await supabase
          .from("musician_assignment")
          .delete()
          .eq("date", editingMusicianDate);
        if (deleteError) throw deleteError;
      }
      const { error } = await supabase.from("musician_assignment").insert(assignments);
      if (error) throw error;

      setMusicianMessage({
        text: editingMusicianDate ? "Musician lineup updated!" : "Musician assignments saved!",
        type: "success",
      });
      setMusicianDate("");
      setMusiciansPerInstrument({});
      setEditingMusicianDate(null);
      await fetchMusicianAssignments();
    } catch (err) {
      console.error(err);
      setMusicianMessage({ text: "Error saving assignments.", type: "error" });
    }

    setMusicianLoading(false);
  };

  const deleteMusician = async (targetDate: string) => {
    if (!window.confirm("Delete all musicians for this date?")) return;
    const { error } = await supabase.from("musician_assignment").delete().eq("date", targetDate);
    if (error) {
      setMusicianMessage({ text: "Error deleting assignments.", type: "error" });
    } else {
      setMusicianMessage({ text: "Assignments deleted.", type: "success" });
      await fetchMusicianAssignments();
    }
  };

  const editMusician = (targetDate: string) => {
    const assignmentsForDate = musicianAssignments.filter((m) => m.date === targetDate);
    const newMap: { [key: string]: string } = {};
    assignmentsForDate.forEach((m) => {
      newMap[m.instrument] = m.musician_name;
    });
    setMusicianDate(targetDate);
    setMusiciansPerInstrument(newMap);
    setEditingMusicianDate(targetDate);
    setMusicianMessage(null);
    musicianFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const copyLineupToClipboard = async (targetDate: string) => {
    const assigns = musicianAssignments.filter((m) => m.date === targetDate);
    const lines = [
      `🎸 LCOC Praise Team Lineup`,
      `📅 ${formatReadableDate(targetDate)}`,
      "",
      ...INSTRUMENTS.map((inst) => {
        const m = assigns.find((a) => a.instrument === inst);
        return `• ${inst}: ${m ? m.musician_name : "—"}`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedDate(targetDate);
      setTimeout(() => setCopiedDate((prev) => (prev === targetDate ? null : prev)), 2000);
    } catch {
      setMusicianMessage({ text: "Could not copy lineup. Please copy manually.", type: "error" });
    }
  };

  // --- Sorted upcoming lineup dates (soonest first) ---
  const sortedAssignmentDates = useMemo(
    () => Array.from(new Set(musicianAssignments.map((m) => m.date))).sort((a, b) => a.localeCompare(b)),
    [musicianAssignments]
  );

  // --- Suggestions for musician inputs based on who is AVAILABLE on musicianDate ---
  const availableNamesForMusicianDate = useMemo(() => {
    if (!musicianDate) return [] as Availability[];
    return summaryList.filter((e) => e.date === musicianDate && e.available);
  }, [summaryList, musicianDate]);

  const selectedDayEntries = useMemo(
    () =>
      visibleSummaryList
        .filter((e) => e.date === selectedMobileDate)
        .sort((a, b) => Number(b.available) - Number(a.available) || b.id - a.id),
    [visibleSummaryList, selectedMobileDate]
  );

  const myUpcomingCount = useMemo(() => {
    if (!myName.trim()) return 0;
    return summaryList.filter((e) => e.full_name.toLowerCase() === myName.trim().toLowerCase()).length;
  }, [summaryList, myName]);

  const totalAvailableCount = useMemo(
    () => summaryList.filter((e) => e.available).length,
    [summaryList]
  );

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-[#090d16] via-[#120d17] to-[#070b12] text-slate-100 overflow-x-hidden pb-12 selection:bg-amber-500 selection:text-slate-950">
      <NavbarTopRight />

      <main className="max-w-5xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 space-y-6 sm:space-y-8">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 uppercase tracking-wider mb-1">
              <span>🎄</span>
              <span>Team Schedule • Christmas Edition</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-amber-200 via-white to-amber-300 bg-clip-text text-transparent">
              Availability &amp; Lineup
            </h1>
            <p className="text-xs sm:text-sm text-slate-300/85 mt-1">
              Submit your upcoming service &amp; Christmas schedule availability and view assigned musicians.
            </p>
          </div>

          <button
            type="button"
            onClick={refreshAll}
            disabled={refreshing}
            className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-amber-400/25 text-xs sm:text-sm font-medium text-amber-200 transition cursor-pointer disabled:opacity-50"
          >
            {refreshing ? "Refreshing..." : "↻ Refresh"}
          </button>
        </div>

        {/* Quick Stats Strip */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-xl bg-slate-900/75 border border-emerald-400/20 px-3 py-2.5 sm:px-4 sm:py-3">
            <p className="text-[11px] text-slate-400">Available Entries</p>
            <p className="text-lg sm:text-2xl font-extrabold text-emerald-300">{totalAvailableCount}</p>
          </div>
          <div className="rounded-xl bg-slate-900/75 border border-amber-400/20 px-3 py-2.5 sm:px-4 sm:py-3">
            <p className="text-[11px] text-slate-400">My Upcoming</p>
            <p className="text-lg sm:text-2xl font-extrabold text-amber-300">{myUpcomingCount}</p>
          </div>
          <div className="rounded-xl bg-slate-900/75 border border-white/10 px-3 py-2.5 sm:px-4 sm:py-3">
            <p className="text-[11px] text-slate-400">Saved Lineups</p>
            <p className="text-lg sm:text-2xl font-extrabold text-slate-100">{sortedAssignmentDates.length}</p>
          </div>
        </div>

        {/* --- 1. Availability Submission Card --- */}
        <section
          ref={availabilityFormRef}
          className="scroll-mt-4 rounded-2xl bg-slate-900/85 border border-amber-400/25 p-4 sm:p-6 shadow-[0_10px_35px_rgba(0,0,0,0.45)] backdrop-blur-md"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base sm:text-lg font-bold text-amber-200 flex items-center gap-2">
              <span>✨</span>
              <span>{editingId ? "Edit Availability" : "Submit My Availability"}</span>
            </h2>
            {editingId && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/35">
                Editing Entry
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
            <div>
              <label htmlFor="avail-date" className="block text-xs font-medium text-amber-200/80 mb-1">
                Service / Rehearsal Date
              </label>
              <input
                id="avail-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
              />
            </div>

            <div>
              <label htmlFor="avail-name" className="block text-xs font-medium text-amber-200/80 mb-1">
                Your Name
              </label>
              <input
                id="avail-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                disabled={!!editingId}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 disabled:opacity-60 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
              />
            </div>

            <div>
              <label htmlFor="avail-instrument" className="block text-xs font-medium text-amber-200/80 mb-1">
                Instrument (Optional)
              </label>
              <select
                id="avail-instrument"
                value={instrument}
                onChange={(e) => setInstrument(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
              >
                <option value="">-- Vocals / None --</option>
                {INSTRUMENTS.map((inst) => (
                  <option key={inst} value={inst}>
                    {inst}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Available / Unavailable Segmented Toggle */}
            <div className="inline-flex rounded-xl p-1 bg-slate-950/70 border border-white/10 self-start">
              <button
                type="button"
                onClick={() => setAvailable(true)}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  available
                    ? "bg-emerald-500/25 text-emerald-200 border border-emerald-400/45"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                ✓ Available
              </button>
              <button
                type="button"
                onClick={() => setAvailable(false)}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  !available
                    ? "bg-rose-500/25 text-rose-200 border border-rose-400/45"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                ✕ Not Available
              </button>
            </div>

            <div className="flex gap-2 w-full sm:w-auto">
              {editingId && (
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-medium transition cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                onClick={saveAvailability}
                disabled={!date || !fullName.trim() || loading}
                className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-amber-600 to-emerald-600 hover:brightness-110 disabled:opacity-50 text-white text-sm font-semibold shadow-lg shadow-amber-950/40 transition cursor-pointer"
              >
                {loading ? "Saving..." : editingId ? "Update Entry" : "Save Availability"}
              </button>
            </div>
          </div>

          {message && (
            <p
              role="alert"
              aria-live="polite"
              className={`mt-3 text-xs sm:text-sm px-3 py-2 rounded-lg border ${
                message.type === "success"
                  ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/35"
                  : "bg-rose-500/15 text-rose-200 border-rose-400/35"
              }`}
            >
              {message.text}
            </p>
          )}
        </section>

        {/* --- 2. Calendar Section --- */}
        <section className="rounded-2xl bg-slate-900/85 border border-amber-400/25 p-4 sm:p-6 shadow-[0_10px_35px_rgba(0,0,0,0.45)] backdrop-blur-md">
          {/* Month Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={prevMonth}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-400/20 text-amber-100 text-xs sm:text-sm font-medium transition cursor-pointer"
              >
                ← Prev
              </button>
              <button
                type="button"
                onClick={goToToday}
                className="px-2.5 py-2 rounded-xl bg-slate-800/70 hover:bg-slate-700 border border-white/10 text-emerald-300 text-xs font-semibold transition cursor-pointer"
              >
                Today
              </button>
            </div>

            <h2 className="text-base sm:text-xl font-bold text-amber-200 flex items-center gap-1.5 order-first sm:order-none w-full sm:w-auto justify-center">
              <span>🎄</span>
              <span>{monthName}</span>
            </h2>

            <button
              type="button"
              onClick={nextMonth}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-400/20 text-amber-100 text-xs sm:text-sm font-medium transition cursor-pointer"
            >
              Next →
            </button>
          </div>

          {/* Legend & Filter Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-300/85 mb-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/30 border border-amber-400" />
                Your Schedule
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/30 border border-emerald-400" />
                Today / Available
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500/30 border border-rose-400" />
                Unavailable
              </span>
            </div>

            {myName && (
              <button
                type="button"
                onClick={() => setShowOnlyMine((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                  showOnlyMine
                    ? "bg-amber-500/25 text-amber-200 border-amber-400/45"
                    : "bg-slate-800/70 text-slate-300 border-white/10 hover:border-amber-400/30"
                }`}
              >
                {showOnlyMine ? "Showing: Mine Only" : "Filter: Show Mine"}
              </button>
            )}
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 text-center text-[11px] sm:text-xs font-semibold text-amber-200/80 mb-1.5">
            {WEEKDAYS.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div className="space-y-1">
            {calendarGrid.map((week, i) => (
              <div key={i} className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {week.map((cell, j) => {
                  if (!cell) {
                    return (
                      <div
                        key={j}
                        className="min-h-[52px] md:min-h-[120px] rounded-lg sm:rounded-xl bg-slate-950/45 border border-white/5"
                      />
                    );
                  }

                  const hasMe = cell.entries.some((e) => e.full_name === myName && myName !== "");
                  const isTodayCell = cell.dateStr === todayStr;
                  const isSelectedMobile = cell.dateStr === selectedMobileDate;

                  return (
                    <div
                      key={j}
                      onClick={() => setSelectedMobileDate(cell.dateStr)}
                      className={`min-h-[52px] md:min-h-[120px] rounded-lg sm:rounded-xl p-1.5 sm:p-2 flex flex-col justify-between border transition cursor-pointer md:cursor-default ${
                        hasMe
                          ? "bg-amber-500/15 border-amber-400/55"
                          : isTodayCell
                            ? "bg-emerald-500/15 border-emerald-400/55"
                            : "bg-slate-800/65 border-white/10 hover:border-amber-400/30"
                      } ${isSelectedMobile ? "ring-2 ring-amber-400 md:ring-0" : ""}`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          className={`text-xs font-bold ${
                            isTodayCell ? "text-emerald-300" : hasMe ? "text-amber-300" : "text-slate-200"
                          }`}
                        >
                          {cell.dayNumber}
                        </span>
                        {cell.entries.length > 0 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/25 font-semibold leading-none">
                            {cell.entries.length}
                          </span>
                        )}
                      </div>

                      {/* Mobile Compact Dots */}
                      <div className="flex md:hidden flex-wrap gap-0.5 mt-1">
                        {cell.entries.slice(0, 4).map((e) => (
                          <span
                            key={e.id}
                            className={`w-1.5 h-1.5 rounded-full ${
                              !e.available
                                ? "bg-rose-400"
                                : e.full_name === myName
                                  ? "bg-amber-400"
                                  : "bg-emerald-400"
                            }`}
                          />
                        ))}
                      </div>

                      {/* Desktop Full Entries List */}
                      <div className="hidden md:block overflow-y-auto max-h-36 w-full mt-1.5 space-y-1.5 pr-0.5">
                        {cell.entries.map((e) => (
                          <div
                            key={e.id}
                            className={`p-1.5 rounded-lg border text-[11px] ${
                              e.available
                                ? "bg-slate-900/85 border-white/10"
                                : "bg-rose-950/40 border-rose-400/30 opacity-85"
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-1 mb-0.5">
                              {e.instrument && (
                                <span
                                  className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-medium ${instrumentBadgeStyle(
                                    e.instrument
                                  )}`}
                                >
                                  {e.instrument}
                                </span>
                              )}
                              {!e.available && (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 border border-rose-400/35 text-[9px] font-semibold">
                                  Unavailable
                                </span>
                              )}
                            </div>
                            <p
                              className={`font-semibold truncate ${
                                e.available ? "text-slate-100" : "text-rose-200 line-through decoration-rose-400/60"
                              }`}
                            >
                              {e.full_name}
                            </p>
                            {e.full_name === myName && (
                              <div className="flex gap-2 mt-1 pt-1 border-t border-white/10">
                                <button
                                  type="button"
                                  onClick={() => startEdit(e)}
                                  className="text-emerald-300 hover:underline font-medium cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteAvailability(e.id)}
                                  className="text-rose-300 hover:underline font-medium cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Mobile Selected Date Drawer/Panel */}
          <div className="md:hidden mt-4 pt-4 border-t border-amber-400/15">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-sm font-bold text-amber-200">
                {selectedMobileDate ? formatReadableDate(selectedMobileDate) : "Select a date"}
              </h3>
              <span className="text-xs text-slate-400">
                {selectedDayEntries.filter((e) => e.available).length} available
              </span>
            </div>

            {selectedDayEntries.length === 0 ? (
              <p className="text-xs text-slate-400 bg-slate-800/45 border border-white/5 rounded-xl p-3 text-center">
                No team members listed for this date yet.
              </p>
            ) : (
              <div className="space-y-2">
                {selectedDayEntries.map((e) => (
                  <div
                    key={e.id}
                    className={`flex items-center justify-between p-3 rounded-xl border ${
                      e.available
                        ? "bg-slate-800/75 border-amber-400/15"
                        : "bg-rose-950/30 border-rose-400/25"
                    }`}
                  >
                    <div>
                      <p
                        className={`text-sm font-semibold ${
                          e.available ? "text-white" : "text-rose-200 line-through decoration-rose-400/60"
                        }`}
                      >
                        {e.full_name}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-medium ${instrumentBadgeStyle(
                            e.instrument
                          )}`}
                        >
                          {e.instrument || "Vocals / General"}
                        </span>
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                            e.available
                              ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/35"
                              : "bg-rose-500/15 text-rose-200 border-rose-400/35"
                          }`}
                        >
                          {e.available ? "Available" : "Unavailable"}
                        </span>
                      </div>
                    </div>

                    {e.full_name === myName && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(e)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-200 border border-emerald-400/35 text-xs font-medium"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteAvailability(e.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-200 border border-rose-400/35 text-xs font-medium"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* --- 3. Musician Assignments Section --- */}
        <section
          ref={musicianFormRef}
          className="scroll-mt-4 rounded-2xl bg-slate-900/85 border border-amber-400/25 p-4 sm:p-6 shadow-[0_10px_35px_rgba(0,0,0,0.45)] backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-amber-200 flex items-center gap-2">
                <span>🎸</span>
                <span>Musician Assignments</span>
              </h2>
              <p className="text-xs text-slate-300/80 mt-0.5">
                Assign instruments for upcoming worship services. Pick from available team suggestions once a date is selected.
              </p>
            </div>
            {editingMusicianDate && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/35">
                Editing {formatReadableDate(editingMusicianDate)}
              </span>
            )}
          </div>

          <div className="mb-3">
            <label htmlFor="musician-date" className="block text-xs font-medium text-amber-200/80 mb-1">
              Assignment Date
            </label>
            <input
              id="musician-date"
              type="date"
              value={musicianDate}
              onChange={(e) => setMusicianDate(e.target.value)}
              className="w-full sm:max-w-xs px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
            />
          </div>

          {/* Native autocomplete suggestions from available members on musicianDate */}
          {INSTRUMENTS.map((inst) => {
            const suggestions = availableNamesForMusicianDate.filter(
              (e) => !e.instrument || e.instrument === inst
            );
            return (
              <datalist key={inst} id={`suggest-${inst}`}>
                {suggestions.map((s) => (
                  <option key={s.id} value={s.full_name} />
                ))}
              </datalist>
            );
          })}

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mb-4">
            {INSTRUMENTS.map((inst) => (
              <div key={inst}>
                <label
                  htmlFor={`inst-${inst}`}
                  className="block text-xs font-semibold text-amber-100/90 mb-1"
                >
                  {inst}
                </label>
                <input
                  id={`inst-${inst}`}
                  type="text"
                  list={`suggest-${inst}`}
                  placeholder={`Assign ${inst}...`}
                  value={musiciansPerInstrument[inst] || ""}
                  onChange={(e) =>
                    setMusiciansPerInstrument((prev) => ({ ...prev, [inst]: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={saveMusicianAssignment}
              disabled={!musicianDate || musicianLoading}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 disabled:opacity-50 text-white text-sm font-semibold shadow-lg shadow-emerald-950/40 transition cursor-pointer"
            >
              {musicianLoading ? "Saving..." : editingMusicianDate ? "Update Lineup" : "Save Lineup"}
            </button>
            {editingMusicianDate && (
              <button
                type="button"
                onClick={() => {
                  setEditingMusicianDate(null);
                  setMusicianDate("");
                  setMusiciansPerInstrument({});
                  setMusicianMessage(null);
                }}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-medium transition cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          {musicianMessage && (
            <p
              role="alert"
              aria-live="polite"
              className={`mt-3 text-xs sm:text-sm px-3 py-2 rounded-lg border ${
                musicianMessage.type === "success"
                  ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/35"
                  : "bg-rose-500/15 text-rose-200 border-rose-400/35"
              }`}
            >
              {musicianMessage.text}
            </p>
          )}

          {/* Saved Musician Lineups (soonest first) */}
          {sortedAssignmentDates.length > 0 && (
            <div className="mt-6 space-y-3">
              {sortedAssignmentDates.map((assignDate) => {
                const assigns = musicianAssignments.filter((m) => m.date === assignDate);
                return (
                  <div
                    key={assignDate}
                    className="rounded-xl p-4 bg-slate-800/65 border border-amber-400/15 hover:border-amber-400/35 transition"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2 border-b border-white/10">
                      <span className="font-bold text-sm sm:text-base text-amber-200">
                        {formatReadableDate(assignDate)}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => copyLineupToClipboard(assignDate)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-200 border border-amber-400/35 text-xs font-medium hover:bg-amber-500/25 transition cursor-pointer"
                        >
                          {copiedDate === assignDate ? "✓ Copied!" : "Copy Lineup"}
                        </button>
                        <button
                          type="button"
                          onClick={() => editMusician(assignDate)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-200 border border-emerald-400/35 text-xs font-medium hover:bg-emerald-500/25 transition cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMusician(assignDate)}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-200 border border-rose-400/35 text-xs font-medium hover:bg-rose-500/25 transition cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {INSTRUMENTS.map((inst) => {
                        const m = assigns.find((a) => a.instrument === inst);
                        return (
                          <div
                            key={inst}
                            className={`px-3 py-2 rounded-lg border text-xs sm:text-sm flex items-center justify-between ${
                              m
                                ? instrumentBadgeStyle(inst)
                                : "bg-slate-900/50 text-slate-500 border-white/5"
                            }`}
                          >
                            <span className="font-semibold">{inst}</span>
                            <span className={m ? "text-white font-medium" : "text-slate-600"}>
                              {m ? m.musician_name : "—"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}