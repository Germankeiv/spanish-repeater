# Spanish Repeater — GermanKeiv Language Studio

A standalone, GitHub Pages-friendly Spanish listening and speaking practice site. The interface uses an original ivory, cream, and gold design.

## What it does

- **Echo mode:** listens for a Spanish phrase from nearby audio or your voice, speaks that phrase back, then listens for you to repeat it. On a successful match it plays the three-tone success signal and waits for a new phrase.
- **Guided mode:** speaks one of 12 built-in Spanish practice phrases and advances automatically after a successful repetition.
- **Automatic retry:** an incorrect attempt plays the two-tone retry signal and repeats the target phrase (unless automatic repetition is turned off).
- **Voice controls:** choose a male/female preference, recognition locale, speech rate, and volume; preview the selected voice.
- **Progress:** saves phrase totals and session preferences in local browser storage.
- **Fallback:** offers typed phrase practice if the browser does not provide speech recognition.

## Publish with GitHub Pages

1. Open the repository **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select branch **main** and folder **/(root)**, then save.
4. Wait for GitHub Pages to publish. The site will be available at:
   https://germankeiv.github.io/spanish-repeater/

The repository root contains index.html, styles.css, and app.js; no build step or paid hosting is required.

## Microphone permissions

- Open the published site over HTTPS (the GitHub Pages URL above is HTTPS).
- Use a current desktop Chrome or Microsoft Edge for the most reliable Web Speech API support.
- Press **Start Practice** and allow microphone access when the browser asks.
- If permission was denied, use the browser's site-permission controls to allow the microphone, reload, and try again.
- On iPhone/iPad and some other browsers, speech recognition may be missing or limited. The site detects that case and shows a typed fallback. A browser update may change support.

## Important browser/API limitations

This project uses the browser's built-in Web Speech API (SpeechRecognition / webkitSpeechRecognition) and SpeechSynthesis. These APIs are not implemented consistently across browsers and operating systems. Speech recognition can require an internet connection and its transcript can be inaccurate; it is not a fully offline or 100%-accurate AI model.

The browser does not expose a reliable gender field for installed voices. The male/female selector therefore searches available Spanish voice names for common voice-name hints and falls back to the best available Spanish voice. Your device may not have both types, and the actual sound depends on its installed voices.

The app pauses recognition while its coach voice is speaking to reduce feedback loops. Recognition restarts automatically afterward. The phrase comparison ignores case, accents, punctuation, and allows a modest amount of transcript variation. It cannot objectively grade a learner's accent or pronunciation; it checks the speech-recognition transcript.

No private API keys, paid APIs, or server-side services are used. Progress stays in local storage on the device and browser where it was created.
