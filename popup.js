// popup.js — Daily Gita & Mahabharata Verses popup.
//
// Behavior:
// - Shows a deterministic "verse of the day" (changes at local midnight).
// - "New Verse" picks another verse without immediate repeats.
// - The currently shown verse is persisted in chrome.storage.local, so
//   reopening the popup the same day shows the same verse.
// - Audio uses speechSynthesis with voice selection and a Stop control.
(function () {
  "use strict";

  var Logic = window.VerseLogic;
  var STORAGE_KEY = "verseState";

  var els = {};
  var verses = [];
  var currentIndex = -1;
  var speaking = false;

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    els.sanskrit = document.getElementById("sanskrit");
    els.translation = document.getElementById("translation");
    els.source = document.getElementById("source");
    els.kind = document.getElementById("verse-kind");
    els.errorNote = document.getElementById("error-note");
    els.audioNote = document.getElementById("audio-note");
    els.newVerse = document.getElementById("new-verse");
    els.playSanskrit = document.getElementById("play-sanskrit");
    els.playEnglish = document.getElementById("play-english");
    els.stopAudio = document.getElementById("stop-audio");
    els.retry = document.getElementById("retry-load");

    // Attach listeners immediately so the buttons are never dead,
    // even while verses are still loading or if loading fails.
    els.newVerse.addEventListener("click", onNewVerse);
    els.playSanskrit.addEventListener("click", function () {
      playCurrent("sanskrit");
    });
    els.playEnglish.addEventListener("click", function () {
      playCurrent("english");
    });
    els.stopAudio.addEventListener("click", stopSpeaking);
    els.retry.addEventListener("click", loadVerses);

    setControlsEnabled(false);
    loadVerses();
  }

  function setControlsEnabled(enabled) {
    els.newVerse.disabled = !enabled;
    els.playSanskrit.disabled = !enabled;
    els.playEnglish.disabled = !enabled;
  }

  function loadVerses() {
    els.errorNote.hidden = true;
    els.sanskrit.textContent = "Loading…";
    els.translation.textContent = "Loading…";
    els.source.textContent = "";

    var url =
      typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.getURL
        ? chrome.runtime.getURL("verses.json")
        : "verses.json";

    fetch(url)
      .then(function (response) {
        if (!response.ok) {
          throw new Error("verses.json request failed: " + response.status);
        }
        return response.json();
      })
      .then(function (data) {
        verses = Logic.dedupeVerses(Array.isArray(data) ? data : []);
        if (verses.length === 0) {
          throw new Error("verses.json contained no usable verses");
        }
        return readState().then(function (state) {
          var today = Logic.dayKey(new Date());
          var isNewDay = !state || state.date !== today;
          currentIndex = Logic.initialIndex(state, today, verses.length);
          renderVerse(isNewDay);
          saveState(today, currentIndex);
          setControlsEnabled(true);
        });
      })
      .catch(function (error) {
        console.error("Error loading verses:", error);
        // Show an inline error with Retry; keep the verse elements intact.
        els.sanskrit.textContent = "The verses could not be loaded.";
        els.translation.textContent = "";
        els.source.textContent = "";
        els.errorNote.hidden = false;
        setControlsEnabled(false);
      });
  }

  function renderVerse(isDaily) {
    var verse = verses[currentIndex];
    if (!verse) return;
    els.sanskrit.textContent = verse.sanskrit;
    els.translation.textContent = verse.translation || "";
    els.source.textContent = verse.source ? "— " + verse.source : "";
    els.kind.textContent = isDaily ? "Verse of the day" : "Another verse";
  }

  function onNewVerse() {
    if (verses.length === 0) return;
    stopSpeaking();
    currentIndex = Logic.pickNextIndex(currentIndex, verses.length);
    renderVerse(false);
    saveState(Logic.dayKey(new Date()), currentIndex);
  }

  // --- Storage (chrome.storage.local with a localStorage fallback) ---

  function readState() {
    return new Promise(function (resolve) {
      if (
        typeof chrome !== "undefined" &&
        chrome.storage &&
        chrome.storage.local
      ) {
        chrome.storage.local.get(STORAGE_KEY, function (items) {
          void (chrome.runtime && chrome.runtime.lastError);
          resolve((items && items[STORAGE_KEY]) || null);
        });
      } else {
        try {
          var raw = window.localStorage.getItem(STORAGE_KEY);
          resolve(raw ? JSON.parse(raw) : null);
        } catch (e) {
          resolve(null);
        }
      }
    });
  }

  function saveState(date, index) {
    var state = { date: date, index: index };
    if (
      typeof chrome !== "undefined" &&
      chrome.storage &&
      chrome.storage.local
    ) {
      var payload = {};
      payload[STORAGE_KEY] = state;
      chrome.storage.local.set(payload);
    } else {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (e) {
        /* storage unavailable; the popup still works for this session */
      }
    }
  }

  // --- Audio ---

  function playCurrent(kind) {
    var verse = verses[currentIndex];
    if (!verse) return;

    var text = kind === "sanskrit" ? verse.sanskrit : verse.translation;
    if (!text) return;
    // Sanskrit has no dedicated TTS voice on most systems; Hindi (hi-IN)
    // reads Devanagari most closely. Prefer a Sanskrit voice if present.
    var preferredLangs =
      kind === "sanskrit" ? ["sa", "hi"] : ["en"];

    speak(text, preferredLangs, kind);
  }

  function speak(text, preferredLangs, kind) {
    if (!("speechSynthesis" in window)) {
      els.audioNote.textContent =
        "Audio is not supported in this browser.";
      return;
    }

    // Never let utterances queue up or overlap.
    window.speechSynthesis.cancel();

    pickVoice(preferredLangs).then(function (voice) {
      var utterance = new SpeechSynthesisUtterance(text);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
        els.audioNote.textContent = "";
      } else {
        utterance.lang = preferredLangs[0] === "sa" ? "hi-IN" : "en-US";
        els.audioNote.textContent =
          kind === "sanskrit"
            ? "No Hindi/Sanskrit voice found on this device; playback may be silent or use a default voice."
            : "No English voice found on this device; playback may be silent or use a default voice.";
      }
      utterance.rate = 0.9;

      utterance.onstart = function () {
        speaking = true;
        els.stopAudio.hidden = false;
      };
      utterance.onend = finishSpeaking;
      utterance.onerror = function (event) {
        finishSpeaking();
        if (event && event.error && event.error !== "interrupted" && event.error !== "canceled") {
          els.audioNote.textContent =
            "Audio playback ran into a problem (" + event.error + ").";
        }
      };

      window.speechSynthesis.speak(utterance);
    });
  }

  function finishSpeaking() {
    speaking = false;
    els.stopAudio.hidden = true;
  }

  function stopSpeaking() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    finishSpeaking();
  }

  // Resolve the best-matching voice, waiting for the async voice list
  // (voiceschanged) if it is not populated yet.
  function pickVoice(preferredLangs) {
    return new Promise(function (resolve) {
      function choose() {
        var voices = window.speechSynthesis.getVoices() || [];
        for (var i = 0; i < preferredLangs.length; i++) {
          var prefix = preferredLangs[i].toLowerCase();
          var match = voices.find(function (v) {
            return v.lang && v.lang.toLowerCase().indexOf(prefix) === 0;
          });
          if (match) return match;
        }
        return null;
      }

      var immediate = choose();
      if (immediate || window.speechSynthesis.getVoices().length > 0) {
        resolve(immediate);
        return;
      }

      var settled = false;
      function onVoicesChanged() {
        if (settled) return;
        settled = true;
        window.speechSynthesis.removeEventListener(
          "voiceschanged",
          onVoicesChanged
        );
        resolve(choose());
      }
      window.speechSynthesis.addEventListener(
        "voiceschanged",
        onVoicesChanged
      );
      // Don't wait forever if the event never fires.
      setTimeout(function () {
        if (!settled) {
          settled = true;
          window.speechSynthesis.removeEventListener(
            "voiceschanged",
            onVoicesChanged
          );
          resolve(choose());
        }
      }, 1000);
    });
  }
})();
