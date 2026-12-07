/**
 * Accessibility Awareness Service
 *
 * Implements the Adaptive Tiered Sensing & Edge-First Architecture from
 * Issue #29. Separates POI/Landmark Awareness (BLE beacons) from Obstacle
 * Awareness (opt-in ultrasonic/LiDAR/Depth). Runs almost entirely on-device
 * and never claims obstacle clearance from Bluetooth alone.
 */

const CAMPUS_SERVICE_UUID = "0000feca-0000-1000-8000-00805f9b34fb"; // Eddystone UUID placeholder

// ---------- Tier profiles ----------
const TIER_PROFILES = {
  tier1: {
    name: "Low-End (BLE 4.2)",
    scanWindowMs: 1500,
    scanIntervalMs: 5000,
    scanMode: "low_power",
    rssiSmoothing: "sma",
    obstacleAwareness: "none",
    audio: "cached_earcons",
  },
  tier2: {
    name: "Mid-Range (BLE 5.0)",
    scanWindowMs: 2000,
    scanIntervalMs: 3000,
    scanMode: "balanced",
    rssiSmoothing: "kalman",
    obstacleAwareness: "external_ble",
    audio: "native_tts",
  },
  tier3: {
    name: "High-End (UWB / LiDAR / ToF)",
    scanWindowMs: 2000,
    scanIntervalMs: 3000,
    scanMode: "hardware_filter",
    rssiSmoothing: "sensor_fusion",
    obstacleAwareness: "external_or_native_depth",
    audio: "spatial_audio",
  },
};

// ---------- Sensor health states ----------
const HEALTH_STATES = {
  ACTIVE: "ACTIVE",
  DEGRADED_WEAK_SIGNAL: "DEGRADED_WEAK_SIGNAL",
  SENSOR_OFFLINE: "SENSOR_OFFLINE",
  PAUSED: "PAUSED",
};

const DEFAULT_RSSI_THRESHOLD = -72;
const DEFAULT_COOLDOWN_MS = 45 * 1000;
const NO_BEACON_GAP_MS = 30 * 1000;
const LOW_BATTERY_THRESHOLD = 0.2;

