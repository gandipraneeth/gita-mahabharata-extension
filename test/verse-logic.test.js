// Tests for verse-logic.js — run with: node --test
const test = require("node:test");
const assert = require("node:assert/strict");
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
    { date: "2026-12-17", index: 3 },
    "2026-12-18",
    36
  );
  assert.equal(idx, Logic.dailyIndex("2026-12-18", 36));
});

test("initialIndex keeps the saved verse on the same day", () => {
  assert.equal(
    Logic.initialIndex({ date: "2026-12-18", index: 7 }, "2026-12-18", 36),
    7
  );
});

test("initialIndex falls back to daily for invalid saved state", () => {
  const daily = Logic.dailyIndex("2026-12-18", 36);
  assert.equal(Logic.initialIndex(null, "2026-12-18", 36), daily);
  assert.equal(
    Logic.initialIndex({ date: "2026-12-18", index: 999 }, "2026-12-18", 36),
    daily
  );
  assert.equal(
    Logic.initialIndex({ date: "2026-12-18", index: "x" }, "2026-12-18", 36),
    daily
  );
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

test("pickNextIndex honors an injected random source", () => {
  // rand() = 0.5 with count 10 -> index 5, which differs from current 3.
  assert.equal(Logic.pickNextIndex(3, 10, () => 0.5), 5);
  // rand() lands on current index 5 -> bumped to 6.
  assert.equal(Logic.pickNextIndex(5, 10, () => 0.5), 6);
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

test("verses.json has unique verses with sanskrit/translation/source", () => {
  assert.ok(Array.isArray(verses));
  assert.ok(verses.length >= 30, `expected 30+ verses, got ${verses.length}`);
  const deduped = Logic.dedupeVerses(verses);
  assert.equal(deduped.length, verses.length, "verses.json contains duplicates");
  for (const v of verses) {
    assert.ok(v.sanskrit && v.sanskrit.length > 0, "missing sanskrit");
    assert.ok(v.translation && v.translation.length > 0, "missing translation");
    assert.ok(v.source && v.source.length > 0, "missing source");
    // References live in `source`, not embedded in the translation text.
    assert.ok(
      !/\((Bhagavad Gita|Mahabharata)/.test(v.translation),
      `translation embeds a reference: ${v.translation}`
    );
  }
});

test("verses.json does not contain the old Prabhupada-echoing 18.66 rendering", () => {
  const joined = verses.map((v) => v.translation).join(" ");
  assert.ok(!joined.includes("Abandon all varieties of religion"));
  const v1866 = verses.find((v) => v.source === "Bhagavad Gita 18.66");
  assert.ok(v1866, "BG 18.66 should still be present with an original rendering");
});
