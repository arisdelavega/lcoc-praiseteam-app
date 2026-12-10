"use client";

import { supabase } from "../../lib/supabaseClient";
import { useState, useEffect } from "react";
import NavbarTopRight from "../../components/NavbarTopRight";

type SongItem = {
  id: string;
  title: string;
  lyrics?: string | null;
  original_key?: string | null;
};

type SetlistSongRow = {
  id?: number;
  song_id: string;
  position?: number;
  songs: SongItem | SongItem[] | null;
};

type SetlistItem = {
  id: string;
  date: string;
  name: string | null;
  drummer: string | null;
  guitar: string | null;
  acoustic: string | null;
  piano: string | null;
  bass: string | null;
  setlist_songs: SetlistSongRow[];
};

function getSongObj(s: SetlistSongRow): SongItem | null {
  if (!s.songs) return null;
  return Array.isArray(s.songs) ? s.songs[0] || null : s.songs;
}

function formatReadableDate(dateStr: string) {
  if (!dateStr) return "No date";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

export default function SetlistsPage() {
  const [songs, setSongs] = useState<SongItem[]>([]);
  const [selectedSongs, setSelectedSongs] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [setlists, setSetlists] = useState<SetlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingCreate, setSavingCreate] = useState(false);
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [reorderedIds, setReorderedIds] = useState<string[]>([]);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [songSearch, setSongSearch] = useState("");
  const [setlistSearch, setSetlistSearch] = useState("");

  // Musicians (Create)
  const [drummer, setDrummer] = useState("");
  const [guitar, setGuitar] = useState("");
  const [acoustic, setAcoustic] = useState("");
  const [piano, setPiano] = useState("");
  const [bass, setBass] = useState("");

  // Edit Modal State
  const [editingSetlist, setEditingSetlist] = useState<SetlistItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editSelectedSongs, setEditSelectedSongs] = useState<string[]>([]);
  const [originalSongs, setOriginalSongs] = useState<string[]>([]);
  const [editSongSearch, setEditSongSearch] = useState("");
  const [editDrummer, setEditDrummer] = useState("");
  const [editGuitar, setEditGuitar] = useState("");
  const [editAcoustic, setEditAcoustic] = useState("");
  const [editPiano, setEditPiano] = useState("");
  const [editBass, setEditBass] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Expanded setlist
  const [expandedSetlist, setExpandedSetlist] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    const { data: songData } = await supabase
      .from("songs")
      .select("id, title, lyrics, original_key")
      .order("title", { ascending: true });
    setSongs(songData || []);

    const { data: setlistData } = await supabase
      .from("setlists")
      .select(
        "id, date, name, drummer, guitar, acoustic, piano, bass, setlist_songs(id, song_id, position, songs(id, title, lyrics, original_key))"
      )
      .order("date", { ascending: false });

    const normalized = ((setlistData as SetlistItem[]) || []).map((sl) => ({
      ...sl,
      setlist_songs: [...(sl.setlist_songs || [])].sort(
        (a, b) => (a.position ?? 0) - (b.position ?? 0)
      ),
    }));

    setSetlists(normalized);
    setLoading(false);
  }

  async function createSetlist() {
    if (!name.trim() && !date) {
      setMessage({ type: "error", text: "Please enter a setlist name or date." });
      return;
    }

    setSavingCreate(true);
    setMessage(null);

    const { data: setlist, error } = await supabase
      .from("setlists")
      .insert([
        {
          date: date || null,
          name: name.trim() || "Untitled Setlist",
          drummer: drummer.trim() || null,
          guitar: guitar.trim() || null,
          acoustic: acoustic.trim() || null,
          piano: piano.trim() || null,
          bass: bass.trim() || null,
        },
      ])
      .select()
      .single();

    if (error || !setlist) {
      setMessage({ type: "error", text: "Failed to create setlist." });
      setSavingCreate(false);
      return;
    }

    if (selectedSongs.length > 0) {
      const rows = selectedSongs.map((songId, index) => ({
        setlist_id: setlist.id,
        song_id: songId,
        position: index,
      }));
      await supabase.from("setlist_songs").insert(rows);
    }

    setMessage({ type: "success", text: "Setlist created successfully!" });
    setDate("");
    setName("");
    setSelectedSongs([]);
    setSongSearch("");
    setDrummer("");
    setGuitar("");
    setAcoustic("");
    setPiano("");
    setBass("");
    setExpandedSetlist(setlist.id);
    setSavingCreate(false);
    await loadData();
  }

  async function deleteSetlist(id: string) {
    if (!window.confirm("Are you sure you want to delete this setlist?")) return;
    const { error } = await supabase.from("setlists").delete().eq("id", id);
    if (error) {
      setMessage({ type: "error", text: "Failed to delete setlist." });
      return;
    }
    setMessage({ type: "success", text: "Setlist deleted." });
    if (expandedSetlist === id) setExpandedSetlist(null);
    await loadData();
  }

  function openEditModal(setlist: SetlistItem) {
    setEditingSetlist(setlist);
    setEditName(setlist.name || "");
    setEditDate(setlist.date || "");
    const songIds = (setlist.setlist_songs || []).map((s) => s.song_id);
    setEditSelectedSongs(songIds);
    setOriginalSongs(songIds);
    setEditSongSearch("");
    setEditDrummer(setlist.drummer || "");
    setEditGuitar(setlist.guitar || "");
    setEditAcoustic(setlist.acoustic || "");
    setEditPiano(setlist.piano || "");
    setEditBass(setlist.bass || "");
  }

  async function saveEdit() {
    if (!editingSetlist) return;
    setSavingEdit(true);
    setMessage(null);

    const { error: updateError } = await supabase
      .from("setlists")
      .update({
        name: editName.trim() || "Untitled Setlist",
        date: editDate || null,
        drummer: editDrummer.trim() || null,
        guitar: editGuitar.trim() || null,
        acoustic: editAcoustic.trim() || null,
        piano: editPiano.trim() || null,
        bass: editBass.trim() || null,
      })
      .eq("id", editingSetlist.id);

    if (updateError) {
      setMessage({ type: "error", text: "Failed to update setlist." });
      setSavingEdit(false);
      return;
    }

    const isSongsChanged =
      originalSongs.length !== editSelectedSongs.length ||
      !originalSongs.every((id, idx) => id === editSelectedSongs[idx]);

    if (isSongsChanged) {
      await supabase.from("setlist_songs").delete().eq("setlist_id", editingSetlist.id);

      if (editSelectedSongs.length > 0) {
        const rows = editSelectedSongs.map((songId, index) => ({
          setlist_id: editingSetlist.id,
          song_id: songId,
          position: index,
        }));
        await supabase.from("setlist_songs").insert(rows);
      }
    }

    setMessage({ type: "success", text: "Setlist updated!" });
    setEditingSetlist(null);
    setSavingEdit(false);
    await loadData();
  }

  function moveSong(setlistId: string, idx: number, direction: "up" | "down") {
    setSetlists((prev) =>
      prev.map((sl) => {
        if (sl.id !== setlistId) return sl;
        const newSongs = [...sl.setlist_songs];
        if (direction === "up" && idx > 0) {
          [newSongs[idx - 1], newSongs[idx]] = [newSongs[idx], newSongs[idx - 1]];
        } else if (direction === "down" && idx < newSongs.length - 1) {
          [newSongs[idx + 1], newSongs[idx]] = [newSongs[idx], newSongs[idx + 1]];
        } else {
          return sl;
        }
        return { ...sl, setlist_songs: newSongs };
      })
    );
    setReorderedIds((prev) => (prev.includes(setlistId) ? prev : [...prev, setlistId]));
  }

  async function saveSongOrder(setlist: SetlistItem) {
    setSavingOrderId(setlist.id);
    setMessage(null);

    try {
      await supabase.from("setlist_songs").delete().eq("setlist_id", setlist.id);
      const rows = setlist.setlist_songs.map((s, index) => ({
        setlist_id: setlist.id,
        song_id: s.song_id,
        position: index,
      }));
      if (rows.length > 0) {
        const { error } = await supabase.from("setlist_songs").insert(rows);
        if (error) throw error;
      }
      setReorderedIds((prev) => prev.filter((id) => id !== setlist.id));
      setMessage({ type: "success", text: "Song order saved!" });
      await loadData();
    } catch {
      setMessage({ type: "error", text: "Failed to save song order." });
    } finally {
      setSavingOrderId(null);
    }
  }

  async function exportSetlistToWord(setlist: SetlistItem) {
    const { Document, Packer, Paragraph, TextRun } = await import("docx");
    const { saveAs } = await import("file-saver");

    const paragraphs: any[] = [];

    paragraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: setlist.name || "Untitled Setlist",
            bold: true,
            size: 32,
          }),
        ],
        spacing: { after: 200 },
      })
    );

    paragraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `Date: ${setlist.date ? formatReadableDate(setlist.date) : "-"}`,
            italics: true,
          }),
        ],
        spacing: { after: 200 },
      })
    );

    paragraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text:
              `Guitar: ${setlist.guitar || "-"} | ` +
              `Drummer: ${setlist.drummer || "-"} | ` +
              `Piano: ${setlist.piano || "-"} | ` +
              `Acoustic: ${setlist.acoustic || "-"} | ` +
              `Bass: ${setlist.bass || "-"}`,
          }),
        ],
        spacing: { after: 350 },
      })
    );

    (setlist.setlist_songs || []).forEach((s, index) => {
      const song = getSongObj(s);
      if (!song) return;

      const keyLabel = song.original_key ? ` (Key: ${song.original_key})` : "";
      paragraphs.push(
        new Paragraph({
          children: [
            new TextRun({
              text: `${index + 1}. ${song.title}${keyLabel}`,
              bold: true,
            }),
          ],
          spacing: { before: 250, after: 100 },
        })
      );

      if (song.lyrics) {
        String(song.lyrics)
          .split("\n")
          .forEach((line: string) => {
            paragraphs.push(
              new Paragraph({
                children: [new TextRun({ text: line })],
              })
            );
          });
      }
    });

    const doc = new Document({
      sections: [{ children: paragraphs }],
    });

    const blob = await Packer.toBlob(doc);
    saveAs(blob, `${setlist.name || "setlist"}.docx`);
  }

  const filteredSongs = songs.filter((song) =>
    song.title.toLowerCase().includes(songSearch.toLowerCase())
  );

  const filteredEditSongs = songs.filter((song) =>
    song.title.toLowerCase().includes(editSongSearch.toLowerCase())
  );

  const filteredSetlists = setlists.filter((sl) => {
    const q = setlistSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (sl.name || "").toLowerCase().includes(q) ||
      (sl.date || "").toLowerCase().includes(q) ||
      (sl.drummer || "").toLowerCase().includes(q) ||
      (sl.guitar || "").toLowerCase().includes(q) ||
      (sl.piano || "").toLowerCase().includes(q) ||
      (sl.bass || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-slate-100 overflow-x-hidden pb-14 selection:bg-indigo-500 selection:text-white">
      <NavbarTopRight />

      <main className="max-w-4xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 space-y-6 sm:space-y-8">
        <div>
          <span className="inline-block text-xs font-medium text-indigo-400 uppercase tracking-wider mb-1">
            Worship Lineup
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Setlists & Lineups
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Plan service lineups, assign instruments, arrange song order, and export to Word.
          </p>
        </div>

        {message && (
          <div
            className={`text-xs sm:text-sm px-4 py-3 rounded-xl border ${
              message.type === "success"
                ? "bg-emerald-500/10 text-emerald-300 border-emerald-400/30"
                : "bg-rose-500/10 text-rose-300 border-rose-400/30"
            }`}
          >
            {message.text}
          </div>
        )}

        <section className="rounded-2xl bg-slate-900/80 border border-white/10 p-4 sm:p-6 shadow-xl backdrop-blur-md">
          <h2 className="text-base sm:text-lg font-bold text-white mb-4">Create New Setlist</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Service Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Setlist Title</label>
              <input
                type="text"
                placeholder="e.g. Sunday Morning Worship"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
              />
            </div>
          </div>

          <div className="mb-4">
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Musicians Assigned
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              <input
                type="text"
                placeholder="Drummer"
                value={drummer}
                onChange={(e) => setDrummer(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
              />
              <input
                type="text"
                placeholder="Electric Guitar"
                value={guitar}
                onChange={(e) => setGuitar(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
              />
              <input
                type="text"
                placeholder="Acoustic Guitar"
                value={acoustic}
                onChange={(e) => setAcoustic(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
              />
              <input
                type="text"
                placeholder="Piano / Keys"
                value={piano}
                onChange={(e) => setPiano(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
              />
              <input
                type="text"
                placeholder="Bass"
                value={bass}
                onChange={(e) => setBass(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
              />
            </div>
          </div>

          <div className="mb-4">
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-400">
                Select Songs ({selectedSongs.length} selected)
              </label>
              {selectedSongs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedSongs([])}
                  className="text-xs text-rose-400 hover:underline cursor-pointer"
                >
                  Clear selection
                </button>
              )}
            </div>

            <input
              type="text"
              placeholder="Search songs by title..."
              value={songSearch}
              onChange={(e) => setSongSearch(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 mb-2 focus:outline-none focus:border-indigo-400"
            />

            <div className="max-h-48 overflow-y-auto rounded-xl border border-white/10 bg-slate-950/60 p-2 space-y-1">
              {filteredSongs.length === 0 ? (
                <p className="text-xs text-slate-500 py-3 text-center">No matching songs found.</p>
              ) : (
                filteredSongs.map((song) => {
                  const checked = selectedSongs.includes(song.id);
                  return (
                    <label
                      key={song.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm cursor-pointer transition ${
                        checked
                          ? "bg-indigo-500/20 text-indigo-200 border border-indigo-400/30"
                          : "hover:bg-white/5 text-slate-200"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedSongs((prev) =>
                                prev.includes(song.id) ? prev : [...prev, song.id]
                              );
                            } else {
                              setSelectedSongs((prev) => prev.filter((id) => id !== song.id));
                            }
                          }}
                          className="w-4 h-4 rounded accent-indigo-500 shrink-0"
                        />
                        <span className="truncate font-medium">{song.title}</span>
                      </span>
                      {song.original_key && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-white/10 shrink-0">
                          Key: {song.original_key}
                        </span>
                      )}
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={createSetlist}
            disabled={savingCreate}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold shadow-lg shadow-indigo-600/20 transition cursor-pointer"
          >
            {savingCreate ? "Saving Setlist..." : "Save Setlist"}
          </button>
        </section>

        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-lg sm:text-xl font-bold text-white">
              Saved Setlists ({filteredSetlists.length})
            </h2>
            <input
              type="text"
              placeholder="Filter setlists by title, date, or musician..."
              value={setlistSearch}
              onChange={(e) => setSetlistSearch(e.target.value)}
              className="w-full sm:w-72 px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
            />
          </div>

          {loading ? (
            <div className="rounded-2xl bg-slate-900/70 border border-white/10 p-8 text-center text-sm text-slate-400 animate-pulse">
              Loading setlists...
            </div>
          ) : filteredSetlists.length === 0 ? (
            <div className="rounded-2xl bg-slate-900/70 border border-white/10 p-8 text-center text-sm text-slate-400">
              No setlists found.
            </div>
          ) : (
            filteredSetlists.map((setlist) => {
              const isExpanded = expandedSetlist === setlist.id;
              const hasReorder = reorderedIds.includes(setlist.id);

              return (
                <article
                  key={setlist.id}
                  className="rounded-2xl bg-slate-900/80 border border-white/10 p-4 sm:p-6 shadow-lg backdrop-blur-md transition"
                >
                  <div
                    onClick={() => setExpandedSetlist(isExpanded ? null : setlist.id)}
                    className="flex items-start justify-between gap-3 cursor-pointer select-none"
                  >
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-lg font-bold text-indigo-300 truncate">
                        {setlist.name || "Untitled Setlist"}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-400">
                        <span>{formatReadableDate(setlist.date)}</span>
                        <span>•</span>
                        <span>{setlist.setlist_songs?.length || 0} songs</span>
                      </div>
                    </div>

                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-white/10 text-xs text-slate-300 shrink-0">
                      {isExpanded ? "Hide ▲" : "View ▼"}
                    </span>
                  </div>

                  {isExpanded && (
                    <div className="mt-4 pt-4 border-t border-white/10 space-y-4">
                      <div className="flex flex-wrap gap-2 text-xs">
                        {[
                          { label: "Guitar", val: setlist.guitar },
                          { label: "Drummer", val: setlist.drummer },
                          { label: "Piano", val: setlist.piano },
                          { label: "Acoustic", val: setlist.acoustic },
                          { label: "Bass", val: setlist.bass },
                        ].map((m) => (
                          <span
                            key={m.label}
                            className="px-2.5 py-1 rounded-lg bg-slate-800/90 border border-white/10 text-slate-200"
                          >
                            <span className="text-slate-400">{m.label}:</span>{" "}
                            <span className="font-semibold">{m.val || "—"}</span>
                          </span>
                        ))}
                      </div>

                      {setlist.setlist_songs && setlist.setlist_songs.length > 0 ? (
                        <ol className="space-y-3">
                          {setlist.setlist_songs.map((s, idx) => {
                            const song = getSongObj(s);
                            if (!song) return null;

                            return (
                              <li
                                key={`${s.song_id}-${idx}`}
                                className="rounded-xl bg-slate-800/60 border border-white/10 p-3 sm:p-4"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                                        #{idx + 1}
                                      </span>
                                      <p className="font-semibold text-sm sm:text-base text-white">
                                        {song.title}
                                      </p>
                                      {song.original_key && (
                                        <span className="text-[11px] px-2 py-0.5 rounded bg-slate-900 text-amber-300 border border-amber-400/20">
                                          Key: {song.original_key}
                                        </span>
                                      )}
                                    </div>

                                    {song.lyrics && (
                                      <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-200 bg-slate-950/70 p-3 rounded-lg mt-2.5 border border-white/5 leading-relaxed">
                                        {song.lyrics}
                                      </pre>
                                    )}
                                  </div>

                                  <div className="flex flex-col gap-1 shrink-0">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => moveSong(setlist.id, idx, "up")}
                                      aria-label="Move song up"
                                      className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-30 text-xs font-bold transition cursor-pointer"
                                    >
                                      ↑
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === setlist.setlist_songs.length - 1}
                                      onClick={() => moveSong(setlist.id, idx, "down")}
                                      aria-label="Move song down"
                                      className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-30 text-xs font-bold transition cursor-pointer"
                                    >
                                      ↓
                                    </button>
                                  </div>
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                      ) : (
                        <p className="text-xs text-slate-400">No songs attached to this setlist.</p>
                      )}

                      <div className="flex flex-wrap gap-2.5 pt-1">
                        {hasReorder && (
                          <button
                            type="button"
                            onClick={() => saveSongOrder(setlist)}
                            disabled={savingOrderId === setlist.id}
                            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
                          >
                            {savingOrderId === setlist.id ? "Saving Order..." : "Save Song Order"}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => exportSetlistToWord(setlist)}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
                        >
                          Export Word (.docx)
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => openEditModal(setlist)}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-400/30 text-xs sm:text-sm font-medium transition cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSetlist(setlist.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-400/30 text-xs sm:text-sm font-medium transition cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </section>
      </main>

      {editingSetlist && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-50">
          <div className="bg-slate-900 rounded-2xl p-4 sm:p-6 w-full max-w-lg max-h-[90dvh] overflow-y-auto shadow-2xl border border-white/15">
            <h2 className="text-lg sm:text-xl font-bold mb-4 text-white">Edit Setlist</h2>

            <div className="space-y-2.5 mb-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Date</label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Setlist Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
              <input
                type="text"
                placeholder="Drummer"
                value={editDrummer}
                onChange={(e) => setEditDrummer(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-400"
              />
              <input
                type="text"
                placeholder="Guitar"
                value={editGuitar}
                onChange={(e) => setEditGuitar(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-400"
              />
              <input
                type="text"
                placeholder="Acoustic"
                value={editAcoustic}
                onChange={(e) => setEditAcoustic(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-400"
              />
              <input
                type="text"
                placeholder="Piano"
                value={editPiano}
                onChange={(e) => setEditPiano(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-400"
              />
              <input
                type="text"
                placeholder="Bass"
                value={editBass}
                onChange={(e) => setEditBass(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-400"
              />
            </div>

            <input
              type="text"
              placeholder="Search songs..."
              value={editSongSearch}
              onChange={(e) => setEditSongSearch(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white mb-2 focus:outline-none focus:border-indigo-400"
            />

            <div className="max-h-44 overflow-y-auto rounded-xl border border-white/10 bg-slate-950/60 p-2 mb-4 space-y-1">
              {filteredEditSongs.map((song) => {
                const checked = editSelectedSongs.includes(song.id);
                return (
                  <label
                    key={song.id}
                    className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-white/5 text-sm cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setEditSelectedSongs((prev) =>
                            prev.includes(song.id) ? prev : [...prev, song.id]
                          );
                        } else {
                          setEditSelectedSongs((prev) => prev.filter((id) => id !== song.id));
                        }
                      }}
                      className="w-4 h-4 rounded accent-indigo-500"
                    />
                    <span className="truncate">{song.title}</span>
                  </label>
                );
              })}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSetlist(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-medium transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveEdit}
                disabled={savingEdit}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold transition cursor-pointer"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}