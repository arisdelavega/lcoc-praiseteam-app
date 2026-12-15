"use client";

import { supabase } from "../../lib/supabaseClient";
import { useEffect, useMemo, useState } from "react";
import NavbarTopRight from "../../components/NavbarTopRight";

type Song = {
  id: string;
  title: string;
  original_key: string;
  lyrics: string;
  artist?: string | null;
  category?: string | null;
};

const CHORDS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

const ENHARMONIC_EQUIV: Record<string, string> = {
  Cb: "B",
  Db: "C#",
  "D#": "D#",
  Eb: "D#",
  Fb: "E",
  "E#": "F",
  Gb: "F#",
  Ab: "G#",
  Bb: "A#",
  "B#": "C",
};

function normalizeTabs(text: string, tabSize = 4) {
  return text.replace(/\t/g, " ".repeat(tabSize));
}

function normalizeRoot(note: string): string {
  if (!note) return note;
  const trimmed = note.trim();
  if (ENHARMONIC_EQUIV[trimmed]) return ENHARMONIC_EQUIV[trimmed];
  return trimmed;
}

function transposeChord(chord: string, steps: number): string {
  const match = chord.match(/^([A-G][b#]?)(.*)$/);
  if (!match) return chord;

  const normalized = normalizeRoot(match[1]);
  const suffix = match[2] || "";
  const index = CHORDS.indexOf(normalized);
  if (index === -1) return chord;

  const newIndex = (index + steps + CHORDS.length) % CHORDS.length;
  return CHORDS[newIndex] + suffix;
}

const chordTokenRegex =
  /^(?:[A-G][b#]?)(?:m|maj|min|dim|aug|sus\d*|add\d+|\d+)*(?:\/[A-G][b#]?)?$/i;

function isChordSequence(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;

  const tokens = trimmed.split(/\s+/);
  if (tokens.length === 0) return false;

  const validTokens = tokens.filter(
    (t) =>
      t === "/" ||
      t === "|" ||
      t === "-" ||
      t === "–" ||
      t === "—" ||
      chordTokenRegex.test(t)
  );

  return validTokens.length >= Math.ceil(tokens.length * 0.75);
}

function isChordLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;

  // Ignore bracketed headers like [Verse], [Intro]
  if (/^\[.*\]$/.test(trimmed)) {
    return false;
  }

  // If line has a section prefix with colon like "INTRO: D G D Bm A D", check the part after ":"
  const colonMatch = trimmed.match(/^([A-Za-z0-9\s-]+):\s*(.+)$/);
  if (colonMatch) {
    return isChordSequence(colonMatch[2]);
  }

  // Ignore standalone section labels without chords like "Intro", "Verse 1", "Chorus"
  if (/^(verse|chorus|pre-chorus|bridge|intro|outro|interlude|tag)\b/i.test(trimmed)) {
    return false;
  }

  return isChordSequence(trimmed);
}

function transposeChordPart(part: string, steps: number): string {
  const singleChordRegex =
    /([A-G][b#]?)(m|maj|min|dim|aug|sus\d*|add\d+|\d+)*/g;

  return part.replace(singleChordRegex, (match) => {
    const transposed = transposeChord(match, steps);
    // Preserve exact character width when possible so chords stay aligned over lyrics
    if (transposed.length === match.length) {
      return transposed;
    }
    if (transposed.length < match.length) {
      return transposed + " ".repeat(match.length - transposed.length);
    }
    return transposed;
  });
}

function transposeLyrics(lyrics: string, steps: number): string {
  const normalizedText = normalizeTabs(lyrics || "");
  if (steps === 0) return normalizedText;

  return normalizedText
    .split("\n")
    .map((line) => {
      if (!isChordLine(line)) return line;

      // Preserve prefix like "INTRO: " and only transpose the chord sequence after ":"
      const prefixMatch = line.match(/^(\s*[A-Za-z0-9\s-]+:\s*)(.*)$/);
      if (prefixMatch) {
        return prefixMatch[1] + transposeChordPart(prefixMatch[2], steps);
      }

      return transposeChordPart(line, steps);
    })
    .join("\n");
}

function getTransposeSteps(original: string, target: string): number {
  const origNormalized = normalizeRoot(original || "");
  const targetNormalized = normalizeRoot(target || "");

  const origIndex = CHORDS.indexOf(origNormalized);
  const targetIndex = CHORDS.indexOf(targetNormalized);

  if (origIndex === -1 || targetIndex === -1) return 0;
  return (targetIndex - origIndex + CHORDS.length) % CHORDS.length;
}

export default function SongsPage() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [openSongId, setOpenSongId] = useState<string | null>(null);
  const [targetKey, setTargetKey] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");

  useEffect(() => {
    async function loadSongs() {
      setLoading(true);
      setErrorMsg(null);
      const { data, error } = await supabase.from("songs").select("*");
      if (error) {
        console.error("Supabase error:", error.message);
        setErrorMsg("Unable to load songs right now. Please try again.");
      } else {
        setSongs((data as Song[]) || []);
      }
      setLoading(false);
    }
    loadSongs();
  }, []);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(
        songs
          .map((s) => (s.category || "").trim())
          .filter((c) => c.length > 0)
      )
    );
    return unique.sort((a, b) => a.localeCompare(b));
  }, [songs]);

  const filteredSongs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return songs
      .filter((song) => {
        const matchesCategory =
          selectedCategory === "ALL" ||
          (song.category || "").trim().toLowerCase() === selectedCategory.toLowerCase();
        if (!matchesCategory) return false;

        if (!q) return true;
        const searchable = `${song.title || ""} ${song.artist || ""} ${song.category || ""} ${
          song.original_key || ""
        }`.toLowerCase();
        return searchable.includes(q);
      })
      .sort((a, b) => (a.title || "").localeCompare(b.title || ""));
  }, [songs, searchTerm, selectedCategory]);

  function handleToggleSong(songId: string) {
    setOpenSongId((prev) => {
      const next = prev === songId ? null : songId;
      if (next !== prev) {
        setTargetKey(null);
      }
      return next;
    });
  }

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-[#090d16] via-[#120d17] to-[#070b12] text-slate-100 overflow-x-hidden pb-14 selection:bg-amber-500 selection:text-slate-950">
      <NavbarTopRight />

      <main className="max-w-4xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 space-y-6">
        {/* Header */}
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 uppercase tracking-wider mb-1">
            <span>🎄</span>
            <span>Worship Repertoire • Christmas Edition</span>
          </span>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-amber-200 via-white to-amber-300 bg-clip-text text-transparent">
              Song Bank
            </h1>
            <span className="text-xs sm:text-sm text-amber-200/80 font-medium">
              {filteredSongs.length} {filteredSongs.length === 1 ? "song" : "songs"}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-300/85 mt-1">
            Search Christmas &amp; worship songs, view lyrics and chords, and transpose to your preferred key.
          </p>
        </div>

        {/* Search & Category Filter */}
        <section className="rounded-2xl bg-slate-900/85 border border-amber-400/25 p-4 sm:p-5 shadow-[0_10px_35px_rgba(0,0,0,0.45)] backdrop-blur-md space-y-3">
          <div className="relative">
            <input
              type="text"
              placeholder="Search title, artist, category, or key..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-4 py-2.5 pr-10 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-200 text-xs cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          {categories.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory("ALL")}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  selectedCategory === "ALL"
                    ? "bg-gradient-to-r from-red-600 via-amber-600 to-emerald-600 text-white border-amber-300/50 shadow-sm"
                    : "bg-slate-800/80 text-slate-300 border-white/10 hover:bg-slate-700"
                }`}
              >
                All
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    selectedCategory === cat
                      ? "bg-amber-500 text-slate-950 border-amber-300 shadow-sm"
                      : "bg-slate-800/80 text-slate-300 border-white/10 hover:bg-slate-700"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Songs List */}
        {loading ? (
          <div className="rounded-2xl bg-slate-900/75 border border-amber-400/20 p-8 text-center text-sm text-amber-200/80 animate-pulse">
            ✨ Loading songs...
          </div>
        ) : errorMsg ? (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-400/35 p-6 text-center text-sm text-rose-200">
            {errorMsg}
          </div>
        ) : filteredSongs.length === 0 ? (
          <div className="rounded-2xl bg-slate-900/75 border border-amber-400/20 p-8 text-center text-sm text-slate-300">
            No songs match your search.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSongs.map((song) => {
              const isOpen = openSongId === song.id;
              const activeKey = isOpen && targetKey ? targetKey : song.original_key || "";
              const steps =
                isOpen && targetKey && song.original_key
                  ? getTransposeSteps(song.original_key, targetKey)
                  : 0;

              return (
                <article
                  key={song.id}
                  className="rounded-2xl bg-slate-900/85 border border-amber-400/20 hover:border-amber-400/40 shadow-lg backdrop-blur-md overflow-hidden transition"
                >
                  <button
                    type="button"
                    onClick={() => handleToggleSong(song.id)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-4 text-left hover:bg-white/[0.03] transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm sm:text-lg text-amber-200 truncate">
                          {song.title}
                        </span>
                        {song.original_key && (
                          <span className="text-[11px] sm:text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-800 text-amber-300 border border-amber-400/25 shrink-0">
                            Key: {song.original_key}
                          </span>
                        )}
                      </div>
                      {(song.artist || song.category) && (
                        <p className="text-xs text-slate-400 mt-0.5 truncate">
                          {[song.artist, song.category].filter(Boolean).join(" • ")}
                        </p>
                      )}
                    </div>

                    <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-amber-400/20 text-xs text-amber-200 shrink-0">
                      {isOpen ? "Hide ▲" : "Open ▼"}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="px-4 sm:px-5 py-4 border-t border-amber-400/15 space-y-4 bg-slate-950/35">
                      {/* Metadata Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                        <div className="flex flex-wrap gap-2">
                          {song.artist && (
                            <span className="px-2.5 py-1 rounded-lg bg-slate-800/85 border border-white/10">
                              Artist: <strong className="text-amber-100">{song.artist}</strong>
                            </span>
                          )}
                          {song.category && (
                            <span className="px-2.5 py-1 rounded-lg bg-slate-800/85 border border-white/10">
                              Category: <strong className="text-amber-100">{song.category}</strong>
                            </span>
                          )}
                        </div>

                        {targetKey && targetKey !== song.original_key && (
                          <button
                            type="button"
                            onClick={() => setTargetKey(null)}
                            className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-400/30 hover:bg-amber-500/25 font-medium transition cursor-pointer"
                          >
                            Reset to {song.original_key || "Original"}
                          </button>
                        )}
                      </div>

                      {/* Transpose Key Selector */}
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-semibold text-amber-200/90">
                            Transpose Key{" "}
                            {activeKey && (
                              <span className="text-emerald-300 ml-1">
                                ({activeKey}
                                {steps > 0 ? ` • +${steps} semitone${steps > 1 ? "s" : ""}` : ""})
                              </span>
                            )}
                          </span>
                        </div>

                        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
                          {CHORDS.map((key) => {
                            const isSelected = activeKey === key;
                            const isOriginal = song.original_key === key;
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() =>
                                  setTargetKey(key === song.original_key ? null : key)
                                }
                                className={`h-10 rounded-xl border text-xs sm:text-sm font-bold transition cursor-pointer flex items-center justify-center relative ${
                                  isSelected
                                    ? "bg-amber-500 text-slate-950 border-amber-300 shadow-md shadow-amber-900/35"
                                    : "bg-slate-800/90 text-slate-200 border-white/10 hover:bg-slate-700"
                                }`}
                              >
                                {key}
                                {isOriginal && !isSelected && (
                                  <span
                                    title="Original Key"
                                    className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute top-1 right-1"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Lyrics & Chords Display */}
                      <pre className="whitespace-pre font-mono text-xs sm:text-sm leading-relaxed p-3.5 sm:p-4 rounded-xl bg-[#070b12] text-amber-50/95 border border-amber-400/15 overflow-x-auto">
                        {transposeLyrics(song.lyrics || "No lyrics available.", steps)}
                      </pre>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}