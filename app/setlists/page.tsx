"use client";

import { supabase } from "../../lib/supabaseClient";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import NavbarTopRight from "../../components/NavbarTopRight";

type SongItem = {
  id: string;
  title: string;
  lyrics?: string | null;
  original_key?: string | null;
  youtube_url?: string | null;
};

type SetlistSongRow = {
  id?: number;
  song_id: string;
  position?: number;
  arrangement_note?: string | null;
  songs: SongItem | SongItem[] | null;
};

type SetlistItem = {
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
  setlist_songs: SetlistSongRow[];
};

type SungEntry = {
  date: string;
  setlistName: string;
};

type WakeLockSentinelLike = {
  release: () => Promise<void>;
};

const CACHE_KEY_SONGS = "lambac_praise_cache_songs_v1";
const CACHE_KEY_SETLISTS = "lambac_praise_cache_setlists_v1";
const CACHE_KEY_SYNCED_AT = "lambac_praise_cache_synced_at_v1";
const STAGE_FONT_KEY = "lambac_stage_font_size_v1";
const STAGE_WRAP_KEY = "lambac_stage_wrap_lines_v1";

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

function getYouTubeEmbedUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

    let videoId: string | null = null;
    if (host === "youtu.be") {
      videoId = parsed.pathname.slice(1).split("/")[0] || null;
    } else if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com"
    ) {
      if (parsed.pathname === "/watch") {
        videoId = parsed.searchParams.get("v");
      } else if (parsed.pathname.startsWith("/embed/")) {
        videoId = parsed.pathname.split("/embed/")[1]?.split("/")[0] || null;
      } else if (parsed.pathname.startsWith("/shorts/")) {
        videoId = parsed.pathname.split("/shorts/")[1]?.split("/")[0] || null;
      }
    }

    if (!videoId || !/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) return null;
    return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
  } catch {
    return null;
  }
}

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
  if (/^\[.*\]$/.test(trimmed)) return false;

  const colonMatch = trimmed.match(/^([A-Za-z0-9\s-]+):\s*(.+)$/);
  if (colonMatch) {
    return isChordSequence(colonMatch[2]);
  }

  if (/^(verse|chorus|pre-chorus|bridge|intro|outro|interlude|tag)\b/i.test(trimmed)) {
    return false;
  }

  return isChordSequence(trimmed);
}

function isSectionHeaderLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (/^\[.*\]$/.test(trimmed)) return true;
  if (/^(verse|chorus|pre-chorus|bridge|intro|outro|interlude|tag|refrain)\b/i.test(trimmed)) {
    const colonMatch = trimmed.match(/^([A-Za-z0-9\s-]+):\s*(.+)$/);
    if (colonMatch && isChordSequence(colonMatch[2])) {
      return false;
    }
    return true;
  }
  return false;
}

function renderColoredStageLyrics(lyricsText: string) {
  return lyricsText.split("\n").map((line, lineIdx) => {
    if (!line.trim()) {
      return (
        <div key={lineIdx} className="h-4">
          {"\u00A0"}
        </div>
      );
    }

    if (isSectionHeaderLine(line)) {
      return (
        <div key={lineIdx} className="text-emerald-300 font-bold tracking-wide">
          {line}
        </div>
      );
    }

    if (isChordLine(line)) {
      const prefixMatch = line.match(/^(\s*[A-Za-z0-9\s-]+:\s*)(.*)$/);
      if (prefixMatch) {
        return (
          <div key={lineIdx} className="font-bold">
            <span className="text-emerald-300">{prefixMatch[1]}</span>
            <span className="text-amber-300">{prefixMatch[2]}</span>
          </div>
        );
      }

      return (
        <div key={lineIdx} className="text-amber-300 font-bold">
          {line}
        </div>
      );
    }

    return (
      <div key={lineIdx} className="text-amber-50/95">
        {line}
      </div>
    );
  });
}

