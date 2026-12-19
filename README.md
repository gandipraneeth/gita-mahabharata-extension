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

## 🌐 Browser support

This is a Manifest V3 extension and runs in:

- **Chromium family** — Chrome, Edge, Brave, Opera (and other Chromium browsers): load unpacked as above.
- **Firefox 140+** on desktop and **Firefox for Android 142+**: the manifest declares a Firefox add-on ID with those minimum versions, so the same folder loads in Firefox. For a quick try, open `about:debugging` → *This Firefox* → *Load Temporary Add-on* and pick `manifest.json` (temporary installs are removed when Firefox closes). For a permanent install, the add-on must be signed through Mozilla's add-on distribution (AMO).
- **Safari** is not supported directly: Safari extensions must be converted and packaged with Xcode (Apple's `safari-web-extension-converter`), which is a separate build step this project does not ship.

The popup adapts to narrow windows, phone screens, and high browser zoom: long Sanskrit lines wrap and scroll inside the verse card, and buttons stay comfortable touch targets.

## 🔊 A note on audio

Audio uses your device's built-in text-to-speech voices, so availability varies:

- If no Hindi/Sanskrit or English voice is installed, the popup says so and playback may be silent or use a default voice. Available voices differ by browser and operating system.
- Long verses are spoken in short chunks, so browsers that cut off long text-to-speech utterances still read the whole verse.
- Speech stops when the popup closes — this is standard behavior for extension popups.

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
