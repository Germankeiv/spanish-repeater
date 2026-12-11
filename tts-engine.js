import { TTS, voices } from "loudness-tts";

let engine = null;
let selectedVoice = null;

export async function prepare({ language = "es-MX", gender = "female", onProgress } = {}) {
  // loudness-tts expects the full sex label ("male" or "female"), not M/F.
  // Never silently fall back to the opposite gender.
  const sex = gender === "male" ? "male" : "female";
  const languageChoices = [language, "es", language === "es-ES" ? "es-MX" : "es-ES"];
  selectedVoice = null;
  for (const locale of [...new Set(languageChoices)]) {
    const matches = voices({ language: locale, sex, browser: true });
    if (matches.length) { selectedVoice = matches[0]; break; }
  }
  if (!selectedVoice) throw new Error("No " + sex + " Spanish voice is available in the voice catalogue. Try the other Spanish region or voice.");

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
