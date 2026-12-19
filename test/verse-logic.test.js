// Tests for verse-logic.js — run with: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Logic = require("../verse-logic.js");
const verses = require("../verses.json");

test("dayKey formats a local date as YYYY-MM-DD", () => {
  assert.equal(Logic.dayKey(new Date(2026, 11, 18)), "2026-12-18");
  assert.equal(Logic.dayKey(new Date(2027, 0, 5)), "2027-01-05");
});

test("dailyIndex is deterministic for the same day", () => {
  const a = Logic.dailyIndex("2026-12-18", 36);
  const b = Logic.dailyIndex("2026-12-18", 36);
  assert.equal(a, b);
  assert.ok(a >= 0 && a < 36);
});

test("dailyIndex varies across days and stays in range", () => {
  const seen = new Set();
  for (let d = 1; d <= 28; d++) {
    const key = `2026-12-${String(d).padStart(2, "0")}`;
    const idx = Logic.dailyIndex(key, 36);
    assert.ok(idx >= 0 && idx < 36, `index ${idx} out of range`);
    seen.add(idx);
  }
  assert.ok(seen.size > 10, "daily verses should rotate across the month");
});

test("dailyIndex returns -1 for an empty list", () => {
  assert.equal(Logic.dailyIndex("2026-12-18", 0), -1);
});

test("initialIndex uses the daily verse on a new day", () => {
  const idx = Logic.initialIndex(
    { date: "2026-12-17", source: verses[3].source },
    "2026-12-18",
    verses
  );
  assert.equal(idx, Logic.dailyIndex("2026-12-18", verses.length));
});

test("initialIndex keeps the saved verse on the same day (source format)", () => {
  assert.equal(
    Logic.initialIndex(
      { date: "2026-12-18", source: verses[7].source },
      "2026-12-18",
      verses
    ),
    7
  );
});

test("initialIndex resolves the saved source even if verses are reordered", () => {
  const reordered = [...verses].reverse();
  const target = verses[7];
  const idx = Logic.initialIndex(
    { date: "2026-12-18", source: target.source },
    "2026-12-18",
    reordered
  );
  assert.equal(reordered[idx].source, target.source);
});

test("initialIndex migrates legacy {date, index} state on the same day", () => {
  assert.equal(
    Logic.initialIndex({ date: "2026-12-18", index: 7 }, "2026-12-18", verses),
    7
  );
});

test("initialIndex falls back to daily for invalid saved state", () => {
  const daily = Logic.dailyIndex("2026-12-18", verses.length);
  assert.equal(Logic.initialIndex(null, "2026-12-18", verses), daily);
  assert.equal(
    Logic.initialIndex({ date: "2026-12-18", index: 999 }, "2026-12-18", verses),
    daily
  );
  assert.equal(
    Logic.initialIndex({ date: "2026-12-18", index: "x" }, "2026-12-18", verses),
    daily
  );
  assert.equal(
    Logic.initialIndex(
      { date: "2026-12-18", source: "Bhagavad Gita 99.99" },
      "2026-12-18",
      verses
    ),
    daily
  );
});

// --- Dailiness label (isDailyIndex) ---
// The popup labels the shown verse "Verse of the day" exactly when
// isDailyIndex(resolvedIndex, today, count) is true, where the
// resolved index comes from initialIndex on open and from
// pickNextIndex on New Verse. These tests compose the same calls.

function labelIsDaily(state, todayKey) {
  const idx = Logic.initialIndex(state, todayKey, verses);
  return Logic.isDailyIndex(idx, todayKey, verses.length);
}

test("isDailyIndex is true only for the day's daily index", () => {
  const daily = Logic.dailyIndex("2026-12-18", verses.length);
  assert.equal(Logic.isDailyIndex(daily, "2026-12-18", verses.length), true);
  for (let i = 0; i < verses.length; i++) {
    if (i !== daily) {
      assert.equal(Logic.isDailyIndex(i, "2026-12-18", verses.length), false);
    }
  }
  assert.equal(Logic.isDailyIndex(-1, "2026-12-18", verses.length), false);
  assert.equal(Logic.isDailyIndex(0, "2026-12-18", 0), false);
});

test("label: first open today is the daily verse", () => {
  assert.equal(labelIsDaily(null, "2026-12-18"), true);
});

