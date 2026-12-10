"use client";

import { useState, useEffect } from "react";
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

const INSTRUMENTS = ["Drum", "Bass", "Guitar", "Acoustic", "Organ", "Pinagkitran"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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

  // Musician Assignments state
  const [musicianDate, setMusicianDate] = useState<string>("");
  const [musiciansPerInstrument, setMusiciansPerInstrument] = useState<{ [key: string]: string }>({});
  const [musicianLoading, setMusicianLoading] = useState<boolean>(false);
  const [musicianMessage, setMusicianMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [musicianAssignments, setMusicianAssignments] = useState<MusicianAssignment[]>([]);
  const [editingMusicianDate, setEditingMusicianDate] = useState<string | null>(null);

  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [selectedMobileDate, setSelectedMobileDate] = useState<string>("");

  useEffect(() => {
    const storedName = localStorage.getItem("myName");
    if (storedName) {
      setMyName(storedName);
      setFullName(storedName);
    }
    const todayStr = formatDate(new Date());
    setSelectedMobileDate(todayStr);
    fetchAllAvailability();
    fetchMusicianAssignments();
  }, []);

  // --- Local Date Formatter (YYYY-MM-DD) ---
  const formatDate = (d: Date) => {
    const year = d.getFullYear();
    const month = (d.getMonth() + 1).toString().padStart(2, "0");
    const day = d.getDate().toString().padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  // --- Safe Readable Date Formatter (avoids UTC day-shift bug) ---
  const formatReadableDate = (dateStr: string) => {
    const [y, m, d] = dateStr.split("-").map(Number);
    if (!y || !m || !d) return dateStr;
    return new Date(y, m - 1, d).toLocaleDateString("en-US", {
      weekday: "short",
      month: "long",
      day: "2-digit",
      year: "numeric",
    });
  };

  // --- Fetch Availability ---
  const fetchAllAvailability = async () => {
    const today = formatDate(new Date());
    const { data, error } = await supabase
      .from("availability")
      .select("*")
      .gte("date", today)
      .order("date", { ascending: true });
    if (error) console.error(error);
    if (data) setSummaryList(data as Availability[]);
  };

  // --- Fetch Musician Assignments ---
  const fetchMusicianAssignments = async () => {
    const today = formatDate(new Date());
    const { data, error } = await supabase
      .from("musician_assignment")
      .select("*")
      .gte("date", today)
      .order("date", { ascending: true });
    if (error) console.error(error);
    if (data) setMusicianAssignments(data as MusicianAssignment[]);
  };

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
        setDate("");
        setInstrument("");
        setAvailable(true);
        fetchAllAvailability();
      }
    } else {
      const { error } = await supabase.from("availability").insert({
        user_id: null,
        date,
        available,
        full_name: fullName.trim(),
        instrument: instrument || null,
      });
      if (error) {
        setMessage({ text: "Error saving availability.", type: "error" });
      } else {
        setMessage({ text: "Availability saved!", type: "success" });
        const cleanName = fullName.trim();
        localStorage.setItem("myName", cleanName);
        setMyName(cleanName);
        setSelectedMobileDate(date);
        setDate("");
        setInstrument("");
        setAvailable(true);
        fetchAllAvailability();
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
      fetchAllAvailability();
    }
  };

  const startEdit = (entry: Availability) => {
    setEditingId(entry.id);
    setDate(entry.date);
    setInstrument(entry.instrument || "");
    setAvailable(entry.available);
    setFullName(entry.full_name);
    window.scrollTo({ top: 0, behavior: "smooth" });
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
  const generateMonthGrid = (month: Date) => {
    const year = month.getFullYear();
    const mon = month.getMonth();
    const firstDay = new Date(year, mon, 1);
    const lastDay = new Date(year, mon + 1, 0);

    type DayCell = { dateStr: string; dayNumber: number; entries: Availability[] } | null;
    const grid: DayCell[][] = [];
    let week: DayCell[] = [];

    for (let i = 0; i < firstDay.getDay(); i++) week.push(null);

    for (let day = 1; day <= lastDay.getDate(); day++) {
      const dateStr = formatDate(new Date(year, mon, day));
      const entries = summaryList
        .filter((e) => e.date === dateStr)
        .sort((a, b) => b.id - a.id);
      week.push({ dateStr, dayNumber: day, entries });
      if (week.length === 7) {
        grid.push(week);
        week = [];
      }
    }
    while (week.length < 7 && week.length !== 0) week.push(null);
    if (week.length) grid.push(week);

    return grid;
  };

  const calendarGrid = generateMonthGrid(currentMonth);
  const monthName = currentMonth.toLocaleString("default", { month: "long", year: "numeric" });
  const todayStr = formatDate(new Date());

  const prevMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1));
  const nextMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1));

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
        await supabase.from("musician_assignment").delete().eq("date", editingMusicianDate);
      }
      const { error } = await supabase.from("musician_assignment").insert(assignments);
      if (error) throw error;
      setMusicianMessage({ text: "Musician assignments saved!", type: "success" });
      setMusicianDate("");
      setMusiciansPerInstrument({});
      setEditingMusicianDate(null);
      fetchMusicianAssignments();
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
      fetchMusicianAssignments();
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
  };

  const instrumentBadgeStyle = (inst: string | null) => {
    switch (inst) {
      case "Drum":
        return "bg-rose-500/15 text-rose-300 border-rose-400/30";
      case "Bass":
        return "bg-emerald-500/15 text-emerald-300 border-emerald-400/30";
      case "Guitar":
        return "bg-amber-500/15 text-amber-300 border-amber-400/30";
      case "Acoustic":
        return "bg-orange-500/15 text-orange-300 border-orange-400/30";
      case "Organ":
        return "bg-purple-500/15 text-purple-300 border-purple-400/30";
      case "Pinagkitran":
        return "bg-pink-500/15 text-pink-300 border-pink-400/30";
      default:
        return "bg-slate-700/60 text-slate-200 border-white/10";
    }
  };

  const selectedDayEntries = summaryList
    .filter((e) => e.date === selectedMobileDate)
    .sort((a, b) => b.id - a.id);

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-slate-100 overflow-x-hidden pb-12 selection:bg-indigo-500 selection:text-white">
      <NavbarTopRight />

      <main className="max-w-5xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 space-y-6 sm:space-y-8">
        {/* Page Header */}
        <div>
          <span className="inline-block text-xs font-medium text-indigo-400 uppercase tracking-wider mb-1">
            Team Schedule
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Availability & Lineup
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Submit your upcoming service availability and view assigned musicians.
          </p>
        </div>

        {/* --- 1. Availability Submission Card --- */}
        <section className="rounded-2xl bg-slate-900/80 border border-white/10 p-4 sm:p-6 shadow-xl backdrop-blur-md">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base sm:text-lg font-bold text-white">
              {editingId ? "Edit Availability" : "Submit My Availability"}
            </h2>
            {editingId && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                Editing Entry
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Service / Rehearsal Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Your Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                disabled={!!editingId}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 disabled:opacity-60 focus:outline-none focus:border-indigo-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Instrument (Optional)</label>
              <select
                value={instrument}
                onChange={(e) => setInstrument(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-400"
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
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-sm text-slate-200">
              <input
                type="checkbox"
                checked={available}
                onChange={(e) => setAvailable(e.target.checked)}
                className="w-4 h-4 rounded accent-indigo-500"
              />
              <span>I am available on this date</span>
            </label>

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
                className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold shadow-lg shadow-indigo-600/20 transition cursor-pointer"
              >
                {loading ? "Saving..." : editingId ? "Update Entry" : "Save Availability"}
              </button>
            </div>
          </div>

          {message && (
            <p
              className={`mt-3 text-xs sm:text-sm px-3 py-2 rounded-lg border ${
                message.type === "success"
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-400/30"
                  : "bg-rose-500/10 text-rose-300 border-rose-400/30"
              }`}
            >
              {message.text}
            </p>
          )}
        </section>

        {/* --- 2. Calendar Section --- */}
        <section className="rounded-2xl bg-slate-900/80 border border-white/10 p-4 sm:p-6 shadow-xl backdrop-blur-md">
          {/* Month Header */}
          <div className="flex items-center justify-between mb-4">
            <button
              type="button"
              onClick={prevMonth}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs sm:text-sm font-medium transition cursor-pointer"
            >
              ← Prev
            </button>
            <h2 className="text-base sm:text-xl font-bold text-white">{monthName}</h2>
            <button
              type="button"
              onClick={nextMonth}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs sm:text-sm font-medium transition cursor-pointer"
            >
              Next →
            </button>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 text-[11px] sm:text-xs text-slate-400 mb-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/30 border border-amber-400" />
              Your Schedule
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500/30 border border-indigo-400" />
              Today
            </span>
            <span className="md:hidden text-indigo-300 ml-auto">Tap a date to view details</span>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 text-center text-[11px] sm:text-xs font-semibold text-slate-400 mb-1.5">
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
                        className="min-h-[52px] md:min-h-[120px] rounded-lg sm:rounded-xl bg-slate-950/40 border border-white/5"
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
                          ? "bg-amber-500/15 border-amber-400/50"
                          : isTodayCell
                          ? "bg-indigo-500/15 border-indigo-400/50"
                          : "bg-slate-800/60 border-white/10 hover:border-white/20"
                      } ${isSelectedMobile ? "ring-2 ring-indigo-400 md:ring-0" : ""}`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          className={`text-xs font-bold ${
                            isTodayCell ? "text-indigo-300" : hasMe ? "text-amber-300" : "text-slate-200"
                          }`}
                        >
                          {cell.dayNumber}
                        </span>
                        {cell.entries.length > 0 && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-indigo-500/25 text-indigo-200 font-semibold">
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
                              e.full_name === myName ? "bg-amber-400" : "bg-indigo-400"
                            }`}
                          />
                        ))}
                      </div>

                      {/* Desktop Full Entries List */}
                      <div className="hidden md:block overflow-y-auto max-h-36 w-full mt-1.5 space-y-1.5 pr-0.5">
                        {cell.entries.map((e) => (
                          <div
                            key={e.id}
                            className="p-1.5 rounded-lg bg-slate-900/80 border border-white/10 text-[11px]"
                          >
                            {e.instrument && (
                              <span
                                className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-medium mb-0.5 ${instrumentBadgeStyle(
                                  e.instrument
                                )}`}
                              >
                                {e.instrument}
                              </span>
                            )}
                            <p className="font-semibold text-slate-100 truncate">{e.full_name}</p>
                            {e.full_name === myName && (
                              <div className="flex gap-2 mt-1 pt-1 border-t border-white/10">
                                <button
                                  type="button"
                                  onClick={() => startEdit(e)}
                                  className="text-emerald-400 hover:underline font-medium cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteAvailability(e.id)}
                                  className="text-rose-400 hover:underline font-medium cursor-pointer"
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
          <div className="md:hidden mt-4 pt-4 border-t border-white/10">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-sm font-bold text-white">
                {selectedMobileDate ? formatReadableDate(selectedMobileDate) : "Select a date"}
              </h3>
              <span className="text-xs text-slate-400">
                {selectedDayEntries.length} available
              </span>
            </div>

            {selectedDayEntries.length === 0 ? (
              <p className="text-xs text-slate-400 bg-slate-800/40 rounded-xl p-3 text-center">
                No team members listed for this date yet.
              </p>
            ) : (
              <div className="space-y-2">
                {selectedDayEntries.map((e) => (
                  <div
                    key={e.id}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-800/70 border border-white/10"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">{e.full_name}</p>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${instrumentBadgeStyle(
                          e.instrument
                        )}`}
                      >
                        {e.instrument || "Vocals / General"}
                      </span>
                    </div>

                    {e.full_name === myName && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(e)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 text-xs font-medium"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteAvailability(e.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-400/30 text-xs font-medium"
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
        <section className="rounded-2xl bg-slate-900/80 border border-white/10 p-4 sm:p-6 shadow-xl backdrop-blur-md">
          <div className="mb-4">
            <h2 className="text-base sm:text-lg font-bold text-white">Musician Assignments</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Assign instruments for upcoming worship services.
            </p>
          </div>

          <div className="mb-3">
            <label className="block text-xs font-medium text-slate-400 mb-1">Assignment Date</label>
            <input
              type="date"
              value={musicianDate}
              onChange={(e) => setMusicianDate(e.target.value)}
              className="w-full sm:max-w-xs px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mb-4">
            {INSTRUMENTS.map((inst) => (
              <div key={inst}>
                <label className="block text-xs font-semibold text-slate-300 mb-1">{inst}</label>
                <input
                  type="text"
                  placeholder={`Assign ${inst}...`}
                  value={musiciansPerInstrument[inst] || ""}
                  onChange={(e) =>
                    setMusiciansPerInstrument((prev) => ({ ...prev, [inst]: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={saveMusicianAssignment}
              disabled={!musicianDate || musicianLoading}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold shadow-lg shadow-emerald-600/20 transition cursor-pointer"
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
              className={`mt-3 text-xs sm:text-sm px-3 py-2 rounded-lg border ${
                musicianMessage.type === "success"
                  ? "bg-emerald-500/10 text-emerald-300 border-emerald-400/30"
                  : "bg-rose-500/10 text-rose-300 border-rose-400/30"
              }`}
            >
              {musicianMessage.text}
            </p>
          )}

          {/* Saved Musician Lineups */}
          {musicianAssignments.length > 0 && (
            <div className="mt-6 space-y-3">
              {Array.from(new Set(musicianAssignments.map((m) => m.date)))
                .sort((a, b) => b.localeCompare(a))
                .map((assignDate) => {
                  const assigns = musicianAssignments.filter((m) => m.date === assignDate);
                  return (
                    <div
                      key={assignDate}
                      className="rounded-xl p-4 bg-slate-800/60 border border-white/10 hover:border-white/20 transition"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2 border-b border-white/10">
                        <span className="font-bold text-sm sm:text-base text-white">
                          {formatReadableDate(assignDate)}
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => editMusician(assignDate)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 text-xs font-medium hover:bg-emerald-500/25 transition cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMusician(assignDate)}
                            className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-400/30 text-xs font-medium hover:bg-rose-500/25 transition cursor-pointer"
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