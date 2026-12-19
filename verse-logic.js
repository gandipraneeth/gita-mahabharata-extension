// verse-logic.js — pure verse-selection logic for the Daily Gita & Mahabharata extension.
// No DOM or chrome.* access here, so it can be unit-tested with node:test.
// Loaded in the popup before popup.js; also exportable via CommonJS for tests.
(function (global) {
  "use strict";

  // Normalize a Sanskrit string for duplicate detection:
  // collapse whitespace and strip trailing danda/punctuation differences.
  function normalizeSanskrit(text) {
    return String(text || "")
      .replace(/\s+/g, " ")
      .replace(/[।॥\s]+$/u, "")
      .trim();
  }

  // Return a new array with duplicate verses removed (first occurrence wins).
  function dedupeVerses(verses) {
    var seen = new Set();
    var out = [];
    (verses || []).forEach(function (verse) {
      if (!verse || !verse.sanskrit) return;
      var key = normalizeSanskrit(verse.sanskrit);
      if (seen.has(key)) return;
      seen.add(key);
      out.push(verse);
    });
    return out;
  }

  // Local-calendar day key, e.g. "2026-12-18". Uses local time so the
  // daily verse changes at the user's midnight.
  function dayKey(date) {
    var d = date instanceof Date ? date : new Date(date);
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  // Small stable string hash (djb2 variant). Deterministic across runs.
  function hashString(str) {
    var hash = 5381;
    var s = String(str);
    for (var i = 0; i < s.length; i++) {
      hash = ((hash << 5) + hash + s.charCodeAt(i)) >>> 0;
    }
    return hash;
  }

  // Deterministic verse index for a given day key.
  function dailyIndex(key, count) {
    if (!count || count < 1) return -1;
    return hashString(key) % count;
  }

  // Whether a resolved verse index IS the daily verse for a day key.
  // Dailiness is a property of the verse being shown, not of whether
  // saved state existed: reopening the popup later the same day shows
  // the saved verse, and when that saved verse is the daily one it
  // must still be labelled "Verse of the day". Compare the resolved
  // index (initialIndex resolves saved state by source) against
  // dailyIndex for the same day.
  function isDailyIndex(index, key, count) {
    if (!Number.isInteger(index) || index < 0) return false;
    return index === dailyIndex(key, count);
  }

  // Pick a random index different from `currentIndex` (no immediate repeats).
  // Offset method: choose an offset uniformly from 1..count-1 and step
  // forward from the current index, so every other verse is equally likely.
  // (The naive "random index, bump by one on a repeat" approach makes the
  // verse after the current one twice as likely as the rest.)
  // `rand` is injectable for tests; defaults to Math.random.
  function pickNextIndex(currentIndex, count, rand) {
    if (!count || count < 1) return -1;
    if (count === 1) return 0;
    var random = typeof rand === "function" ? rand : Math.random;
    if (
      !Number.isInteger(currentIndex) ||
      currentIndex < 0 ||
      currentIndex >= count
    ) {
      return Math.floor(random() * count);
    }
    var offset = 1 + Math.floor(random() * (count - 1));
    return (currentIndex + offset) % count;
  }

  // Find a verse by its source citation (the stable verse id we persist).
  function indexOfSource(verses, source) {
    if (!Array.isArray(verses) || !source) return -1;
    for (var i = 0; i < verses.length; i++) {
      if (verses[i] && verses[i].source === source) return i;
    }
    return -1;
  }

  // Build the persisted state for a shown verse. We store the verse's
  // source citation rather than its array index, so reordering or
  // editing verses.json in a future version cannot silently point the
  // saved state at a different verse.
  function stateForVerse(date, verse) {
    return { date: date, source: verse ? verse.source : null };
  }

  // Decide which verse to show when the popup opens.
  // - New day (or no saved state): the deterministic daily verse.
  // - Same day as saved state: keep showing the saved verse.
  // `verses` is the verse array; a bare count is also accepted for
  // callers that only need the legacy index behavior.
  // Saved state in the current format is { date, source }. State saved
  // by older versions ({ date, index }) is migrated gracefully: a valid
  // same-day index is honored once, and the caller re-saves in the new
  // format.
  function initialIndex(state, todayKey, verses) {
    var list = Array.isArray(verses) ? verses : null;
    var count = list ? list.length : verses;
    if (!count || count < 1) return -1;
    if (state && state.date === todayKey) {
      if (list && state.source) {
        var bySource = indexOfSource(list, state.source);
        if (bySource >= 0) return bySource;
      }
      if (
        Number.isInteger(state.index) &&
        state.index >= 0 &&
        state.index < count
      ) {
        return state.index;
      }
    }
    return dailyIndex(todayKey, count);
  }

  // Monotonically increasing generation token for async speech starts.
  // Play captures a token via begin(); when the async voice lookup
  // resolves, playback only starts if that token is still current.
  // Stop and New Verse call invalidate(), which makes any pending
  // start stale — so Stop cancels a not-yet-started utterance too,
  // not just speech already in progress.
  function createGenerationToken() {
    var generation = 0;
    return {
      begin: function () {
        generation += 1;
        return generation;
      },
      invalidate: function () {
        generation += 1;
        return generation;
      },
      isCurrent: function (token) {
        return token === generation;
      },
      current: function () {
        return generation;
      },
    };
  }

  var api = {
    normalizeSanskrit: normalizeSanskrit,
    dedupeVerses: dedupeVerses,
    dayKey: dayKey,
    hashString: hashString,
    dailyIndex: dailyIndex,
    isDailyIndex: isDailyIndex,
    pickNextIndex: pickNextIndex,
    indexOfSource: indexOfSource,
    stateForVerse: stateForVerse,
    initialIndex: initialIndex,
    createGenerationToken: createGenerationToken,
  };

  global.VerseLogic = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
