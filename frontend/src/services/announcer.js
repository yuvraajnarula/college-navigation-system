/**
 * Audio & Haptic Announcer for Accessibility Awareness
 *
 * Provides spoken and haptic cues for detected beacons, sensor availability,
 * and uncertainty states. Uses pre-cached concise TTS clips / earcons where
 * possible, with graceful degradation when speech synthesis is unavailable.
 */

const EARCON_URLS = {
  beacon: "/sounds/earcon-beacon.mp3",
  uncertainty: "/sounds/earcon-uncertainty.mp3",
  lowBattery: "/sounds/earcon-low-battery.mp3",
  pause: "/sounds/earcon-pause.mp3",
  resume: "/sounds/earcon-resume.mp3",
};

const HAPTIC_PATTERNS = {
  beacon: [100, 50, 100],
  uncertainty: [200, 100, 200],
  lowBattery: [300, 100, 300, 100, 300],
  pause: [150],
  resume: [100, 50, 100, 50, 100],
};

class Announcer {
  constructor(options = {}) {
    this.enabled = options.enabled !== false;
    this.speechSupported =
      typeof window !== "undefined" && "speechSynthesis" in window;
    this.audioContext = null;
    this.volume = options.volume ?? 1.0;
    this.rate = options.rate ?? 1.0;
    this.pitch = options.pitch ?? 1.0;
    this._audioCache = new Map();
    this._speaking = false;
    this._lastSpokenTs = 0;
    this._minSpeechGapMs = 800;
  }

  // ---------- Public ----------
  announce(text, options = {}) {
    if (!this.enabled || !text) return;
    const { beacon, rssi, priority = "normal" } = options;

    // Earcon first (spatial/chime before speech to reduce cognitive load)
    this._playEarcon(options.earcon || "beacon");

    // Haptic feedback
    this._vibrate(options.haptic || "beacon");

    // Spoken TTS with cooldown to avoid announcement loops
    const now = Date.now();
    if (
      this.speechSupported &&
      now - this._lastSpokenTs > this._minSpeechGapMs
    ) {
      this._speak(text);
      this._lastSpokenTs = now;
    }
  }

  announceUncertainty(message) {
    if (!this.enabled) return;
    this._playEarcon("uncertainty");
    this._vibrate("uncertainty");
    if (this.speechSupported) {
      const now = Date.now();
      if (now - this._lastSpokenTs > this._minSpeechGapMs) {
        this._speak(message);
        this._lastSpokenTs = now;
      }
    }
  }

  announceLowBattery() {
    if (!this.enabled) return;
    this._playEarcon("lowBattery");
    this._vibrate("lowBattery");
    if (this.speechSupported) {
      this._speak("Low battery mode active; location updates reduced.");
    }
  }

  announcePaused() {
    if (!this.enabled) return;
    this._playEarcon("pause");
    this._vibrate("pause");
    if (this.speechSupported) this._speak("Awareness paused.");
  }

  announceResumed() {
    if (!this.enabled) return;
    this._playEarcon("resume");
    this._vibrate("resume");
    if (this.speechSupported) this._speak("Awareness resumed.");
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
  }

  setRate(r) {
    this.rate = Math.max(0.1, Math.min(10, r));
  }

  // ---------- Private ----------
  async _getAudioContext() {
    if (this.audioContext) return this.audioContext;
    const Ctx =
      typeof window !== "undefined"
        ? window.AudioContext || window.webkitAudioContext
        : null;
    if (!Ctx) return null;
    this.audioContext = new Ctx();
    return this.audioContext;
  }

  async _playEarcon(type) {
    if (!this.enabled) return;
    const ctx = await this._getAudioContext();
    if (!ctx) return;
    // Generate a short synthetic earcon instead of requiring audio files,
    // keeping the feature fully offline and dependency-free.
    const duration = 0.25;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type === "uncertainty" ? "sawtooth" : "sine";
    osc.frequency.setValueAtTime(
      type === "lowBattery" ? 220 : type === "pause" ? 400 : 600,
      ctx.currentTime
    );
    gain.gain.setValueAtTime(this.volume * 0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  _vibrate(patternName) {
    if (!this.enabled) return;
    const vibrateFn =
      typeof navigator !== "undefined" &&
      (navigator.vibrate ||
        navigator.webkitVibrate ||
        navigator.mozVibrate ||
        navigator.msVibrate);
    if (typeof vibrateFn === "function") {
      try {
        vibrateFn.call(navigator, HAPTIC_PATTERNS[patternName] || [100]);
      } catch (e) {
        // Vibration API unavailable; silently degrade.
      }
    }
  }

  _speak(text) {
    if (!this.speechSupported || !text) return;
    // Cancel ongoing speech so new cue is heard immediately.
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.volume = this.volume;
    u.rate = this.rate;
    u.pitch = this.pitch;
    window.speechSynthesis.speak(u);
  }

  cancel() {
    if (this.speechSupported) window.speechSynthesis.cancel();
  }
}

export { EARCON_URLS, HAPTIC_PATTERNS };
export default Announcer;
