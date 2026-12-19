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

  // Pick a random index different from `currentIndex` (no immediate repeats).
  // `rand` is injectable for tests; defaults to Math.random.
  function pickNextIndex(currentIndex, count, rand) {
    if (!count || count < 1) return -1;
    if (count === 1) return 0;
    var random = typeof rand === "function" ? rand : Math.random;
    var next = Math.floor(random() * count);
    if (next === currentIndex) {
      next = (next + 1) % count;
    }
    return next;
  }

  // Decide which verse to show when the popup opens.
  // - New day (or no saved state): the deterministic daily verse.
  // - Same day as saved state: keep showing the saved verse.
  function initialIndex(state, todayKey, count) {
    if (!count || count < 1) return -1;
    if (
      state &&
      state.date === todayKey &&
      Number.isInteger(state.index) &&
      state.index >= 0 &&
      state.index < count
    ) {
      return state.index;
    }
    return dailyIndex(todayKey, count);
  }

  var api = {
    normalizeSanskrit: normalizeSanskrit,
    dedupeVerses: dedupeVerses,
    dayKey: dayKey,
    hashString: hashString,
    dailyIndex: dailyIndex,
    pickNextIndex: pickNextIndex,
    initialIndex: initialIndex,
  };

  global.VerseLogic = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
