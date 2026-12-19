# 📜 Daily Gita & Mahabharata Verses

> One verse a day, in Sanskrit and English — with audio.

A Chrome extension that brings you a daily verse from the **Bhagavad Gita** and the **Mahabharata**, in the original Sanskrit with an English translation and audio playback.

## ✨ Features

- 📜 **Verse of the day** — the same verse all day, changing at your local midnight
- 🕉️ Original Sanskrit text with English translation and source (e.g. *Bhagavad Gita 2.47*)
- 🔄 **New Verse** button for another verse anytime (never repeats the one on screen)
- 🎵 Listen in Sanskrit (read with a Hindi/Sanskrit voice, the closest match for Devanagari)
- 🔊 Listen in English, with a **Stop** button while audio plays
- 💾 Remembers today's verse between popup opens (stored locally, nothing leaves your browser)

## 🚀 Install locally

1. Clone or download this repository
2. Open `chrome://extensions` in Chrome
3. Turn on **Developer mode**
4. Click **Load unpacked** and select this folder
5. Pin the extension and click it for your daily verse

## 🔊 A note on audio

Audio uses your device's built-in text-to-speech voices, so availability varies:

- If no Hindi/Sanskrit or English voice is installed, the popup says so and playback may be silent or use a default voice.
- Speech stops when the popup closes — this is standard Chrome behavior for extension popups.

## 📖 About the verses & translations

The Sanskrit verses are ancient, public-domain texts. The English translations in `verses.json` are **original renderings written for this extension**, not copied from any published translation. Each verse carries its source (for example, *Bhagavad Gita 2.47* or *Mahabharata, Udyoga Parva*).

## 🧪 Tests

The verse-selection logic lives in `verse-logic.js` and is covered by tests:

```bash
node --test
```

## 🛠️ Built with

Manifest V3 · JavaScript · HTML/CSS · Chrome Storage API · Web Speech API

## 💡 Why?

A small, quiet ritual in a noisy browser — timeless wisdom in the place you already spend your day.

Built by [Praneeth Gandi](https://github.com/gandipraneeth).
