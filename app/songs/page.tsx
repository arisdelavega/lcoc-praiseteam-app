"use client";

import { supabase } from "../../lib/supabaseClient";
import { useCallback, useEffect, useMemo, useState } from "react";
import NavbarTopRight from "../../components/NavbarTopRight";

type Song = {
  id: string;
  title: string;
  original_key: string;
  lyrics: string;
  artist?: string | null;
  category?: string | null;
  youtube_url?: string | null;
};

type SongRequest = {
  id: string;
  title: string;
  artist: string | null;
  suggested_key: string | null;
  youtube_url: string | null;
  notes: string | null;
  requested_by: string;
  user_id: string | null;
  upvotes: string[] | null;
  created_at: string;
};

type SungOccurrence = {
  date: string;
  setlistName: string;
};

type SongUsageMap = Record<string, SungOccurrence[]>;

type SetlistHistoryRow = {
  song_id: string | null;
  setlists:
    | { date: string | null; name: string | null }
    | { date: string | null; name: string | null }[]
    | null;
};

type SongSortMode = "title" | "least_recent" | "most_used";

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

function formatReadableDate(dateStr: string) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getDaysAgoLabel(dateStr: string): string {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return "";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(y, m - 1, d);
  const diffDays = Math.round(
    (today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays < 0) return "Upcoming";
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "1 day ago";
  if (diffDays < 30) return `${diffDays} days ago`;
  const months = Math.floor(diffDays / 30);
  if (months === 1) return "1 month ago";
  return `${months} months ago`;
}

function isSafeHttpUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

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

function renderColoredLyrics(lyricsText: string) {
  return lyricsText.split("\n").map((line, lineIdx) => {
    if (!line.trim()) {
      return (
        <div key={lineIdx} className="h-3.5">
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

export default function SongsPage() {
  const [activeTab, setActiveTab] = useState<"bank" | "stats" | "requests">("bank");

  // User info
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserName, setCurrentUserName] = useState<string>("Team Member");

  // Song Bank state
  const [songs, setSongs] = useState<Song[]>([]);
  const [songUsageMap, setSongUsageMap] = useState<SongUsageMap>({});
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [openSongId, setOpenSongId] = useState<string | null>(null);
  const [targetKey, setTargetKey] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [sortMode, setSortMode] = useState<SongSortMode>("title");
  const [lyricFontSize, setLyricFontSize] = useState<number>(14);
  const [copiedSongId, setCopiedSongId] = useState<string | null>(null);

  // Per-song YouTube / Reference URL editing state
  const [videoUrlDrafts, setVideoUrlDrafts] = useState<Record<string, string>>({});
  const [savingVideoSongId, setSavingVideoSongId] = useState<string | null>(null);
  const [videoFeedback, setVideoFeedback] = useState<{
    songId: string;
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Song Requests / Suggestion Box state
  const [requests, setRequests] = useState<SongRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [reqTitle, setReqTitle] = useState("");
  const [reqArtist, setReqArtist] = useState("");
  const [reqKey, setReqKey] = useState("");
  const [reqYoutube, setReqYoutube] = useState("");
  const [reqNotes, setReqNotes] = useState("");
  const [submittingReq, setSubmittingReq] = useState(false);
  const [reqMessage, setReqMessage] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const loadSongsAndHistory = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);

    const [{ data: songData, error: songError }, { data: setlistSongsData, error: historyError }] =
      await Promise.all([
        supabase.from("songs").select("*"),
        supabase
          .from("setlist_songs")
          .select("song_id, setlists(date, name)")
          .order("id", { ascending: false }),
      ]);

    if (songError) {
      console.error("Supabase error:", songError.message);
      setErrorMsg("Unable to load songs right now. Please try again.");
      setLoading(false);
      return;
    }

    const loadedSongs = (songData as Song[]) || [];
    setSongs(loadedSongs);

    const initialDrafts: Record<string, string> = {};
    for (const s of loadedSongs) {
      initialDrafts[s.id] = s.youtube_url || "";
    }
    setVideoUrlDrafts(initialDrafts);

    if (!historyError && Array.isArray(setlistSongsData)) {
      const map: SongUsageMap = {};

      for (const row of setlistSongsData as SetlistHistoryRow[]) {
        const songId = row?.song_id;
        const sl = Array.isArray(row?.setlists) ? row.setlists[0] : row?.setlists;
        if (!songId || !sl?.date) continue;

        if (!map[songId]) map[songId] = [];
        map[songId].push({
          date: sl.date,
          setlistName: sl.name || "Worship Service",
        });
      }

      // Sort newest date first
      Object.keys(map).forEach((songId) => {
        map[songId].sort((a, b) => b.date.localeCompare(a.date));
      });

      setSongUsageMap(map);
    }

    setLoading(false);
  }, []);

  const loadRequests = useCallback(async () => {
    setLoadingRequests(true);
    const { data, error } = await supabase
      .from("song_requests")
      .select("*")
      .order("created_at", { ascending: false });

    if (!error && data) {
      setRequests(data as SongRequest[]);
    }
    setLoadingRequests(false);
  }, []);

  useEffect(() => {
    async function init() {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user;
      if (user) {
        setCurrentUserId(user.id);
        const { data: profile } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();

        const resolvedName =
          profile?.full_name ||
          profile?.name ||
          user.user_metadata?.full_name ||
          user.email?.split("@")[0] ||
          "Team Member";
        setCurrentUserName(resolvedName);
      }

      await Promise.all([loadSongsAndHistory(), loadRequests()]);
    }
    init();
  }, [loadSongsAndHistory, loadRequests]);

  async function handleSaveVideoUrl(songId: string) {
    const raw = (videoUrlDrafts[songId] ?? "").trim();
    if (raw && !isSafeHttpUrl(raw)) {
      setVideoFeedback({
        songId,
        type: "error",
        text: "Please enter a valid URL starting with https:// or http://.",
      });
      return;
    }

    setSavingVideoSongId(songId);
    setVideoFeedback(null);

    const { error } = await supabase
      .from("songs")
      .update({ youtube_url: raw || null })
      .eq("id", songId);

    if (error) {
      setVideoFeedback({
        songId,
        type: "error",
        text: "Failed to save reference link. Make sure the youtube_url column exists in Supabase.",
      });
    } else {
      setSongs((prev) =>
        prev.map((s) => (s.id === songId ? { ...s, youtube_url: raw || null } : s))
      );
      setVideoFeedback({
        songId,
        type: "success",
        text: raw ? "Reference link saved!" : "Reference link removed.",
      });
      window.setTimeout(() => {
        setVideoFeedback((curr) => (curr?.songId === songId ? null : curr));
      }, 2500);
    }

    setSavingVideoSongId(null);
  }

  async function handleAddRequest() {
    if (!reqTitle.trim()) {
      setReqMessage({ type: "error", text: "Please enter the song title." });
      return;
    }

    const cleanUrl = reqYoutube.trim();
    if (cleanUrl && !isSafeHttpUrl(cleanUrl)) {
      setReqMessage({
        type: "error",
        text: "Please enter a valid YouTube URL starting with https:// or http://.",
      });
      return;
    }

    setSubmittingReq(true);
    setReqMessage(null);

    const initialUpvotes = currentUserId ? [currentUserId] : [];

    const { error } = await supabase.from("song_requests").insert([
      {
        title: reqTitle.trim(),
        artist: reqArtist.trim() || null,
        suggested_key: reqKey || null,
        youtube_url: cleanUrl || null,
        notes: reqNotes.trim() || null,
        requested_by: currentUserName,
        user_id: currentUserId,
        upvotes: initialUpvotes,
      },
    ]);

    if (error) {
      setReqMessage({ type: "error", text: "Failed to submit song request." });
    } else {
      setReqMessage({ type: "success", text: "Song request added! Members can now upvote it." });
      setReqTitle("");
      setReqArtist("");
      setReqKey("");
      setReqYoutube("");
      setReqNotes("");
      await loadRequests();
    }
    setSubmittingReq(false);
  }

  async function handleToggleUpvote(req: SongRequest) {
    if (!currentUserId) {
      setReqMessage({
        type: "error",
        text: "Please log in first to vote on song requests.",
      });
      return;
    }
    const currentUpvotes = Array.isArray(req.upvotes) ? req.upvotes : [];
    const hasUpvoted = currentUpvotes.includes(currentUserId);

    const updatedUpvotes = hasUpvoted
      ? currentUpvotes.filter((id) => id !== currentUserId)
      : [...currentUpvotes, currentUserId];

    setRequests((prev) =>
      prev.map((item) => (item.id === req.id ? { ...item, upvotes: updatedUpvotes } : item))
    );

    const { error } = await supabase
      .from("song_requests")
      .update({ upvotes: updatedUpvotes })
      .eq("id", req.id);

    if (error) {
      await loadRequests();
    }
  }

  async function handleDeleteRequest(id: string) {
    if (!window.confirm("Remove this song suggestion?")) return;
    const { error } = await supabase.from("song_requests").delete().eq("id", id);
    if (!error) {
      setRequests((prev) => prev.filter((r) => r.id !== id));
    }
  }

  async function handleCopySong(song: Song, activeKey: string, transposedText: string) {
    const header = `${song.title}${activeKey ? ` (Key: ${activeKey})` : ""}`;
    const text = `${header}\n\n${transposedText}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSongId(song.id);
      setTimeout(() => setCopiedSongId((prev) => (prev === song.id ? null : prev)), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  const sortedRequests = useMemo(() => {
    return [...requests].sort((a, b) => {
      const countA = a.upvotes?.length || 0;
      const countB = b.upvotes?.length || 0;
      if (countB !== countA) return countB - countA;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [requests]);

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
      .sort((a, b) => {
        if (sortMode === "most_used") {
          const countA = songUsageMap[a.id]?.length || 0;
          const countB = songUsageMap[b.id]?.length || 0;
          if (countB !== countA) return countB - countA;
        } else if (sortMode === "least_recent") {
          const lastA = songUsageMap[a.id]?.[0]?.date || "";
          const lastB = songUsageMap[b.id]?.[0]?.date || "";
          if (lastA !== lastB) {
            if (!lastA) return -1;
            if (!lastB) return 1;
            return lastA.localeCompare(lastB);
          }
        }
        return (a.title || "").localeCompare(b.title || "");
      });
  }, [songs, searchTerm, selectedCategory, sortMode, songUsageMap]);

  // Song Rotation Stats
  const rotationStats = useMemo(() => {
    const totalSongs = songs.length;
    let totalPlays = 0;
    let sungSongsCount = 0;

    const enriched = songs.map((song) => {
      const history = songUsageMap[song.id] || [];
      const count = history.length;
      const lastDate = history[0]?.date || null;
      totalPlays += count;
      if (count > 0) sungSongsCount += 1;
      return { song, count, lastDate };
    });

    const neverSungCount = Math.max(0, totalSongs - sungSongsCount);

    const mostSung = [...enriched]
      .filter((item) => item.count > 0)
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return (b.lastDate || "").localeCompare(a.lastDate || "");
      })
      .slice(0, 10);

    const maxPlayCount = mostSung[0]?.count || 1;

    const leastSung = [...enriched]
      .sort((a, b) => {
        // Never sung songs first
        if (!a.lastDate && b.lastDate) return -1;
        if (a.lastDate && !b.lastDate) return 1;
        // Then oldest sung date first
        if (a.lastDate && b.lastDate && a.lastDate !== b.lastDate) {
          return a.lastDate.localeCompare(b.lastDate);
        }
        if (a.count !== b.count) return a.count - b.count;
        return (a.song.title || "").localeCompare(b.song.title || "");
      })
      .slice(0, 10);

    return {
      totalSongs,
      totalPlays,
      sungSongsCount,
      neverSungCount,
      mostSung,
      maxPlayCount,
      leastSung,
      withVideoCount: songs.filter((s) => Boolean(s.youtube_url?.trim())).length,
    };
  }, [songs, songUsageMap]);

  function handleToggleSong(songId: string) {
    setOpenSongId((prev) => {
      const next = prev === songId ? null : songId;
      if (next !== prev) setTargetKey(null);
      return next;
    });
  }

  function jumpToSongInBank(songId: string) {
    setActiveTab("bank");
    setSearchTerm("");
    setSelectedCategory("ALL");
    setOpenSongId(songId);
    setTargetKey(null);
    window.setTimeout(() => {
      const el = document.getElementById(`song-card-${songId}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  }

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-[#090d16] via-[#120d17] to-[#070b12] text-slate-100 overflow-x-hidden pb-14 selection:bg-amber-500 selection:text-slate-950">
      <NavbarTopRight />

      <main className="max-w-4xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 space-y-6">
        {/* Header + Tab Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 uppercase tracking-wider mb-1">
              <span>🎄</span>
              <span>Worship Repertoire • Christmas Edition</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-amber-200 via-white to-amber-300 bg-clip-text text-transparent">
              {activeTab === "bank"
                ? "Song Bank"
                : activeTab === "stats"
                ? "Song Rotation Stats"
                : "Song Suggestion Box"}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300/85 mt-1">
              {activeTab === "bank"
                ? "Check last-sung dates, play reference links, view lyrics & chords, and transpose to your key."
                : activeTab === "stats"
                ? "See which songs are most sung and which ones haven't been sung in a while."
                : "Suggest new worship songs for the team to learn and upvote your favorites."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <div className="inline-flex flex-wrap p-1 rounded-2xl bg-slate-900/90 border border-amber-400/25 gap-0.5">
              <button
                type="button"
                onClick={() => setActiveTab("bank")}
                className={`px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  activeTab === "bank"
                    ? "bg-amber-500 text-slate-950 shadow-sm"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                🎸 Songs ({songs.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("stats")}
                className={`px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  activeTab === "stats"
                    ? "bg-emerald-500 text-slate-950 shadow-sm"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                📊 Stats
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("requests")}
                className={`px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  activeTab === "requests"
                    ? "bg-gradient-to-r from-red-600 via-amber-600 to-emerald-600 text-white shadow-sm"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <span>💡</span>
                <span>Requests ({requests.length})</span>
              </button>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* TAB 1: SONG BANK                                          */}
        {/* ========================================================= */}
        {activeTab === "bank" && (
          <>
            <section className="rounded-2xl bg-slate-900/85 border border-amber-400/25 p-4 sm:p-5 shadow-[0_10px_35px_rgba(0,0,0,0.45)] backdrop-blur-md space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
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

                <div className="flex gap-2">
                  <select
                    aria-label="Sort songs"
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SongSortMode)}
                    className="px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-xs sm:text-sm text-amber-100 focus:outline-none focus:border-amber-400"
                  >
                    <option value="title">Sort: A–Z</option>
                    <option value="least_recent">Sort: Least Recently Sung</option>
                    <option value="most_used">Sort: Most Used</option>
                  </select>

                  <button
                    type="button"
                    onClick={loadSongsAndHistory}
                    disabled={loading}
                    title="Refresh songs"
                    className="px-3 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-xs sm:text-sm text-amber-200 transition cursor-pointer disabled:opacity-50"
                  >
                    ↻
                  </button>
                </div>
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

            {loading ? (
              <div className="rounded-2xl bg-slate-900/75 border border-amber-400/20 p-8 text-center text-sm text-amber-200/80 animate-pulse">
                ✨ Loading songs &amp; history...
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

                  const usageList = songUsageMap[song.id] || [];
                  const lastSungItem = usageList[0] || null;
                  const renderedText = isOpen
                    ? transposeLyrics(song.lyrics || "No lyrics available.", steps)
                    : "";

                  const safeRefUrl = isSafeHttpUrl(song.youtube_url)
                    ? song.youtube_url!.trim()
                    : null;
                  const embedUrl = isOpen ? getYouTubeEmbedUrl(safeRefUrl) : null;
                  const draftUrl = videoUrlDrafts[song.id] ?? "";
                  const isSavingThisVideo = savingVideoSongId === song.id;
                  const thisVideoFeedback =
                    videoFeedback?.songId === song.id ? videoFeedback : null;

                  return (
                    <article
                      id={`song-card-${song.id}`}
                      key={song.id}
                      className="rounded-2xl bg-slate-900/85 border border-amber-400/20 hover:border-amber-400/40 shadow-lg backdrop-blur-md overflow-hidden transition scroll-mt-6"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleSong(song.id)}
                        aria-expanded={isOpen}
                        className="w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-4 text-left hover:bg-white/[0.03] transition cursor-pointer"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm sm:text-lg text-amber-200 truncate">
                              {song.title}
                            </span>
                            {song.original_key && (
                              <span className="text-[11px] sm:text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-800 text-amber-300 border border-amber-400/25 shrink-0">
                                Key: {song.original_key}
                              </span>
                            )}
                            {safeRefUrl && (
                              <span
                                title="Has YouTube / reference audio"
                                className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-red-500/20 text-red-200 border border-red-400/35 shrink-0"
                              >
                                ▶ Video
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            {(song.artist || song.category) && (
                              <span className="text-slate-400 truncate">
                                {[song.artist, song.category].filter(Boolean).join(" • ")}
                              </span>
                            )}

                            {/* Last Sung Badge */}
                            {lastSungItem ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-200 border border-emerald-400/25 text-[11px] font-medium">
                                <span>🕒 Last sung: {formatReadableDate(lastSungItem.date)}</span>
                                {usageList.length > 1 && (
                                  <span className="text-emerald-300/80">
                                    ({usageList.length}x)
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800/90 text-slate-400 border border-white/10 text-[11px]">
                                🕒 Not yet in setlist history
                              </span>
                            )}
                          </div>
                        </div>

                        <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-amber-400/20 text-xs text-amber-200 shrink-0">
                          {isOpen ? "Hide ▲" : "Open ▼"}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="px-4 sm:px-5 py-4 border-t border-amber-400/15 space-y-4 bg-slate-950/35">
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

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setLyricFontSize((s) => Math.max(12, s - 2))}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold cursor-pointer"
                              >
                                A-
                              </button>
                              <button
                                type="button"
                                onClick={() => setLyricFontSize((s) => Math.min(24, s + 2))}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold cursor-pointer"
                              >
                                A+
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopySong(song, activeKey, renderedText)}
                                className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                                  copiedSongId === song.id
                                    ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/40"
                                    : "bg-sky-500/15 text-sky-200 border-sky-400/35 hover:bg-sky-500/25"
                                }`}
                              >
                                {copiedSongId === song.id ? "✓ Copied" : "Copy"}
                              </button>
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
                          </div>

                          {/* YouTube / Reference Audio Section */}
                          <div className="rounded-xl bg-slate-900/80 border border-red-400/20 p-3.5 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-red-300">
                                ▶ Reference Video / Practice Audio
                              </span>
                              {safeRefUrl && (
                                <a
                                  href={safeRefUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[11px] font-semibold text-amber-300 hover:underline"
                                >
                                  Open link ↗
                                </a>
                              )}
                            </div>

                            {embedUrl && (
                              <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-red-400/25 bg-black">
                                <iframe
                                  src={embedUrl}
                                  title={`${song.title} reference video`}
                                  className="w-full h-full"
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                  allowFullScreen
                                />
                              </div>
                            )}

                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="url"
                                placeholder="Paste YouTube or audio reference URL (https://...)"
                                value={draftUrl}
                                onChange={(e) =>
                                  setVideoUrlDrafts((prev) => ({
                                    ...prev,
                                    [song.id]: e.target.value,
                                  }))
                                }
                                className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950/90 border border-white/10 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                              />
                              <button
                                type="button"
                                disabled={isSavingThisVideo}
                                onClick={() => handleSaveVideoUrl(song.id)}
                                className="px-3.5 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 disabled:opacity-45 text-red-200 border border-red-400/35 text-xs font-semibold transition cursor-pointer shrink-0"
                              >
                                {isSavingThisVideo ? "Saving..." : "Save Link"}
                              </button>
                            </div>

                            {thisVideoFeedback && (
                              <p
                                className={`text-[11px] font-medium ${
                                  thisVideoFeedback.type === "success"
                                    ? "text-emerald-300"
                                    : "text-rose-300"
                                }`}
                              >
                                {thisVideoFeedback.text}
                              </p>
                            )}
                          </div>

                          {/* Recent Sung History List */}
                          {usageList.length > 0 && (
                            <div className="rounded-xl bg-slate-900/80 border border-emerald-400/20 px-3.5 py-2.5">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300 mb-1.5">
                                Recent Setlist History ({usageList.length}{" "}
                                {usageList.length === 1 ? "time" : "times"})
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {usageList.slice(0, 5).map((occ, i) => (
                                  <span
                                    key={`${occ.date}-${i}`}
                                    className="text-xs px-2.5 py-1 rounded-lg bg-slate-800/90 border border-white/10 text-slate-200"
                                  >
                                    <strong className="text-amber-200">
                                      {formatReadableDate(occ.date)}
                                    </strong>{" "}
                                    - {occ.setlistName}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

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

                          <div
                            style={{ fontSize: `${lyricFontSize}px`, lineHeight: 1.55 }}
                            className="whitespace-pre font-mono p-3.5 sm:p-4 rounded-xl bg-[#070b12] border border-amber-400/15 overflow-x-auto"
                          >
                            {renderColoredLyrics(renderedText)}
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ========================================================= */}
        {/* TAB 2: MOST SUNG / LEAST SUNG STATS DASHBOARD             */}
        {/* ========================================================= */}
        {activeTab === "stats" && (
          <div className="space-y-6">
            {loading ? (
              <div className="rounded-2xl bg-slate-900/75 border border-amber-400/20 p-8 text-center text-sm text-amber-200/80 animate-pulse">
                ✨ Calculating song stats...
              </div>
            ) : (
              <>
                {/* Summary KPI Cards */}
                <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-2xl bg-slate-900/85 border border-amber-400/25 p-4">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                      Total Songs
                    </p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-amber-300 mt-1">
                      {rotationStats.totalSongs}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-slate-900/85 border border-emerald-400/25 p-4">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                      Total Plays
                    </p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-emerald-300 mt-1">
                      {rotationStats.totalPlays}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-slate-900/85 border border-red-400/25 p-4">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                      With Video Link
                    </p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-red-300 mt-1">
                      {rotationStats.withVideoCount}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-slate-900/85 border border-sky-400/25 p-4">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                      Never Sung Yet
                    </p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-sky-300 mt-1">
                      {rotationStats.neverSungCount}
                    </p>
                  </div>
                </section>

                {/* Two-column Leaderboard */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Most Sung */}
                  <section className="rounded-2xl bg-slate-900/85 border border-amber-400/25 p-4 sm:p-5 shadow-lg space-y-3">
                    <div>
                      <h2 className="text-base sm:text-lg font-bold text-amber-200 flex items-center gap-2">
                        <span>🔥</span>
                        <span>Most Sung Songs</span>
                      </h2>
                      <p className="text-xs text-slate-400">
                        Top songs appearing most often in your setlists.
                      </p>
                    </div>

                    {rotationStats.mostSung.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">
                        No setlist play history yet.
                      </p>
                    ) : (
                      <ol className="space-y-2.5">
                        {rotationStats.mostSung.map((item, idx) => {
                          const pct = Math.max(
                            8,
                            Math.round((item.count / rotationStats.maxPlayCount) * 100)
                          );
                          return (
                            <li key={item.song.id}>
                              <button
                                type="button"
                                onClick={() => jumpToSongInBank(item.song.id)}
                                className="w-full text-left rounded-xl bg-slate-800/70 hover:bg-slate-800 border border-white/10 hover:border-amber-400/35 p-3 transition cursor-pointer space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="flex items-center gap-2 min-w-0">
                                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/35 shrink-0">
                                      #{idx + 1}
                                    </span>
                                    <span className="font-semibold text-sm text-white truncate">
                                      {item.song.title}
                                    </span>
                                  </span>
                                  <span className="text-xs font-extrabold text-amber-300 shrink-0">
                                    {item.count}x
                                  </span>
                                </div>

                                <div className="w-full h-1.5 rounded-full bg-slate-950 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>

                                {item.lastDate && (
                                  <p className="text-[11px] text-slate-400">
                                    Last sung: {formatReadableDate(item.lastDate)} (
                                    {getDaysAgoLabel(item.lastDate)})
                                  </p>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </section>

                  {/* Least Recently Sung / Rotation Picks */}
                  <section className="rounded-2xl bg-slate-900/85 border border-emerald-400/25 p-4 sm:p-5 shadow-lg space-y-3">
                    <div>
                      <h2 className="text-base sm:text-lg font-bold text-emerald-200 flex items-center gap-2">
                        <span>🌱</span>
                        <span>Least Recently Sung</span>
                      </h2>
                      <p className="text-xs text-slate-400">
                        Songs due for rotation or never added to a setlist yet.
                      </p>
                    </div>

                    {rotationStats.leastSung.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4 text-center">
                        No songs found in library.
                      </p>
                    ) : (
                      <ol className="space-y-2.5">
                        {rotationStats.leastSung.map((item, idx) => (
                          <li key={item.song.id}>
                            <button
                              type="button"
                              onClick={() => jumpToSongInBank(item.song.id)}
                              className="w-full text-left rounded-xl bg-slate-800/70 hover:bg-slate-800 border border-white/10 hover:border-emerald-400/35 p-3 transition cursor-pointer flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/35 shrink-0">
                                    #{idx + 1}
                                  </span>
                                  <span className="font-semibold text-sm text-white truncate">
                                    {item.song.title}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-400 pl-9">
                                  {item.lastDate
                                    ? `Last sung: ${formatReadableDate(item.lastDate)} (${getDaysAgoLabel(
                                        item.lastDate
                                      )})`
                                    : "Never sung in setlist history"}
                                </p>
                              </div>

                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                                  item.count === 0
                                    ? "bg-sky-500/15 text-sky-200 border-sky-400/30"
                                    : "bg-slate-900 text-emerald-300 border-emerald-400/25"
                                }`}
                              >
                                {item.count === 0 ? "New" : `${item.count}x`}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                </div>
              </>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 3: SONG REQUEST / SUGGESTION BOX                      */}
        {/* ========================================================= */}
        {activeTab === "requests" && (
          <div className="space-y-6">
            <section className="rounded-2xl bg-slate-900/85 border border-amber-400/25 p-4 sm:p-6 shadow-[0_10px_35px_rgba(0,0,0,0.45)] backdrop-blur-md">
              <h2 className="text-base sm:text-lg font-bold text-amber-200 mb-1 flex items-center gap-2">
                <span>💡</span>
                <span>Suggest a Song to Learn</span>
              </h2>
              <p className="text-xs text-slate-400 mb-4">
                Submitting as <strong className="text-amber-200">{currentUserName}</strong>
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                <div>
                  <label htmlFor="req-title" className="block text-xs font-medium text-amber-200/80 mb-1">
                    Song Title *
                  </label>
                  <input
                    id="req-title"
                    type="text"
                    placeholder="e.g. Gratitude / O Come All Ye Faithful"
                    value={reqTitle}
                    onChange={(e) => setReqTitle(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label htmlFor="req-artist" className="block text-xs font-medium text-amber-200/80 mb-1">
                    Artist / Worship Team
                  </label>
                  <input
                    id="req-artist"
                    type="text"
                    placeholder="e.g. Brandon Lake / Hillsong"
                    value={reqArtist}
                    onChange={(e) => setReqArtist(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label htmlFor="req-key" className="block text-xs font-medium text-amber-200/80 mb-1">
                    Suggested Key
                  </label>
                  <select
                    id="req-key"
                    value={reqKey}
                    onChange={(e) => setReqKey(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="">-- Optional --</option>
                    {CHORDS.map((k) => (
                      <option key={k} value={k}>
                        Key of {k}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="req-youtube" className="block text-xs font-medium text-amber-200/80 mb-1">
                    YouTube Reference Link
                  </label>
                  <input
                    id="req-youtube"
                    type="url"
                    placeholder="https://youtube.com/watch?v=..."
                    value={reqYoutube}
                    onChange={(e) => setReqYoutube(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="mb-4">
                <label htmlFor="req-notes" className="block text-xs font-medium text-amber-200/80 mb-1">
                  Note for Song Leaders / Musicians (Optional)
                </label>
                <input
                  id="req-notes"
                  type="text"
                  placeholder="e.g. Maganda ito para sa Christmas service / Opening upbeat song"
                  value={reqNotes}
                  onChange={(e) => setReqNotes(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-800/90 border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <button
                type="button"
                onClick={handleAddRequest}
                disabled={submittingReq || !reqTitle.trim()}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-red-600 via-amber-600 to-emerald-600 hover:brightness-110 disabled:opacity-50 text-white text-sm font-semibold shadow-lg shadow-amber-950/40 transition cursor-pointer"
              >
                {submittingReq ? "Submitting..." : "Submit Song Suggestion"}
              </button>

              {reqMessage && (
                <p
                  role="alert"
                  aria-live="polite"
                  className={`mt-3 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border ${
                    reqMessage.type === "success"
                      ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/35"
                      : "bg-rose-500/15 text-rose-200 border-rose-400/35"
                  }`}
                >
                  {reqMessage.text}
                </p>
              )}
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-bold text-amber-200">
                  Team Song Suggestions (Sorted by Votes)
                </h2>
                <button
                  type="button"
                  onClick={loadRequests}
                  disabled={loadingRequests}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-400/20 text-xs text-amber-200 cursor-pointer disabled:opacity-50"
                >
                  {loadingRequests ? "..." : "↻ Refresh"}
                </button>
              </div>

              {loadingRequests ? (
                <div className="rounded-2xl bg-slate-900/75 border border-amber-400/20 p-8 text-center text-sm text-amber-200/80 animate-pulse">
                  ✨ Loading suggestions...
                </div>
              ) : sortedRequests.length === 0 ? (
                <div className="rounded-2xl bg-slate-900/75 border border-amber-400/20 p-8 text-center text-sm text-slate-300">
                  No song suggestions yet. Be the first to recommend a song!
                </div>
              ) : (
                sortedRequests.map((req, idx) => {
                  const upvoteList = Array.isArray(req.upvotes) ? req.upvotes : [];
                  const hasUpvoted = currentUserId ? upvoteList.includes(currentUserId) : false;
                  const isOwner = currentUserId && req.user_id === currentUserId;
                  const safeYt = isSafeHttpUrl(req.youtube_url) ? req.youtube_url!.trim() : null;

                  return (
                    <article
                      key={req.id}
                      className="rounded-2xl bg-slate-900/85 border border-amber-400/20 hover:border-amber-400/40 p-4 sm:p-5 shadow-lg backdrop-blur-md flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-200 border border-amber-400/35">
                            #{idx + 1}
                          </span>
                          <h3 className="font-bold text-base sm:text-lg text-white">
                            {req.title}
                          </h3>
                          {req.suggested_key && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-800 text-amber-300 border border-amber-400/25">
                              Key: {req.suggested_key}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-400">
                          {req.artist ? `${req.artist} • ` : ""}
                          Suggested by{" "}
                          <span className="text-amber-200 font-medium">{req.requested_by}</span>
                        </p>

                        {req.notes && (
                          <p className="text-xs sm:text-sm text-slate-200/90 bg-slate-800/60 border border-white/5 rounded-xl px-3 py-2">
                            “{req.notes}”
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          {safeYt && (
                            <a
                              href={safeYt}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-200 border border-red-400/30 text-xs font-semibold transition"
                            >
                              <span>▶</span>
                              <span>Watch on YouTube ↗</span>
                            </a>
                          )}

                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => handleDeleteRequest(req.id)}
                              className="text-xs text-rose-300/80 hover:text-rose-200 hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleUpvote(req)}
                        className={`flex flex-col items-center justify-center min-w-[62px] py-2.5 px-3 rounded-2xl border transition cursor-pointer shrink-0 ${
                          hasUpvoted
                            ? "bg-emerald-500/25 text-emerald-200 border-emerald-400/60 shadow-[0_0_15px_rgba(16,185,129,0.2)]"
                            : "bg-slate-800/90 text-slate-300 border-white/15 hover:border-amber-400/40"
                        }`}
                        title={hasUpvoted ? "Remove your vote" : "Upvote this song"}
                      >
                        <span className="text-sm font-extrabold leading-none">▲</span>
                        <span className="text-sm sm:text-base font-extrabold mt-1">
                          {upvoteList.length}
                        </span>
                        <span className="text-[10px] uppercase tracking-wider opacity-80">
                          {hasUpvoted ? "Voted" : "Vote"}
                        </span>
                      </button>
                    </article>
                  );
                })
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}