test("label: same-day reopen of the daily verse stays daily", () => {
  // Regression: the popup used to label by "was there saved state",
  // so reopening the same day showed the daily verse labelled
  // "Another verse".
  const daily = Logic.dailyIndex("2026-12-18", verses.length);
  const saved = Logic.stateForVerse("2026-12-18", verses[daily]);
  assert.equal(labelIsDaily(saved, "2026-12-18"), true);
});

test("label: after New Verse the verse is not daily", () => {
  const daily = Logic.dailyIndex("2026-12-18", verses.length);
  const next = Logic.pickNextIndex(daily, verses.length, () => 0.5);
  assert.notEqual(next, daily);
  assert.equal(Logic.isDailyIndex(next, "2026-12-18", verses.length), false);
});

test("label: reopen after New Verse stays non-daily", () => {
  const daily = Logic.dailyIndex("2026-12-18", verses.length);
  const next = Logic.pickNextIndex(daily, verses.length, () => 0.5);
  const saved = Logic.stateForVerse("2026-12-18", verses[next]);
  assert.equal(labelIsDaily(saved, "2026-12-18"), false);
});

test("label: next day returns to that day's daily verse", () => {
  const daily = Logic.dailyIndex("2026-12-18", verses.length);
  const next = Logic.pickNextIndex(daily, verses.length, () => 0.5);
  const saved = Logic.stateForVerse("2026-12-18", verses[next]);
  const idx = Logic.initialIndex(saved, "2026-12-19", verses);
  assert.equal(idx, Logic.dailyIndex("2026-12-19", verses.length));
  assert.equal(labelIsDaily(saved, "2026-12-19"), true);
});

test("stateForVerse persists {date, source}, not an array index", () => {
  const state = Logic.stateForVerse("2026-12-18", verses[2]);
  assert.deepEqual(state, { date: "2026-12-18", source: verses[2].source });
  assert.ok(!("index" in state));
});

test("pickNextIndex never repeats the current verse", () => {
  for (let current = 0; current < 36; current++) {
    for (let i = 0; i < 50; i++) {
      const next = Logic.pickNextIndex(current, 36);
      assert.notEqual(next, current);
      assert.ok(next >= 0 && next < 36);
    }
  }
});

test("pickNextIndex handles single-item and empty lists", () => {
  assert.equal(Logic.pickNextIndex(0, 1), 0);
  assert.equal(Logic.pickNextIndex(0, 0), -1);
});

test("pickNextIndex uses the offset method (every other verse equally likely)", () => {
  // count 5, current 2: offsets 1..4 map to 3, 4, 0, 1.
  // rand() in [0, .25) -> offset 1; [.25, .5) -> 2; [.5, .75) -> 3; [.75, 1) -> 4.
  assert.equal(Logic.pickNextIndex(2, 5, () => 0.0), 3);
  assert.equal(Logic.pickNextIndex(2, 5, () => 0.25), 4);
  assert.equal(Logic.pickNextIndex(2, 5, () => 0.5), 0);
  assert.equal(Logic.pickNextIndex(2, 5, () => 0.99), 1);
});

test("pickNextIndex reaches every other verse exactly once per offset cycle", () => {
  const count = 36;
  const current = 10;
  const reached = new Set();
  for (let k = 0; k < count - 1; k++) {
    const rand = () => (k + 0.5) / (count - 1);
    reached.add(Logic.pickNextIndex(current, count, rand));
  }
  assert.equal(reached.size, count - 1);
  assert.ok(!reached.has(current));
});

test("pickNextIndex falls back to a plain random pick for invalid current", () => {
  assert.equal(Logic.pickNextIndex(-1, 10, () => 0.5), 5);
  assert.equal(Logic.pickNextIndex(99, 10, () => 0.5), 5);
});

test("generation token: a pending start goes stale on invalidate", () => {
  const token = Logic.createGenerationToken();
  const first = token.begin();
  assert.ok(token.isCurrent(first));
  // Stop pressed while the voice lookup is still pending.
  token.invalidate();
  assert.ok(!token.isCurrent(first), "stale start must not speak");
});

test("generation token: a newer Play supersedes an older pending start", () => {
  const token = Logic.createGenerationToken();
  const first = token.begin();
  const second = token.begin();
  assert.ok(!token.isCurrent(first));
  assert.ok(token.isCurrent(second));
  // Tokens increase monotonically.
  assert.ok(second > first);
  const afterStop = token.invalidate();
  assert.ok(afterStop > second);
  assert.ok(!token.isCurrent(second));
});