function transposeChordPart(part: string, steps: number): string {
  const singleChordRegex = /([A-G][b#]?)(m|maj|min|dim|aug|sus\d*|add\d+|\d+)*/g;

  return part.replace(singleChordRegex, (match) => {
    const transposed = transposeChord(match, steps);
    if (transposed.length === match.length) return transposed;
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

function formatShortDate(dateStr: string) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatSyncTime(isoStr: string | null) {
  if (!isoStr) return "";
  try {
    return new Date(isoStr).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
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
  const [copiedSetlistId, setCopiedSetlistId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(true);

  // Per-song Arrangement Cue drafts & saving state
  const [cueDrafts, setCueDrafts] = useState<Record<string, string>>({});
  const [savingCueKey, setSavingCueKey] = useState<string | null>(null);

  // Active inline YouTube preview (only 1 iframe loaded at a time)
  const [openVideoKey, setOpenVideoKey] = useState<string | null>(null);

  // Offline / Cache State
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  // Vocals & Musicians (Create)
  const [songLeader, setSongLeader] = useState("");
  const [backupSingers, setBackupSingers] = useState("");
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
  const [editSongLeader, setEditSongLeader] = useState("");
  const [editBackupSingers, setEditBackupSingers] = useState("");
  const [editDrummer, setEditDrummer] = useState("");
  const [editGuitar, setEditGuitar] = useState("");
  const [editAcoustic, setEditAcoustic] = useState("");
  const [editPiano, setEditPiano] = useState("");
  const [editBass, setEditBass] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete Protection Modal State
  const [deleteTarget, setDeleteTarget] = useState<SetlistItem | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Expanded setlist
  const [expandedSetlist, setExpandedSetlist] = useState<string | null>(null);

  // Tablet / Stage Mode State
  const [stageSetlist, setStageSetlist] = useState<SetlistItem | null>(null);
  const [stageSongIndex, setStageSongIndex] = useState(0);
  const [stageTargetKey, setStageTargetKey] = useState<string | null>(null);
  const [stageFontSize, setStageFontSize] = useState<number>(18);
  const [stageWrapLines, setStageWrapLines] = useState<boolean>(true);
  const [autoScroll, setAutoScroll] = useState<boolean>(false);
  const [scrollSpeed, setScrollSpeed] = useState<number>(1);
  const stageScrollRef = useRef<HTMLDivElement | null>(null);
  const stagePillStripRef = useRef<HTMLDivElement | null>(null);
  const stagePillRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const createFormRef = useRef<HTMLElement | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  const songHistoryById = useMemo(() => {
    const map: Record<string, SungEntry[]> = {};
    for (const sl of setlists) {
      if (!sl.date) continue;
      for (const row of sl.setlist_songs || []) {
        const sId = row.song_id || getSongObj(row)?.id;
        if (!sId) continue;
        if (!map[sId]) map[sId] = [];
        map[sId].push({
          date: sl.date,
          setlistName: sl.name || "Worship Service",
        });
      }
    }
    Object.keys(map).forEach((sId) => {
      map[sId].sort((a, b) => b.date.localeCompare(a.date));
    });
    return map;
  }, [setlists]);

  const getLastSungBefore = useCallback(
    (songId: string, referenceDate?: string): SungEntry | null => {
      const entries = songHistoryById[songId] || [];
      if (entries.length === 0) return null;
      if (!referenceDate) return entries[0];
      return entries.find((e) => e.date < referenceDate) || null;
    },
    [songHistoryById]
  );

  const hydrateFromCache = useCallback(() => {
    try {
      const cachedSongsRaw = window.localStorage.getItem(CACHE_KEY_SONGS);
      const cachedSetlistsRaw = window.localStorage.getItem(CACHE_KEY_SETLISTS);
      const cachedSyncedAt = window.localStorage.getItem(CACHE_KEY_SYNCED_AT);

      if (cachedSongsRaw) {
        const parsedSongs = JSON.parse(cachedSongsRaw);
        if (Array.isArray(parsedSongs)) setSongs(parsedSongs);
      }
      if (cachedSetlistsRaw) {
        const parsedSetlists = JSON.parse(cachedSetlistsRaw);
        if (Array.isArray(parsedSetlists)) setSetlists(parsedSetlists);
      }
      if (cachedSyncedAt) setLastSyncedAt(cachedSyncedAt);

      return Boolean(cachedSetlistsRaw);
    } catch {
      return false;
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      const hasCache = hydrateFromCache();
      setIsOfflineMode(true);
      if (!hasCache) {
        setMessage({
          type: "error",
          text: "No internet connection and no offline cached setlists found on this device yet.",
        });
      }
      setLoading(false);
      return;
    }

    try {
      const [{ data: songData, error: songError }, { data: setlistData, error: setlistError }] =
        await Promise.all([
          supabase
            .from("songs")
            .select("id, title, lyrics, original_key, youtube_url")
            .order("title", { ascending: true }),
          supabase
            .from("setlists")
            .select(
              "id, date, name, song_leader, backup_singers, drummer, guitar, acoustic, piano, bass, setlist_songs(id, song_id, position, arrangement_note, songs(id, title, lyrics, original_key, youtube_url))"
            )
            .order("date", { ascending: false }),
        ]);

      if (songError || setlistError) {
        throw songError || setlistError;
      }

      const cleanSongs = songData || [];
      const normalized = ((setlistData as SetlistItem[]) || []).map((sl) => ({
        ...sl,
        setlist_songs: [...(sl.setlist_songs || [])].sort(
          (a, b) => (a.position ?? 0) - (b.position ?? 0)
        ),
      }));

      const initialCues: Record<string, string> = {};
      for (const sl of normalized) {
        (sl.setlist_songs || []).forEach((row, idx) => {
          const key = row.id ? `id-${row.id}` : `${sl.id}-${row.song_id}-${idx}`;
          initialCues[key] = row.arrangement_note || "";
        });
      }

      setSongs(cleanSongs);
      setSetlists(normalized);
      setCueDrafts(initialCues);
      setIsOfflineMode(false);

      const nowIso = new Date().toISOString();
      setLastSyncedAt(nowIso);
      try {
        window.localStorage.setItem(CACHE_KEY_SONGS, JSON.stringify(cleanSongs));
        window.localStorage.setItem(CACHE_KEY_SETLISTS, JSON.stringify(normalized));
        window.localStorage.setItem(CACHE_KEY_SYNCED_AT, nowIso);
      } catch {
        // Ignore storage quota issues
      }
    } catch {
      const hasCache = hydrateFromCache();
      setIsOfflineMode(true);
      if (!hasCache) {
        setMessage({
          type: "error",
          text: "Unable to connect to server and no cached setlists found.",
        });
      }
    } finally {
      setLoading(false);
    }
  }, [hydrateFromCache]);

  // Load saved Stage Mode preferences + initial data
  useEffect(() => {
    try {
      const savedFont = window.localStorage.getItem(STAGE_FONT_KEY);
      if (savedFont) {
        const parsed = Number(savedFont);
        if (parsed >= 14 && parsed <= 34) setStageFontSize(parsed);
      }
      const savedWrap = window.localStorage.getItem(STAGE_WRAP_KEY);
      if (savedWrap === "true" || savedWrap === "false") {
        setStageWrapLines(savedWrap === "true");
      }
    } catch {
      // Ignore
    }

    hydrateFromCache();
    loadData();

    const handleOnline = () => {
      setIsOfflineMode(false);
      loadData();
    };
    const handleOffline = () => {
      setIsOfflineMode(true);
      hydrateFromCache();
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [hydrateFromCache, loadData]);

  // Persist Stage Mode preferences
  useEffect(() => {
    try {
      window.localStorage.setItem(STAGE_FONT_KEY, String(stageFontSize));
      window.localStorage.setItem(STAGE_WRAP_KEY, String(stageWrapLines));
    } catch {
      // Ignore
    }
  }, [stageFontSize, stageWrapLines]);

  // Screen WakeLock for Stage Mode
  useEffect(() => {
    let active = true;

    async function requestWakeLock() {
      if (!stageSetlist) return;
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
        };
        if (nav.wakeLock?.request) {
          wakeLockRef.current = await nav.wakeLock.request("screen");
        }
      } catch {
        // Ignore
      }
    }

    if (stageSetlist && active) {
      requestWakeLock();
    } else if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }

    return () => {
      active = false;
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [stageSetlist]);

  // Auto-scroll loop
  useEffect(() => {
    if (!stageSetlist || !autoScroll) return;

    const intervalMs = 45;
    const pxPerTick = scrollSpeed === 1 ? 0.6 : scrollSpeed === 2 ? 1.2 : 2.0;

    const timer = window.setInterval(() => {
      const el = stageScrollRef.current;
      if (!el) return;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) {
        setAutoScroll(false);
        return;
      }
      el.scrollTop += pxPerTick;
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [stageSetlist, autoScroll, scrollSpeed]);

  // Filter valid songs strictly so index never desyncs if a song row is missing/null
  const validStageRows = useMemo(
    () => (stageSetlist?.setlist_songs || []).filter((row) => Boolean(getSongObj(row))),
    [stageSetlist]
  );

  const stageSongsList = useMemo(
    () => validStageRows.map((row) => getSongObj(row) as SongItem),
    [validStageRows]
  );

  // Auto-scroll active song pill into view whenever song changes
  useEffect(() => {
    if (!stageSetlist) return;
    const activeBtn = stagePillRefs.current[stageSongIndex];
    if (activeBtn) {
      activeBtn.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
    }
  }, [stageSetlist, stageSongIndex]);

  const selectStageSong = useCallback((index: number) => {
    setAutoScroll(false);
    setStageSongIndex(index);
    setStageTargetKey(null);
    if (stageScrollRef.current) stageScrollRef.current.scrollTop = 0;
  }, []);

  const closeStageMode = useCallback(() => {
    setAutoScroll(false);
    setStageSetlist(null);
    setStageTargetKey(null);
  }, []);

  // Keyboard shortcuts for Stage Mode, Edit Modal, & Delete Modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (stageSetlist) {
          closeStageMode();
        } else if (editingSetlist) {
          setEditingSetlist(null);
        } else if (deleteTarget) {
          setDeleteTarget(null);
          setDeleteConfirmText("");
        }
        return;
      }

      if (!stageSetlist || isTyping) return;

      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (stageSongIndex < stageSongsList.length - 1) {
          selectStageSong(stageSongIndex + 1);
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (stageSongIndex > 0) {
          selectStageSong(stageSongIndex - 1);
        }
      } else if (e.key === " ") {
        e.preventDefault();
        setAutoScroll((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    stageSetlist,
    stageSongIndex,
    stageSongsList.length,
    editingSetlist,
    deleteTarget,
    closeStageMode,
    selectStageSong,
  ]);

  function openStageMode(setlist: SetlistItem, startIndex = 0) {
    setOpenVideoKey(null);
    setStageSetlist(setlist);
    setStageSongIndex(startIndex);
    setStageTargetKey(null);
    setAutoScroll(false);
    if (stageScrollRef.current) stageScrollRef.current.scrollTop = 0;
  }

  function reuseSetlistAsTemplate(setlist: SetlistItem) {
    setName(`${setlist.name || "Worship Service"} (Copy)`);
    setDate("");
    setSongLeader(setlist.song_leader || "");
    setBackupSingers(setlist.backup_singers || "");
    setDrummer(setlist.drummer || "");
    setGuitar(setlist.guitar || "");
    setAcoustic(setlist.acoustic || "");
    setPiano(setlist.piano || "");
    setBass(setlist.bass || "");
    setSelectedSongs((setlist.setlist_songs || []).map((r) => r.song_id));
    setShowCreateForm(true);
    setMessage({
      type: "success",
      text: "Setlist copied to the form above! Pick a new date and click Save Setlist.",
    });
    window.setTimeout(() => {
      createFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  }

  async function saveArrangementCue(
    setlistId: string,
    row: SetlistSongRow,
    draftKey: string
  ) {
    if (isOfflineMode) {
      setMessage({ type: "error", text: "Cannot save arrangement cue while offline." });
      return;
    }

    const noteVal = (cueDrafts[draftKey] ?? "").trim() || null;
    setSavingCueKey(draftKey);
    setMessage(null);

    let query = supabase.from("setlist_songs").update({ arrangement_note: noteVal });
    if (row.id) {
      query = query.eq("id", row.id);
    } else {
      query = query.eq("setlist_id", setlistId).eq("song_id", row.song_id);
    }

    const { error } = await query;

    if (error) {
      setMessage({ type: "error", text: "Failed to save song arrangement cue." });
    } else {
      setSetlists((prev) =>
        prev.map((sl) => {
          if (sl.id !== setlistId) return sl;
          return {
            ...sl,
            setlist_songs: sl.setlist_songs.map((r) =>
              (row.id && r.id === row.id) || (!row.id && r.song_id === row.song_id)
                ? { ...r, arrangement_note: noteVal }
                : r
            ),
          };
        })
      );
      setMessage({ type: "success", text: "Arrangement cue saved!" });
    }

    setSavingCueKey(null);
  }

  async function createSetlist() {
    if (isOfflineMode) {
      setMessage({ type: "error", text: "Cannot create setlist while offline." });
      return;
    }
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
          song_leader: songLeader.trim() || null,
          backup_singers: backupSingers.trim() || null,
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
    setSongLeader("");
    setBackupSingers("");
    setDrummer("");
    setGuitar("");
    setAcoustic("");
    setPiano("");
    setBass("");
    setExpandedSetlist(setlist.id);
    setSavingCreate(false);
    await loadData();
  }

  function openDeleteModal(setlist: SetlistItem) {
    if (isOfflineMode) {
      setMessage({ type: "error", text: "Cannot delete setlist while offline." });
      return;
    }
    setDeleteTarget(setlist);
    setDeleteConfirmText("");
  }

  async function confirmDeleteSetlist() {
    if (!deleteTarget) return;
    if (deleteConfirmText.trim().toUpperCase() !== "DELETE") return;

    setDeletingId(deleteTarget.id);
    setMessage(null);

    const { error } = await supabase
      .from("setlists")
      .delete()
      .eq("id", deleteTarget.id);

    if (error) {
      setMessage({ type: "error", text: "Failed to delete setlist." });
      setDeletingId(null);
      return;
    }

    setMessage({
      type: "success",
      text: `"${deleteTarget.name || "Untitled Setlist"}" deleted.`,
    });
    if (expandedSetlist === deleteTarget.id) setExpandedSetlist(null);
    setDeleteTarget(null);
    setDeleteConfirmText("");
    setDeletingId(null);
    await loadData();
  }

  function openEditModal(setlist: SetlistItem) {
    if (isOfflineMode) {
      setMessage({ type: "error", text: "Editing is disabled while offline." });
      return;
    }
    setEditingSetlist(setlist);
    setEditName(setlist.name || "");
    setEditDate(setlist.date || "");
    const songIds = (setlist.setlist_songs || []).map((s) => s.song_id);
    setEditSelectedSongs(songIds);
    setOriginalSongs(songIds);
    setEditSongSearch("");
    setEditSongLeader(setlist.song_leader || "");
    setEditBackupSingers(setlist.backup_singers || "");
    setEditDrummer(setlist.drummer || "");
    setEditGuitar(setlist.guitar || "");
    setEditAcoustic(setlist.acoustic || "");
    setEditPiano(setlist.piano || "");
    setEditBass(setlist.bass || "");
  }

  async function saveEdit() {
    if (!editingSetlist) return;
    if (isOfflineMode) {
      setMessage({ type: "error", text: "Cannot save changes while offline." });
      return;
    }
    setSavingEdit(true);
    setMessage(null);

    const { error: updateError } = await supabase
      .from("setlists")
      .update({
        name: editName.trim() || "Untitled Setlist",
        date: editDate || null,
        song_leader: editSongLeader.trim() || null,
        backup_singers: editBackupSingers.trim() || null,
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
      const noteBySongId: Record<string, string | null | undefined> = {};
      for (const r of editingSetlist.setlist_songs || []) {
        noteBySongId[r.song_id] = r.arrangement_note;
      }

      const { error: delError } = await supabase
        .from("setlist_songs")
        .delete()
        .eq("setlist_id", editingSetlist.id);

      if (delError) {
        setMessage({ type: "error", text: "Failed to update song list." });
        setSavingEdit(false);
        return;
      }

      if (editSelectedSongs.length > 0) {
        const rows = editSelectedSongs.map((songId, index) => ({
          setlist_id: editingSetlist.id,
          song_id: songId,
          position: index,
          arrangement_note: noteBySongId[songId] || null,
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
    if (isOfflineMode) {
      setMessage({ type: "error", text: "Cannot save song order while offline." });
      return;
    }
    setSavingOrderId(setlist.id);
    setMessage(null);

    try {
      const { error: deleteError } = await supabase
        .from("setlist_songs")
        .delete()
        .eq("setlist_id", setlist.id);
      if (deleteError) throw deleteError;

      const rows = setlist.setlist_songs.map((s, index) => ({
        setlist_id: setlist.id,
        song_id: s.song_id,
        position: index,
        arrangement_note: s.arrangement_note || null,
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

  async function handleCopyForGC(setlist: SetlistItem) {
    const lines: string[] = [];
    lines.push(`*LAMBAC PRAISE TEAM LINEUP*`);
    lines.push(`*${setlist.name || "Worship Service"}*`);
    lines.push(`Date: ${setlist.date ? formatReadableDate(setlist.date) : "TBA"}`);
    lines.push(``);

    lines.push(`*VOCALS*`);
    lines.push(`- Song Leader: ${setlist.song_leader || "-"}`);
    lines.push(`- Backup: ${setlist.backup_singers || "-"}`);
    lines.push(``);

    lines.push(`*MUSICIANS*`);
    lines.push(`- Drums: ${setlist.drummer || "-"}`);
    lines.push(`- Electric Guitar: ${setlist.guitar || "-"}`);
    lines.push(`- Acoustic Guitar: ${setlist.acoustic || "-"}`);
    lines.push(`- Piano / Keys: ${setlist.piano || "-"}`);
    lines.push(`- Bass: ${setlist.bass || "-"}`);
    lines.push(``);

    lines.push(`*SONG LINEUP*`);
    const songRows = setlist.setlist_songs || [];
    if (songRows.length === 0) {
      lines.push(`No songs added yet.`);
    } else {
      songRows.forEach((row, idx) => {
        const s = getSongObj(row);
        if (!s) return;
        const keyTxt = s.original_key ? ` (Key: ${s.original_key})` : "";
        const cueTxt = row.arrangement_note ? ` - Cue: ${row.arrangement_note}` : "";
        lines.push(`${idx + 1}. ${s.title}${keyTxt}${cueTxt}`);
      });
    }

    lines.push(``);
    lines.push(`View chords & Stage Mode: https://lcoc-praiseteam-app.vercel.app/`);

    const formattedText = lines.join("\n");

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(formattedText);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = formattedText;
        textArea.style.position = "fixed";
        textArea.style.left = "-999999px";
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
      }

      setCopiedSetlistId(setlist.id);
      setMessage({
        type: "success",
        text: "Lineup copied! Ready to paste in GC.",
      });
      setTimeout(() => {
        setCopiedSetlistId((prev) => (prev === setlist.id ? null : prev));
      }, 2500);
    } catch {
      setMessage({
        type: "error",
        text: "Unable to copy automatically. Please try again.",
      });
    }
  }

  async function exportSetlistToWord(setlist: SetlistItem) {
    const { Document, Packer, Paragraph, TextRun } = await import("docx");
    const { saveAs } = await import("file-saver");

    const paragraphs: InstanceType<typeof Paragraph>[] = [];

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
        spacing: { after: 150 },
      })
    );

    paragraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text:
              `Song Leader: ${setlist.song_leader || "-"} | ` +
              `Backup: ${setlist.backup_singers || "-"}`,
            bold: true,
          }),
        ],
        spacing: { after: 120 },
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
          spacing: { before: 250, after: 80 },
        })
      );

      if (s.arrangement_note) {
        paragraphs.push(
          new Paragraph({
            children: [
              new TextRun({
                text: `Cue / Note: ${s.arrangement_note}`,
                italics: true,
                color: "B45309",
              }),
            ],
            spacing: { after: 100 },
          })
        );
      }

      if (song.lyrics) {
        normalizeTabs(String(song.lyrics))
          .split("\n")
          .forEach((line: string) => {
            if (!line.trim()) {
              paragraphs.push(
                new Paragraph({
                  children: [new TextRun({ text: "", font: "Consolas", size: 21 })],
                })
              );
              return;
            }

            if (isSectionHeaderLine(line)) {
              paragraphs.push(
                new Paragraph({
                  children: [
                    new TextRun({
                      text: line,
                      bold: true,
                      color: "0E7490",
                      font: "Consolas",
                      size: 21,
                    }),
                  ],
                })
              );
              return;
            }

            if (isChordLine(line)) {
              const prefixMatch = line.match(/^(\s*[A-Za-z0-9\s-]+:\s*)(.*)$/);
              if (prefixMatch) {
                paragraphs.push(
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: prefixMatch[1],
                        bold: true,
                        color: "0E7490",
                        font: "Consolas",
                        size: 21,
                      }),
                      new TextRun({
                        text: prefixMatch[2],
                        bold: true,
                        color: "B45309",
                        font: "Consolas",
                        size: 21,
                      }),
                    ],
                  })
                );
                return;
              }

              paragraphs.push(
                new Paragraph({
                  children: [
                    new TextRun({
                      text: line,
                      bold: true,
                      color: "B45309",
                      font: "Consolas",
                      size: 21,
                    }),
                  ],
                })
              );
              return;
            }

            paragraphs.push(
              new Paragraph({
                children: [
                  new TextRun({
                    text: line,
                    color: "111827",
                    font: "Consolas",
                    size: 21,
                  }),
                ],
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

  const filteredSongs = useMemo(
    () =>
      songs.filter((song) =>
        song.title.toLowerCase().includes(songSearch.toLowerCase())
      ),
    [songs, songSearch]
  );

  const filteredEditSongs = useMemo(
    () =>
      songs.filter((song) =>
        song.title.toLowerCase().includes(editSongSearch.toLowerCase())
      ),
    [songs, editSongSearch]
  );

  const filteredSetlists = useMemo(() => {
    const q = setlistSearch.trim().toLowerCase();
    if (!q) return setlists;
    return setlists.filter(
      (sl) =>
        (sl.name || "").toLowerCase().includes(q) ||
        (sl.date || "").toLowerCase().includes(q) ||
        (sl.song_leader || "").toLowerCase().includes(q) ||
        (sl.backup_singers || "").toLowerCase().includes(q) ||
        (sl.drummer || "").toLowerCase().includes(q) ||
        (sl.guitar || "").toLowerCase().includes(q) ||
        (sl.piano || "").toLowerCase().includes(q) ||
        (sl.bass || "").toLowerCase().includes(q)
    );
  }, [setlists, setlistSearch]);

  const currentStageRow = validStageRows[stageSongIndex] || null;
  const currentStageSong = currentStageRow ? getSongObj(currentStageRow) : null;
  const currentStageCue = currentStageRow?.arrangement_note || "";

  const stageActiveKey =
    currentStageSong && stageTargetKey
      ? stageTargetKey
      : currentStageSong?.original_key || "";
  const stageSteps =
    currentStageSong && stageTargetKey && currentStageSong.original_key
      ? getTransposeSteps(currentStageSong.original_key, stageTargetKey)
      : 0;
  const stageRenderedLyrics = currentStageSong
    ? transposeLyrics(currentStageSong.lyrics || "No lyrics available.", stageSteps)
    : "";

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-[#090d16] via-[#120d17] to-[#070b12] text-slate-100 pb-14 selection:bg-amber-500 selection:text-slate-950">
      <NavbarTopRight />

      <main className="max-w-4xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 space-y-6 sm:space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 uppercase tracking-wider mb-1">
              <span>🎄</span>
              <span>Worship Lineup • Christmas Edition</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-amber-200 via-white to-amber-300 bg-clip-text text-transparent">
              Setlists &amp; Lineups
            </h1>
            <p className="text-xs sm:text-sm text-slate-300/85 mt-1">
              Assign song leaders &amp; musicians, set per-song arrangement cues, practice with reference links, and launch Stage Mode.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-amber-400/25 text-xs sm:text-sm font-medium text-amber-200 transition cursor-pointer disabled:opacity-50"
            >
              {loading ? "Syncing..." : "↻ Sync"}
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-xs sm:text-sm font-semibold text-amber-200 transition cursor-pointer"
            >
              {showCreateForm ? "Hide Form" : "+ New Setlist"}
            </button>
          </div>
        </div>

        {isOfflineMode && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm px-4 py-3 rounded-xl border bg-amber-500/15 text-amber-200 border-amber-400/35">
            <div className="flex items-center gap-2 font-medium">
              <span className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <span>
                Offline Mode • Showing Cached Setlists
                {lastSyncedAt ? ` (Last synced: ${formatSyncTime(lastSyncedAt)})` : ""}
              </span>
            </div>
            <button
              type="button"
              onClick={loadData}
              className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/30 text-xs font-semibold cursor-pointer"
            >
              Retry Sync
            </button>
          </div>
        )}

        {message && (
          <div
            role="alert"
            aria-live="polite"
            className={`flex items-center justify-between gap-3 text-xs sm:text-sm px-4 py-3 rounded-xl border ${
              message.type === "success"
                ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/35"
                : "bg-rose-500/15 text-rose-200 border-rose-400/35"
            }`}
          >
            <span>{message.text}</span>
            <button
              type="button"
              onClick={() => setMessage(null)}
              aria-label="Dismiss message"
              className="text-current opacity-70 hover:opacity-100 font-bold cursor-pointer shrink-0"
            >
              ×
            </button>
          </div>
        )}

        {/* Create New Setlist (Collapsible) */}
        {showCreateForm && (
          <section
            ref={createFormRef}
            className="scroll-mt-4 rounded-2xl bg-slate-900/85 border border-amber-400/25 p-4 sm:p-6 shadow-[0_10px_35px_rgba(0,0,0,0.45)] backdrop-blur-md"
          >
            <h2 className="text-base sm:text-lg font-bold text-amber-200 mb-4 flex items-center gap-2">
              <span>✨</span>
              <span>Create New Setlist</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div>
                <label className="block text-xs font-medium text-amber-200/80 mb-1">Service Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-amber-200/80 mb-1">Setlist Title</label>
                <input
                  type="text"
                  placeholder="e.g. Christmas Sunday Worship"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="mb-3">
              <label className="block text-xs font-medium text-amber-200/80 mb-1.5">
                Vocals Assigned
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Song Leader"
                  value={songLeader}
                  onChange={(e) => setSongLeader(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800/90 border border-amber-400/20 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <input
                  type="text"
                  placeholder="Backup Singers (e.g. Ate Joyce, ...)"
                  value={backupSingers}
                  onChange={(e) => setBackupSingers(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800/90 border border-amber-400/20 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="mb-4">
              <label className="block text-xs font-medium text-amber-200/80 mb-1.5">
                Musicians Assigned
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  placeholder="Drummer"
                  value={drummer}
                  onChange={(e) => setDrummer(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <input
                  type="text"
                  placeholder="Electric Guitar"
                  value={guitar}
                  onChange={(e) => setGuitar(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <input
                  type="text"
                  placeholder="Acoustic Guitar"
                  value={acoustic}
                  onChange={(e) => setAcoustic(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <input
                  type="text"
                  placeholder="Piano / Keys"
                  value={piano}
                  onChange={(e) => setPiano(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <input
                  type="text"
                  placeholder="Bass"
                  value={bass}
                  onChange={(e) => setBass(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="mb-4">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-amber-200/80">
                  Select Songs ({selectedSongs.length} selected)
                </label>
                {selectedSongs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedSongs([])}
                    className="text-xs text-rose-300 hover:underline cursor-pointer"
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
                className="w-full px-3 py-2 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 mb-2 focus:outline-none focus:border-amber-400"
              />

              <div className="max-h-52 overflow-y-auto rounded-xl border border-amber-400/15 bg-slate-950/70 p-2 space-y-1">
                {filteredSongs.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3 text-center">No matching songs found.</p>
                ) : (
                  filteredSongs.map((song) => {
                    const checked = selectedSongs.includes(song.id);
                    const lastSung = getLastSungBefore(song.id, date || undefined);

                    return (
                      <label
                        key={song.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm cursor-pointer transition ${
                          checked
                            ? "bg-amber-500/20 text-amber-100 border border-amber-400/40"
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
                            className="w-4 h-4 rounded accent-amber-500 shrink-0"
                          />
                          <span className="truncate font-medium">{song.title}</span>
                        </span>

                        <span className="flex items-center gap-1.5 shrink-0">
                          {song.youtube_url && (
                            <span
                              title="Has reference link"
                              className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-200 border border-red-400/30"
                            >
                              ▶
                            </span>
                          )}
                          {lastSung ? (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-200 border border-emerald-400/25">
                              Last: {formatShortDate(lastSung.date)}
                            </span>
                          ) : (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800/80 text-slate-400 border border-white/10">
                              New / First time
                            </span>
                          )}
                          {song.original_key && (
                            <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-amber-200 border border-amber-400/20">
                              {song.original_key}
                            </span>
                          )}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={createSetlist}
              disabled={savingCreate || isOfflineMode}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-amber-600 to-emerald-600 hover:brightness-110 disabled:opacity-50 text-white text-sm font-semibold shadow-lg shadow-amber-900/30 transition cursor-pointer"
            >
              {savingCreate ? "Saving Setlist..." : isOfflineMode ? "Offline (Read-Only)" : "Save Setlist"}
            </button>
          </section>
        )}

        {/* Saved Setlists */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-lg sm:text-xl font-bold text-amber-200 flex items-center gap-2">
              <span>🎄</span>
              <span>Saved Setlists ({filteredSetlists.length})</span>
            </h2>
            <input
              type="text"
              placeholder="Filter by title, date, leader, or musician..."
              value={setlistSearch}
              onChange={(e) => setSetlistSearch(e.target.value)}
              className="w-full sm:w-72 px-3 py-2 rounded-xl bg-slate-900 border border-amber-400/20 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          {loading ? (
            <div className="rounded-2xl bg-slate-900/75 border border-amber-400/20 p-8 text-center text-sm text-amber-200/80 animate-pulse">
              ✨ Loading setlists...
            </div>
          ) : filteredSetlists.length === 0 ? (
            <div className="rounded-2xl bg-slate-900/75 border border-amber-400/20 p-8 text-center text-sm text-slate-300">
              No setlists found.
            </div>
          ) : (
            filteredSetlists.map((setlist) => {
              const isExpanded = expandedSetlist === setlist.id;
              const hasReorder = reorderedIds.includes(setlist.id);
              const songCount = setlist.setlist_songs?.length || 0;
              const isCopied = copiedSetlistId === setlist.id;

              return (
                <article
                  key={setlist.id}
                  className="rounded-2xl bg-slate-900/85 border border-amber-400/20 hover:border-amber-400/40 p-4 sm:p-6 shadow-lg backdrop-blur-md transition"
                >
                  {/* Setlist Header with Direct Stage Mode Button */}
                  <div
                    onClick={() => setExpandedSetlist(isExpanded ? null : setlist.id)}
                    className="flex items-start justify-between gap-3 cursor-pointer select-none"
                  >
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-lg font-bold text-amber-200 truncate">
                        {setlist.name || "Untitled Setlist"}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-400">
                        <span>{formatReadableDate(setlist.date)}</span>
                        <span>•</span>
                        <span>{songCount} songs</span>
                        {setlist.song_leader && (
                          <>
                            <span>•</span>
                            <span className="text-emerald-300 font-medium">
                              🎤 {setlist.song_leader}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {songCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openStageMode(setlist, 0);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-red-600 via-amber-600 to-emerald-600 hover:brightness-110 text-white text-xs font-bold shadow-md shadow-amber-950/40 transition cursor-pointer whitespace-nowrap"
                        >
                          🎄 Stage Mode
                        </button>
                      )}
                      <span className="px-2.5 py-1.5 rounded-xl bg-slate-800 border border-amber-400/20 text-xs text-amber-200 shrink-0">
                        {isExpanded ? "Hide ▲" : "View ▼"}
                      </span>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-4 pt-4 border-t border-amber-400/15 space-y-4">
                      {/* Lineup Badges */}
                      <div className="flex flex-wrap gap-2 text-xs">
                        {[
                          { label: "🎤 Song Leader", val: setlist.song_leader, highlight: true },
                          { label: "🎶 Backup", val: setlist.backup_singers, highlight: true },
                          { label: "Guitar", val: setlist.guitar },
                          { label: "Drummer", val: setlist.drummer },
                          { label: "Piano", val: setlist.piano },
                          { label: "Acoustic", val: setlist.acoustic },
                          { label: "Bass", val: setlist.bass },
                        ].map((m) => (
                          <span
                            key={m.label}
                            className={`px-2.5 py-1 rounded-lg border ${
                              m.highlight
                                ? "bg-amber-500/15 border-amber-400/35 text-amber-100"
                                : "bg-slate-800/90 border-white/10 text-slate-200"
                            }`}
                          >
                            <span className="text-amber-300/80">{m.label}:</span>{" "}
                            <span className="font-semibold">{m.val || "—"}</span>
                          </span>
                        ))}
                      </div>

                      {/* Quick Actions at TOP of Song List */}
                      <div className="flex flex-wrap gap-2.5 pb-1">
                        {songCount > 0 && (
                          <button
                            type="button"
                            onClick={() => openStageMode(setlist, 0)}
                            className="px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 via-amber-600 to-emerald-600 hover:brightness-110 text-white text-xs sm:text-sm font-semibold shadow-md shadow-amber-950/40 transition cursor-pointer"
                          >
                            🎄 Tablet / Stage Mode
                          </button>
                        )}

                        {hasReorder && !isOfflineMode && (
                          <button
                            type="button"
                            onClick={() => saveSongOrder(setlist)}
                            disabled={savingOrderId === setlist.id}
                            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-bold transition cursor-pointer"
                          >
                            {savingOrderId === setlist.id ? "Saving Order..." : "Save Song Order"}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => exportSetlistToWord(setlist)}
                          className="px-4 py-2 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
                        >
                          Export Word (.docx)
                        </button>
                      </div>

                      {setlist.setlist_songs && setlist.setlist_songs.length > 0 ? (
                        <ol className="space-y-3">
                          {setlist.setlist_songs.map((s, idx) => {
                            const song = getSongObj(s);
                            if (!song) return null;

                            const lastSung = getLastSungBefore(song.id, setlist.date || undefined);
                            const draftKey = s.id
                              ? `id-${s.id}`
                              : `${setlist.id}-${s.song_id}-${idx}`;
                            const currentDraft = cueDrafts[draftKey] ?? s.arrangement_note ?? "";
                            const isSavingThisCue = savingCueKey === draftKey;

                            const videoKey = `${setlist.id}-${song.id}-${idx}`;
                            const embedUrl = getYouTubeEmbedUrl(song.youtube_url);
                            const isVideoOpen = openVideoKey === videoKey;

                            return (
                              <li
                                key={`${s.song_id}-${idx}`}
                                className="rounded-xl bg-slate-800/65 border border-white/10 p-3 sm:p-4"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0 flex-1 space-y-2.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-200 border border-amber-400/35">
                                        #{idx + 1}
                                      </span>
                                      <p className="font-semibold text-sm sm:text-base text-white">
                                        {song.title}
                                      </p>
                                      {song.original_key && (
                                        <span className="text-[11px] px-2 py-0.5 rounded bg-slate-900 text-amber-300 border border-amber-400/25">
                                          Key: {song.original_key}
                                        </span>
                                      )}
                                      {lastSung ? (
                                        <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-200 border border-emerald-400/25">
                                          🕒 Last sung: {formatShortDate(lastSung.date)}
                                        </span>
                                      ) : (
                                        <span className="text-[11px] px-2 py-0.5 rounded bg-slate-900/90 text-slate-400 border border-white/10">
                                          ✨ First time in setlists
                                        </span>
                                      )}

                                      <div className="flex items-center gap-1.5 ml-auto sm:ml-0">
                                        {embedUrl ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setOpenVideoKey(isVideoOpen ? null : videoKey)
                                            }
                                            className={`text-[11px] px-2.5 py-0.5 rounded-md border font-semibold transition cursor-pointer ${
                                              isVideoOpen
                                                ? "bg-red-600 text-white border-red-400"
                                                : "bg-red-500/15 hover:bg-red-500/30 text-red-200 border-red-400/35"
                                            }`}
                                          >
                                            {isVideoOpen ? "Hide Video ▲" : "▶ Watch"}
                                          </button>
                                        ) : song.youtube_url ? (
                                          <a
                                            href={song.youtube_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-[11px] px-2.5 py-0.5 rounded-md bg-red-500/15 hover:bg-red-500/30 text-red-200 border border-red-400/35 font-semibold transition"
                                          >
                                            ↗ Reference
                                          </a>
                                        ) : null}

                                        <button
                                          type="button"
                                          onClick={() => openStageMode(setlist, idx)}
                                          className="text-[11px] px-2.5 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/30 text-amber-200 border border-amber-400/35 font-semibold transition cursor-pointer"
                                        >
                                          ▶ Stage
                                        </button>
                                      </div>
                                    </div>

                                    {/* Inline YouTube Player (Lazy-loaded) */}
                                    {isVideoOpen && embedUrl && (
                                      <div className="space-y-1.5">
                                        <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-red-400/30 bg-black">
                                          <iframe
                                            src={embedUrl}
                                            title={`${song.title} reference video`}
                                            className="w-full h-full"
                                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                            allowFullScreen
                                          />
                                        </div>
                                        {song.youtube_url && (
                                          <a
                                            href={song.youtube_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-block text-[11px] text-amber-300 hover:underline"
                                          >
                                            Open directly on YouTube ↗
                                          </a>
                                        )}
                                      </div>
                                    )}

                                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                      <input
                                        type="text"
                                        placeholder='Cue / Note (e.g. "Soft intro keys", "2x Chorus sa dulo", "Key change +2")'
                                        value={currentDraft}
                                        disabled={isOfflineMode}
                                        onChange={(e) =>
                                          setCueDrafts((prev) => ({
                                            ...prev,
                                            [draftKey]: e.target.value,
                                          }))
                                        }
                                        className="flex-1 px-3 py-1.5 rounded-lg bg-slate-900/90 border border-amber-400/20 text-xs text-amber-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                                      />
                                      <button
                                        type="button"
                                        disabled={isOfflineMode || isSavingThisCue}
                                        onClick={() => saveArrangementCue(setlist.id, s, draftKey)}
                                        className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-40 text-amber-200 border border-amber-400/35 text-xs font-semibold transition cursor-pointer shrink-0"
                                      >
                                        {isSavingThisCue ? "Saving..." : "Save Cue"}
                                      </button>
                                    </div>

                                    {song.lyrics && (
                                      <div className="whitespace-pre-wrap font-mono text-xs sm:text-sm bg-slate-950/75 p-3 rounded-lg border border-amber-400/10 leading-relaxed">
                                        {renderColoredStageLyrics(normalizeTabs(song.lyrics))}
                                      </div>
                                    )}
                                  </div>

                                  <div className="flex flex-col gap-1 shrink-0">
                                    <button
                                      type="button"
                                      disabled={idx === 0 || isOfflineMode}
                                      onClick={() => moveSong(setlist.id, idx, "up")}
                                      aria-label="Move song up"
                                      className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-30 text-xs font-bold transition cursor-pointer"
                                    >
                                      ↑
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === setlist.setlist_songs.length - 1 || isOfflineMode}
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

                      {/* Bottom action bar */}
                      <div className="flex flex-wrap gap-2.5 pt-1">
                        {songCount > 0 && (
                          <button
                            type="button"
                            onClick={() => openStageMode(setlist, 0)}
                            className="px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 via-amber-600 to-emerald-600 hover:brightness-110 text-white text-xs sm:text-sm font-semibold shadow-md shadow-amber-950/40 transition cursor-pointer"
                          >
                            🎄 Tablet / Stage Mode
                          </button>
                        )}

                        {hasReorder && !isOfflineMode && (
                          <button
                            type="button"
                            onClick={() => saveSongOrder(setlist)}
                            disabled={savingOrderId === setlist.id}
                            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-bold transition cursor-pointer"
                          >
                            {savingOrderId === setlist.id ? "Saving Order..." : "Save Song Order"}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => exportSetlistToWord(setlist)}
                          className="px-4 py-2 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
                        >
                          Export Word (.docx)
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => handleCopyForGC(setlist)}
                      className={`px-3.5 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold transition cursor-pointer ${
                        isCopied
                          ? "bg-emerald-500/25 text-emerald-200 border-emerald-400/50"
                          : "bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border-sky-400/35"
                      }`}
                    >
                      {isCopied ? "✓ Copied for GC!" : "📋 Copy Lineup"}
                    </button>

                    <button
                      type="button"
                      onClick={() => reuseSetlistAsTemplate(setlist)}
                      className="px-3.5 py-1.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 text-purple-200 border border-purple-400/30 text-xs sm:text-sm font-medium transition cursor-pointer"
                    >
                      Reuse
                    </button>

                    <button
                      type="button"
                      disabled={isOfflineMode}
                      onClick={() => openEditModal(setlist)}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 text-amber-300 border border-amber-400/30 text-xs sm:text-sm font-medium transition cursor-pointer"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      disabled={isOfflineMode}
                      onClick={() => openDeleteModal(setlist)}
                      className="sm:ml-auto px-3.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-40 text-rose-300 border border-rose-400/30 text-xs sm:text-sm font-medium transition cursor-pointer"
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

      {/* Tablet / Stage Mode Modal */}
      {stageSetlist && currentStageSong && (
        <div className="fixed inset-0 z-50 bg-[#070b12] text-slate-100 flex flex-col">
          <header className="border-b border-amber-400/20 bg-slate-900/95 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-amber-300 font-semibold uppercase tracking-wider">
                <span>🎄 Tablet Stage Mode</span>
                <span>•</span>
                <span>
                  Song {stageSongIndex + 1} of {stageSongsList.length}
                </span>
                {isOfflineMode && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[10px] normal-case">
                    Offline Cached
                  </span>
                )}
              </div>
              <h2 className="text-base sm:text-xl font-extrabold text-white truncate">
                {currentStageSong.title}
                {stageActiveKey && (
                  <span className="ml-2 text-xs sm:text-sm font-semibold px-2.5 py-0.5 rounded-md bg-slate-800 text-amber-300 border border-amber-400/35 align-middle">
                    Key: {stageActiveKey}
                  </span>
                )}
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  setStageWrapLines((prev) => !prev);
                  e.currentTarget.blur();
                }}
                className={`px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer ${
                  stageWrapLines
                    ? "bg-amber-500/25 text-amber-200 border-amber-400/45"
                    : "bg-slate-800 hover:bg-slate-700 text-slate-200 border-white/10"
                }`}
              >
                {stageWrapLines ? "Wrap: ON" : "Wrap: OFF"}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  setStageFontSize((s) => Math.max(14, s - 2));
                  e.currentTarget.blur();
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs sm:text-sm font-bold cursor-pointer"
              >
                A-
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  setStageFontSize((s) => Math.min(34, s + 2));
                  e.currentTarget.blur();
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs sm:text-sm font-bold cursor-pointer"
              >
                A+
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={closeStageMode}
                className="px-3.5 py-1.5 rounded-xl bg-red-600/90 hover:bg-red-500 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Exit Stage
              </button>
            </div>
          </header>

          <div className="border-b border-amber-400/15 bg-slate-900/75 px-3 sm:px-6 py-2.5 space-y-2.5 shrink-0">
            {/* Scrollable Song Pill Bar with Left/Right Scroll Buttons + Auto-scroll */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={() =>
                  stagePillStripRef.current?.scrollBy({ left: -240, behavior: "smooth" })
                }
                aria-label="Scroll songs left"
                className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-amber-200 text-xs font-bold shrink-0 cursor-pointer"
              >
                ‹
              </button>

              <div
                ref={stagePillStripRef}
                className="flex-1 flex items-center gap-1.5 overflow-x-auto scroll-smooth pb-1"
              >
                {stageSongsList.map((s, idx) => {
                  const active = idx === stageSongIndex;
                  return (
                    <button
                      key={`${s.id}-${idx}`}
                      ref={(el) => {
                        stagePillRefs.current[idx] = el;
                      }}
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        selectStageSong(idx);
                        e.currentTarget.blur();
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition cursor-pointer shrink-0 ${
                        active
                          ? "bg-amber-500 text-slate-950 border-amber-300"
                          : "bg-slate-800/90 text-slate-300 border-white/10 hover:bg-slate-700"
                      }`}
                    >
                      #{idx + 1} {s.title}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                tabIndex={-1}
                onClick={() =>
                  stagePillStripRef.current?.scrollBy({ left: 240, behavior: "smooth" })
                }
                aria-label="Scroll songs right"
                className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-amber-200 text-xs font-bold shrink-0 cursor-pointer"
              >
                ›
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <span className="text-xs text-amber-200/80 mr-1 shrink-0">Key:</span>
                {CHORDS.map((key) => {
                  const isSelected = stageActiveKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        setStageTargetKey(key === currentStageSong.original_key ? null : key);
                        e.currentTarget.blur();
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer shrink-0 ${
                        isSelected
                          ? "bg-amber-500 text-slate-950 border-amber-300"
                          : "bg-slate-800 text-slate-200 border-white/10 hover:bg-slate-700"
                      }`}
                    >
                      {key}
                    </button>
                  );
                })}
                {stageTargetKey && stageTargetKey !== currentStageSong.original_key && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      setStageTargetKey(null);
                      e.currentTarget.blur();
                    }}
                    className="ml-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-400/30 cursor-pointer shrink-0"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    setAutoScroll((prev) => !prev);
                    e.currentTarget.blur();
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    autoScroll
                      ? "bg-emerald-600 text-white border-emerald-400"
                      : "bg-slate-800 text-slate-200 border-white/10 hover:bg-slate-700"
                  }`}
                >
                  {autoScroll ? "Pause Scroll" : "Auto-Scroll"}
                </button>

                <select
                  aria-label="Scroll speed"
                  value={scrollSpeed}
                  onChange={(e) => setScrollSpeed(Number(e.target.value))}
                  className="px-2 py-1 rounded-lg bg-slate-800 border border-white/10 text-xs text-slate-200 focus:outline-none"
                >
                  <option value={1}>Slow</option>
                  <option value={2}>Med</option>
                  <option value={3}>Fast</option>
                </select>
              </div>
            </div>
          </div>

          <div
            ref={stageScrollRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-8 py-6 bg-[#070b12]"
          >
            <div className="max-w-4xl mx-auto space-y-4">
              {currentStageCue && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-400/45 px-4 py-2.5 text-amber-200 text-xs sm:text-sm font-semibold flex items-center gap-2">
                  <span>📌</span>
                  <span>Arrangement Cue: {currentStageCue}</span>
                </div>
              )}

              <div
                style={{ fontSize: `${stageFontSize}px`, lineHeight: 1.55 }}
                className={`font-mono pb-16 ${
                  stageWrapLines
                    ? "whitespace-pre-wrap break-words"
                    : "whitespace-pre overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                }`}
              >
                {renderColoredStageLyrics(stageRenderedLyrics)}
              </div>
            </div>
          </div>

          <footer className="border-t border-amber-400/20 bg-slate-900/95 px-2.5 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              disabled={stageSongIndex === 0}
              onClick={(e) => {
                selectStageSong(Math.max(0, stageSongIndex - 1));
                e.currentTarget.blur();
              }}
              className="px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-35 border border-white/10 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              ← Prev
            </button>

            <span className="text-[11px] sm:text-xs text-amber-200/75 truncate text-center min-w-0">
              {stageSetlist.name || "Setlist"} • {formatReadableDate(stageSetlist.date)}
            </span>

            <button
              type="button"
              disabled={stageSongIndex >= stageSongsList.length - 1}
              onClick={(e) => {
                selectStageSong(Math.min(stageSongsList.length - 1, stageSongIndex + 1));
                e.currentTarget.blur();
              }}
              className="px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-amber-600 to-emerald-600 hover:brightness-110 disabled:opacity-35 text-white text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Next →
            </button>
          </footer>
        </div>
      )}

      {/* Edit Setlist Modal */}
      {editingSetlist && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-50">
          <div className="bg-slate-900 rounded-2xl p-4 sm:p-6 w-full max-w-lg max-h-[90dvh] overflow-y-auto shadow-2xl border border-amber-400/25">
            <h2 className="text-lg sm:text-xl font-bold mb-4 text-amber-200">
              ✨ Edit Setlist
            </h2>

            <div className="space-y-2.5 mb-3">
              <div>
                <label className="block text-xs text-amber-200/80 mb-1">Date</label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs text-amber-200/80 mb-1">Setlist Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
              <input
                type="text"
                placeholder="Song Leader"
                value={editSongLeader}
                onChange={(e) => setEditSongLeader(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-amber-400/20 text-sm text-white focus:outline-none focus:border-amber-400"
              />
              <input
                type="text"
                placeholder="Backup Singers"
                value={editBackupSingers}
                onChange={(e) => setEditBackupSingers(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-amber-400/20 text-sm text-white focus:outline-none focus:border-amber-400"
              />
              <input
                type="text"
                placeholder="Drummer"
                value={editDrummer}
                onChange={(e) => setEditDrummer(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
              />
              <input
                type="text"
                placeholder="Guitar"
                value={editGuitar}
                onChange={(e) => setEditGuitar(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
              />
              <input
                type="text"
                placeholder="Acoustic Guitar"
                value={editAcoustic}
                onChange={(e) => setEditAcoustic(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
              />
              <input
                type="text"
                placeholder="Piano / Keys"
                value={editPiano}
                onChange={(e) => setEditPiano(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
              />
              <input
                type="text"
                placeholder="Bass"
                value={editBass}
                onChange={(e) => setEditBass(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <input
              type="text"
              placeholder="Search songs..."
              value={editSongSearch}
              onChange={(e) => setEditSongSearch(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-white/10 text-sm text-white mb-2 focus:outline-none focus:border-amber-400"
            />

            <div className="max-h-44 overflow-y-auto rounded-xl border border-amber-400/15 bg-slate-950/65 p-2 mb-4 space-y-1">
              {filteredEditSongs.map((song) => {
                const checked = editSelectedSongs.includes(song.id);
                const lastSung = getLastSungBefore(song.id, editDate || undefined);

                return (
                  <label
                    key={song.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/5 text-sm cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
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
                        className="w-4 h-4 rounded accent-amber-500"
                      />
                      <span className="truncate">{song.title}</span>
                    </span>

                    {lastSung ? (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-200 border border-emerald-400/25 shrink-0">
                        Last: {formatShortDate(lastSung.date)}
                      </span>
                    ) : (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800/80 text-slate-400 border border-white/10 shrink-0">
                        First time
                      </span>
                    )}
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
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-red-600 via-amber-600 to-emerald-600 hover:brightness-110 disabled:opacity-50 text-white text-sm font-semibold transition cursor-pointer"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Protection Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 rounded-2xl p-5 sm:p-6 w-full max-w-md shadow-2xl border border-rose-500/40 space-y-4">
            <div className="flex items-start gap-3">
              <span className="shrink-0 w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-center text-rose-300 text-lg">
                ⚠️
              </span>
              <div>
                <h2 className="text-lg font-bold text-rose-200">
                  Delete Setlist?
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 mt-1">
                  This action cannot be undone. This will permanently delete:
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/75 border border-white/10 p-3.5 text-xs sm:text-sm space-y-1">
              <p className="font-bold text-amber-200">
                {deleteTarget.name || "Untitled Setlist"}
              </p>
              <p className="text-slate-400">
                {formatReadableDate(deleteTarget.date)} •{" "}
                {deleteTarget.setlist_songs?.length || 0} songs
              </p>
            </div>

            <div>
              <label
                htmlFor="confirm-delete-input"
                className="block text-xs text-slate-300 mb-1.5"
              >
                Type <strong className="text-rose-300 font-bold">DELETE</strong> to confirm:
              </label>
              <input
                id="confirm-delete-input"
                type="text"
                autoFocus
                autoComplete="off"
                placeholder="DELETE"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    deleteConfirmText.trim().toUpperCase() === "DELETE"
                  ) {
                    confirmDeleteSetlist();
                  }
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-800 border border-rose-400/30 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-500/20"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteConfirmText("");
                }}
                disabled={deletingId === deleteTarget.id}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteSetlist}
                disabled={
                  deleteConfirmText.trim().toUpperCase() !== "DELETE" ||
                  deletingId === deleteTarget.id
                }
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition cursor-pointer"
              >
                {deletingId === deleteTarget.id ? "Deleting..." : "Permanently Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}