import { TTS, voices } from "loudness-tts";

let engine = null;
let selectedVoice = null;

export async function prepare({ language = "es-MX", gender = "female", onProgress } = {}) {
  const sex = gender === "female" ? "F" : "M";
  const matches = voices({ language, sex, browser: true });
  const fallback = voices({ language, browser: true });
  selectedVoice = matches[0] || fallback[0] || voices({ language: "es-ES", browser: true })[0];
  if (!selectedVoice) throw new Error("No downloadable Spanish voice is available right now.");

  engine = new TTS({
    language: selectedVoice.locale,
    voice: selectedVoice.id,
    threads: 2,
    cacheSize: 1,
    progress: onProgress
  });
  await engine.preload(selectedVoice.id, selectedVoice.locale);
  return { name: selectedVoice.name, locale: selectedVoice.locale, size: "Spanish voice" };
}

export async function synthesize(text, { speed = 1 } = {}) {
  if (!engine || !selectedVoice) throw new Error("The Spanish voice has not been downloaded yet.");
  return engine.synthesize(String(text), {
    voice: selectedVoice.id,
    language: selectedVoice.locale,
    speed: Math.max(0.5, Math.min(2, Number(speed) || 1))
  });
}

window.SpanishTTS = { prepare, synthesize, get voice() { return selectedVoice; } };