// Simple moving average for RSSI smoothing (Tier 1)
function sma(values) {
  if (!values.length) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

// Haversine distance in meters between two lat/lon points.
function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

class AwarenessService {
  constructor(options = {}) {
    this.tier = options.tier || "tier2";
    this.profile = TIER_PROFILES[this.tier];
    this.beaconRegistry = []; // { nodeId, uuid, major, minor, rssiThreshold, cooldownMs, description }
    this.beaconMapByUuid = new Map(); // uuid -> entry
    this.lastSeenByBeacon = new Map(); // uuid -> { rssi, ts, smoothedRssi, history }
    this.announcedAtByBeacon = new Map(); // uuid -> ts
    this.state = HEALTH_STATES.ACTIVE;
    this.paused = false;
    this.muted = false;
    this.moving = false;
    this.batteryLevel = null;
    this.isLowBatteryMode = false;
    this.obstacleOptIn = false;
    this.scanTimer = null;
    this.motionWatchId = null;
    this.noBeaconTimer = null;
    this.onBeaconDetected = options.onBeaconDetected || (() => {});
    this.onStateChange = options.onStateChange || (() => {});
    this.onUncertainty = options.onUncertainty || (() => {});
    this.announcer = options.announcer;
    this.webBluetoothAvailable =
      typeof navigator !== "undefined" &&
      !!navigator.bluetooth &&
      typeof navigator.bluetooth.requestDevice === "function";
  }

  // ---------- Lifecycle ----------
  async start() {
    if (this.paused) {
      this.state = HEALTH_STATES.PAUSED;
      this.onStateChange(this.state);
      return;
    }
    this._startMotionGate();
    this._scheduleScan();
    this._startNoBeaconWatchdog();
    this._updateBatteryAwareness();
    this.state = HEALTH_STATES.ACTIVE;
    this.onStateChange(this.state);
  }

  stop() {
    this._stopMotionGate();
    if (this.scanTimer) {
      clearTimeout(this.scanTimer);
      this.scanTimer = null;
    }
    if (this.noBeaconTimer) {
      clearTimeout(this.noBeaconTimer);
      this.noBeaconTimer = null;
    }
    this.state = HEALTH_STATES.SENSOR_OFFLINE;
    this.onStateChange(this.state);
  }

  pause() {
    this.paused = true;
    this.stop();
    this.state = HEALTH_STATES.PAUSED;
    this.onStateChange(this.state);
    if (this.announcer) this.announcer.announce("Awareness paused.");
  }

  resume() {
    this.paused = false;
    this.start();
  }

  mute() {
    this.muted = true;
    if (this.announcer) this.announcer.announce("Awareness muted.");
  }

  unmute() {
    this.muted = false;
    if (this.announcer) this.announcer.announce("Awareness unmuted.");
  }

  // ---------- Configuration ----------
  setBeaconRegistry(registry) {
    this.beaconRegistry = registry || [];
    this.beaconMapByUuid.clear();
    for (const entry of this.beaconRegistry) {
      const key = `${entry.beacon_uuid}:${entry.beacon_major ?? ""}:${entry.beacon_minor ?? ""}`;
      this.beaconMapByUuid.set(key, entry);
    }
  }

  setObstacleOptIn(enabled) {
    this.obstacleOptIn = enabled;
  }

  setBatteryLevel(level) {
    this.batteryLevel = level;
    this._updateBatteryAwareness();
  }

  // ---------- Motion gating (accelerometer step detector) ----------
  _startMotionGate() {
    this._stopMotionGate();
    // Use DeviceMotionEvent / Accelerometer as a motion gatekeeper.
    // Stationary -> opportunistic (near-zero) scanning; Walking -> balanced.
    const handleMotion = (event) => {
      if (!event.acceleration) return;
      const { x = 0, y = 0, z = 0 } = event.acceleration || {};
      const moving = Math.abs(x) > 0.5 || Math.abs(y) > 0.5 || Math.abs(z - 9.81) > 1.5;
      if (moving !== this.moving) {
        this.moving = moving;
        this._rescheduleScan();
      }
    };
    try {
      if (typeof window !== "undefined" && typeof window.DeviceMotionEvent !== "undefined") {
        this.motionWatchId = window.addEventListener("devicemotion", handleMotion);
      }
    } catch (e) {
      // Motion API unavailable; default to walking scanning.
      this.moving = true;
    }
  }

  _stopMotionGate() {
    if (this.motionWatchId !== null) {
      try {
        window.removeEventListener("devicemotion", this.motionWatchId);
      } catch (e) {
        // ignore
      }
      this.motionWatchId = null;
    }
  }

  _rescheduleScan() {
    if (this.scanTimer) {
      clearTimeout(this.scanTimer);
      this.scanTimer = null;
    }
    this._scheduleScan();
  }

  // ---------- Duty-cycled BLE scan ----------
  _scheduleScan() {
    if (this.paused || this.muted) {
      this.scanTimer = setTimeout(() => this._scheduleScan(), 5000);
      return;
    }
    const profile = this.isLowBatteryMode ? TIER_PROFILES.tier1 : this.profile;
    const interval = this.moving ? profile.scanIntervalMs : profile.scanIntervalMs * 3;
    this.scanTimer = setTimeout(() => this._runScan(), interval);
  }

  async _runScan() {
    try {
      let detections = [];
      if (this.webBluetoothAvailable && !this.isLowBatteryMode) {
        detections = await this._webBluetoothScan();
      } else {
        // Fallback: simulate/no-op scan; in production this drives a native
        // module or Web Bluetooth shim. Keeps the service runnable on-device.
        detections = [];
      }
      this._processDetections(detections);
    } catch (err) {
      this.state = HEALTH_STATES.SENSOR_OFFLINE;
      this.onStateChange(this.state);
      this.onUncertainty({ type: "scan_error", message: String(err.message || err) });
    } finally {
      this._scheduleScan();
    }
  }

  async _webBluetoothScan() {
    if (!this.webBluetoothAvailable) return [];
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [CAMPUS_SERVICE_UUID] }],
      acceptAllDevices: false,
    });
    if (!device) return [];
    const server = await device.gatt.connect();
    // Eddystone/URL or iBeacon data read is service-specific; here we only
    // keep the discovered device identity for POI matching.
    return [{ uuid: device.id || CAMPUS_SERVICE_UUID, rssi: device.rssi ?? -70, name: device.name }];
  }

  // ---------- Detection processing ----------
  _processDetections(detections) {
    const now = Date.now();
    let anyStrong = false;

    for (const det of detections) {
      const entry = this._matchBeacon(det.uuid, det.major, det.minor);
      if (!entry) continue;

      const key = `${entry.beacon_uuid}:${entry.beacon_major ?? ""}:${entry.beacon_minor ?? ""}`;
      const hist = this.lastSeenByBeacon.get(key) || { history: [] };
      hist.history.push(det.rssi);
      if (hist.history.length > 3) hist.history.shift();
      const smoothed = this.isLowBatteryMode ? sma(hist.history) : det.rssi;
      hist.smoothedRssi = smoothed;
      hist.lastRssi = det.rssi;
      hist.ts = now;
      this.lastSeenByBeacon.set(key, hist);

      // Entry threshold hysteresis + cooldown
      const threshold = entry.rssi_threshold_dbm ?? DEFAULT_RSSI_THRESHOLD;
      const cooldown = entry.announced_cooldown_seconds ?? DEFAULT_COOLDOWN_MS;
      const lastAnnounced = this.announcedAtByBeacon.get(key) || 0;
      const eligible = smoothed <= threshold && now - lastAnnounced >= cooldown;

      if (eligible) {
        anyStrong = true;
        this.announcedAtByBeacon.set(key, now);
        this._announceBeacon(entry, smoothed);
      }
    }

    // State machine: weak/no signal
    if (detections.length === 0) {
      if (this.state === HEALTH_STATES.ACTIVE) {
        this.state = HEALTH_STATES.DEGRADED_WEAK_SIGNAL;
        this.onStateChange(this.state);
        this.onUncertainty({ type: "no_beacons", message: "No beacon coverage nearby." });
      }
    } else if (this.state === HEALTH_STATES.DEGRADED_WEAK_SIGNAL) {
      this.state = HEALTH_STATES.ACTIVE;
      this.onStateChange(this.state);
    }
  }

  _matchBeacon(uuid, major, minor) {
    for (const entry of this.beaconRegistry) {
      const uMatch = entry.beacon_uuid === uuid;
      const majorMatch = entry.beacon_major == null || entry.beacon_major === major;
      const minorMatch = entry.beacon_minor == null || entry.beacon_minor === minor;
      if (uMatch && majorMatch && minorMatch) return entry;
    }
    return null;
  }

  // ---------- Public detection feed (used by Navigation watch loop) ----------
  feedDetections(detections) {
    this._processDetections(detections);
  }

  // ---------- Announcements ----------
  _announceBeacon(entry, rssi) {
    if (this.muted) return;
    const msg = entry.description
      ? `Approaching ${entry.description}.`
      : `Approaching ${entry.node_id}.`;
    if (this.announcer) this.announcer.announce(msg, { beacon: entry, rssi });
    else if (typeof window !== "undefined" && window.speechSynthesis) {
      const u = new SpeechSynthesisUtterance(msg);
      window.speechSynthesis.speak(u);
    }
    this.onBeaconDetected({ beacon: entry, rssi });
  }

  // ---------- Obstacle awareness (Pipeline B) ----------
  async checkObstacleDistance() {
    // Bluetooth alone cannot measure distance; obstacle sensing requires
    // an external accessory or native depth sensor. Strictly opt-in.
    if (!this.obstacleOptIn) {
      return { available: false, reason: "obstacle_awareness_opted_out" };
    }
    if (this.isLowBatteryMode) {
      return { available: false, reason: "low_battery_mode" };
    }
    // Placeholder: in production, read from BLE GATT ultrasonic accessory or
    // native ToF/LiDAR API throttled to 5Hz.
    return { available: false, reason: "no_hardware_detected" };
  }

  // ---------- Battery-aware degradation ----------
  _updateBatteryAwareness() {
    const low = this.batteryLevel != null && this.batteryLevel <= LOW_BATTERY_THRESHOLD;
    if (low && !this.isLowBatteryMode) {
      this.isLowBatteryMode = true;
      this.state = HEALTH_STATES.DEGRADED_WEAK_SIGNAL;
      this.onStateChange(this.state);
      if (this.announcer)
        this.announcer.announce("Low battery mode active; location updates reduced.");
    } else if (!low && this.isLowBatteryMode) {
      this.isLowBatteryMode = false;
    }
  }

  // ---------- No-beacon watchdog ----------
  _startNoBeaconWatchdog() {
    if (this.noBeaconTimer) clearTimeout(this.noBeaconTimer);
    this.noBeaconTimer = setTimeout(() => {
      const now = Date.now();
      const recent = Array.from(this.lastSeenByBeacon.values()).some(
        (h) => now - h.ts < NO_BEACON_GAP_MS
      );
      if (!recent && this.state === HEALTH_STATES.ACTIVE && this.moving) {
        this.onUncertainty({ type: "no_beacon_coverage", message: "No beacon coverage detected while moving." });
      }
      this._startNoBeaconWatchdog();
    }, NO_BEACON_GAP_MS);
  }

  // ---------- Utilities ----------
  getState() {
    return {
      state: this.state,
      tier: this.tier,
      paused: this.paused,
      muted: this.muted,
      moving: this.moving,
      lowBattery: this.isLowBatteryMode,
      obstacleOptIn: this.obstacleOptIn,
      beaconCount: this.beaconRegistry.length,
    };
  }
}

export { AwarenessService, HEALTH_STATES, TIER_PROFILES, DEFAULT_RSSI_THRESHOLD, DEFAULT_COOLDOWN_MS };
export default AwarenessService;