test("dedupeVerses removes duplicates by normalized Sanskrit", () => {
  const input = [
    { sanskrit: "न हि ज्ञानेन सदृशं पवित्रमिह विद्यते।", translation: "a" },
    { sanskrit: "न हि ज्ञानेन सदृशं पवित्रमिह विद्यते", translation: "b" },
    { sanskrit: "यतो धर्मस्ततो जयः।", translation: "c" },
    { sanskrit: "", translation: "empty" },
    null,
  ];
  const out = Logic.dedupeVerses(input);
  assert.equal(out.length, 2);
  assert.equal(out[0].translation, "a");
});

test("verses.json has 36 unique verses with sanskrit/translation/source", () => {
  assert.ok(Array.isArray(verses));
  assert.equal(verses.length, 36);
  const deduped = Logic.dedupeVerses(verses);
  assert.equal(deduped.length, verses.length, "verses.json contains duplicates");
  const sources = new Set();
  for (const v of verses) {
    assert.ok(v.sanskrit && v.sanskrit.length > 0, "missing sanskrit");
    assert.ok(v.translation && v.translation.length > 0, "missing translation");
    assert.ok(v.source && v.source.length > 0, "missing source");
    assert.ok(!sources.has(v.source), `duplicate source: ${v.source}`);
    sources.add(v.source);
    // References live in `source`, not embedded in the translation text.
    assert.ok(
      !/\((Bhagavad Gita|Mahabharata)/.test(v.translation),
      `translation embeds a reference: ${v.translation}`
    );
  }
});

test("every verse source is a precise Gita or Mahabharata citation", () => {
  for (const v of verses) {
    assert.ok(
      /^Bhagavad Gita \d+\.\d+$/.test(v.source) ||
        /^Mahabharata, \w+ Parva \d+\.\d+\.\d+$/.test(v.source),
      `imprecise or out-of-scope source: ${v.source}`
    );
  }
  const joined = verses.map((v) => v.source).join(" ");
  assert.ok(!/Manusmriti|Upanishad|Bhartrihari/.test(joined));
});

test("Bhagavad Gita 6.40 carries the full verse (both lines)", () => {
  const v = verses.find((x) => x.source === "Bhagavad Gita 6.40");
  assert.ok(v, "BG 6.40 should be present");
  assert.ok(v.sanskrit.includes("पार्थ नैवेह नामुत्र विनाशस्तस्य विद्यते"));
  assert.ok(v.sanskrit.includes("न हि कल्याणकृत्कश्चिद्दुर्गतिं तात गच्छति"));
});

test("verses.json does not contain the old Prabhupada-echoing 18.66 rendering", () => {
  const joined = verses.map((v) => v.translation).join(" ");
  assert.ok(!joined.includes("Abandon all varieties of religion"));
  const v1866 = verses.find((v) => v.source === "Bhagavad Gita 18.66");
  assert.ok(v1866, "BG 18.66 should still be present with an original rendering");
});

// --- Contrast (WCAG relative luminance) ---

function relativeLuminance(hex) {
  const c = hex.replace("#", "");
  const rgb = [0, 2, 4]
    .map((i) => parseInt(c.substr(i, 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function cssColor(css, selector) {
  const block = css.match(new RegExp("\\" + selector + "\\s*\\{([^}]*)\\}"));
  assert.ok(block, `selector ${selector} not found in styles.css`);
  const color = block[1].match(/color:\s*(#[0-9a-fA-F]{6})/);
  assert.ok(color, `no color in ${selector}`);
  return color[1];
}

test("verse-kind, source, and audio-note meet WCAG AA contrast (≥4.5:1)", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
  const pageBg = "#f5f5dc";
  const cardBg = "#fffdf5";
  const kind = contrastRatio(cssColor(css, ".verse-kind"), pageBg);
  const source = contrastRatio(cssColor(css, ".source"), cardBg);
  const note = contrastRatio(cssColor(css, ".audio-note"), pageBg);
  assert.ok(kind >= 4.5, `.verse-kind contrast ${kind.toFixed(2)} < 4.5`);
  assert.ok(source >= 4.5, `.source contrast ${source.toFixed(2)} < 4.5`);
  assert.ok(note >= 4.5, `.audio-note contrast ${note.toFixed(2)} < 4.5`);
});
