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
  // Generation token guarding async speech starts: Play captures a
  // token, and playback only begins if it is still current when the
  // voice lookup resolves. Stop and New Verse invalidate it, so they
  // cancel a pending start as well as speech already in progress.
  var speechToken = Logic.createGenerationToken();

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
    // Closing the popup ends playback; cancel explicitly so no
    // utterance can outlive the popup on any browser.
    window.addEventListener("pagehide", stopSpeaking);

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
    // Neutral label until a verse has loaded: "Verse of the day"
    // would be wrong above the loading text or an error message.
    els.kind.textContent = "Daily verse";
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
          currentIndex = Logic.initialIndex(state, today, verses);
          // Label by whether the resolved verse IS today's daily
          // verse, not by whether saved state existed. On a same-day
          // reopen the saved verse is shown; when it is the daily
          // verse the label must stay "Verse of the day".
          renderVerse(
            Logic.isDailyIndex(currentIndex, today, verses.length)
          );
          // Always re-save: this also migrates legacy {date, index}
          // state to the current {date, source} format.
          saveState(today, verses[currentIndex]);
          setControlsEnabled(true);
          noteVoiceAvailability();
        });
      })
      .catch(function (error) {
        console.error("Error loading verses:", error);
        // Show an inline error with Retry; keep the verse elements intact.
        // Keep the neutral label: no verse is shown, so claiming
        // "Verse of the day" above the error would be misleading.
        els.kind.textContent = "Daily verse";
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
    // Invalidate any pending speech start before changing the verse,
    // so audio for the previous verse can never begin afterwards.
    stopSpeaking();
    currentIndex = Logic.pickNextIndex(currentIndex, verses.length);
    // pickNextIndex never repeats the current verse, so this is
    // "Another verse" in practice; deriving it from isDailyIndex
    // keeps the label correct even for a single-verse list.
    renderVerse(
      Logic.isDailyIndex(
        currentIndex,
        Logic.dayKey(new Date()),
        verses.length
      )
    );
    saveState(Logic.dayKey(new Date()), verses[currentIndex]);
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

  function saveState(date, verse) {
    var state = Logic.stateForVerse(date, verse);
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
    if (
      !("speechSynthesis" in window) ||
      typeof SpeechSynthesisUtterance !== "function"
    ) {
      els.audioNote.textContent =
        "Audio is not supported in this browser.";
      return;
    }

    // Never let utterances queue up or overlap.
    window.speechSynthesis.cancel();

    // Capture a generation token for this start. If Stop or New Verse
    // is pressed while the voice lookup is still pending, the token
    // goes stale and this start is abandoned below.
    var token = speechToken.begin();
    speaking = true;
    els.stopAudio.hidden = false;
    // Clear any note left over from a previous playback while the
    // voice lookup is pending; the lookup sets a fresh note (or
    // leaves it clear) when it resolves.
    els.audioNote.textContent = "";

    pickVoice(preferredLangs).then(function (voice) {
      if (!speechToken.isCurrent(token)) return;
      var lang;
      if (voice) {
        lang = voice.lang;
        els.audioNote.textContent = "";
      } else {
        lang = preferredLangs[0] === "sa" ? "hi-IN" : "en-US";
        els.audioNote.textContent =
          kind === "sanskrit"
            ? "No Hindi/Sanskrit voice found on this device; playback may be silent or use a default voice."
            : "No English voice found on this device; playback may be silent or use a default voice.";
      }

      // Some browsers (notably desktop Chrome) cut off long utterances
      // after roughly 15 seconds, so speak the text in short chunks.
      var chunks = chunkText(text, 180);
      speakChunk(chunks, 0, voice, lang, token);
    });
  }

  function speakChunk(chunks, index, voice, lang, token) {
    if (!speechToken.isCurrent(token)) return;
    if (!speaking || index >= chunks.length) {
      finishSpeaking();
      return;
    }
    var utterance = new SpeechSynthesisUtterance(chunks[index]);
    if (voice) utterance.voice = voice;
    utterance.lang = lang;
    utterance.rate = 0.9;
    utterance.onend = function () {
      speakChunk(chunks, index + 1, voice, lang, token);
    };
    utterance.onerror = function (event) {
      if (!speechToken.isCurrent(token)) return;
      finishSpeaking();
      if (event && event.error && event.error !== "interrupted" && event.error !== "canceled") {
        els.audioNote.textContent =
          "Audio playback ran into a problem (" + event.error + ").";
      }
    };
    window.speechSynthesis.speak(utterance);
  }

  // Split text into chunks of at most maxLen characters, preferring
  // sentence boundaries, then spaces, so chunks never split a word
  // unless a single word is longer than maxLen.
  function chunkText(text, maxLen) {
    var clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return [];
    var chunks = [];
    var rest = clean;
    while (rest.length > maxLen) {
      var windowText = rest.slice(0, maxLen);
      var cut = Math.max(
        windowText.lastIndexOf("।"),
        windowText.lastIndexOf("."),
        windowText.lastIndexOf("!"),
        windowText.lastIndexOf("?"),
        windowText.lastIndexOf(";")
      );
      if (cut < maxLen * 0.4) cut = windowText.lastIndexOf(" ");
      if (cut <= 0) cut = maxLen;
      chunks.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) chunks.push(rest);
    return chunks.filter(Boolean);
  }

  // Tell the user up front (not only after pressing Play) when this
  // device has no Hindi/Sanskrit voice for the Sanskrit audio.
  function noteVoiceAvailability() {
    if (
      !("speechSynthesis" in window) ||
      typeof SpeechSynthesisUtterance !== "function"
    ) {
      els.audioNote.textContent =
        "Audio is not supported in this browser.";
      return;
    }
    pickVoice(["sa", "hi"]).then(function (voice) {
      if (!voice && !speaking) {
        els.audioNote.textContent =
          "No Hindi/Sanskrit voice found on this device; Sanskrit audio may be silent or use a default voice.";
      }
    });
  }

  function finishSpeaking() {
    speaking = false;
    els.stopAudio.hidden = true;
  }

  function stopSpeaking() {
    // Invalidate first: a voice lookup still in flight must not start
    // speaking after the user pressed Stop or New Verse.
    speechToken.invalidate();
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    // Clear the audio note: when Stop lands during the pending
    // voice-lookup window, the abandoned start never updates the
    // note, so without this a stale message from an earlier
    // playback would stay on screen.
    els.audioNote.textContent = "";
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
