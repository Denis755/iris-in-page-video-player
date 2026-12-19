(() => {
  // src/lib/settings.js
  var STORAGE_KEY = "video2player";
  var SCHEMA_VERSION = 2;
  var DEFAULTS = Object.freeze({
    schemaVersion: SCHEMA_VERSION,
    warmth: 0,
    brightness: 1,
    contrast: 1,
    saturate: 1,
    doubleTapSeconds: 5,
    scrubRate: 10,
    isRemainingShown: false,
    holdSpeed: 2,
    areEffectsReduced: false,
    subtitleScale: 1,
    subtitleFont: "default",
    subtitleLift: 0,
    isRussianPreferred: true,
    subtitleLanguages: ["ru"],
    audioLanguages: [],
    areSubtitlesNative: false,
    isIntroSkipOn: true,
    disabledHosts: []
  });
  var KEYS = Object.keys(DEFAULTS);
  var RANGES = {
    warmth: { min: 0, max: 0.45 },
    brightness: { min: 0.4, max: 2 },
    contrast: { min: 0.5, max: 1.5 },
    saturate: { min: 0, max: 2 },
    subtitleScale: { min: 0.5, max: 4 },
    subtitleLift: { min: 0, max: 1 },
    doubleTapSeconds: { min: 1, max: 30 },
    scrubRate: { min: 2, max: 300 },
    holdSpeed: { min: 1.5, max: 4 }
  };
  var SUBTITLE_FONTS = Object.freeze([
    { id: "default", label: "Default", stack: "system-ui, sans-serif" },
    { id: "sans", label: "Sans", stack: "Roboto, 'Helvetica Neue', Arial, sans-serif" },
    { id: "serif", label: "Serif", stack: "Georgia, 'Noto Serif', 'Times New Roman', serif" },
    { id: "mono", label: "Mono", stack: "ui-monospace, 'Roboto Mono', 'Cascadia Mono', Consolas, 'Courier New', monospace" },
    { id: "casual", label: "Casual", stack: "'Comic Sans MS', 'Comic Neue', 'Coming Soon', cursive" }
  ]);
  var CUSTOM_FONT_ID = "file";
  var CUSTOM_FONT_FAMILY = "V2P Custom Font";
  var SAVED_FONT_PREFIX = "file:";
  var SAVED_FONT_ID = /^file:[a-z0-9_-]{1,40}$/i;
  var savedFontFamily = (fontId) => `V2P Font ${fontId}`;
  var fontStack = (id) => {
    if (typeof id === "string" && SAVED_FONT_ID.test(id)) return `'${savedFontFamily(id.slice(SAVED_FONT_PREFIX.length))}', system-ui, sans-serif`;
    if (id === CUSTOM_FONT_ID) return `'${CUSTOM_FONT_FAMILY}', system-ui, sans-serif`;
    return (SUBTITLE_FONTS.find((font) => font.id === id) ?? SUBTITLE_FONTS[0]).stack;
  };
  var inRange = (key, value) => {
    if (key === "subtitleLanguages" || key === "audioLanguages") {
      if (!Array.isArray(value)) return DEFAULTS[key].slice();
      return value.filter((code) => typeof code === "string" && /^[a-z]{2,3}$/.test(code)).filter((code, index, list) => list.indexOf(code) === index).slice(0, 12);
    }
    if (key === "subtitleFont") {
      const isSaved = typeof value === "string" && SAVED_FONT_ID.test(value);
      const isKnown = isSaved || value === CUSTOM_FONT_ID || SUBTITLE_FONTS.some((font) => font.id === value);
      return isKnown ? value : DEFAULTS[key];
    }
    const range = RANGES[key];
    if (range === void 0) return value;
    const isNumber = typeof value === "number" && Number.isFinite(value);
    if (!isNumber) return DEFAULTS[key];
    if (value < range.min || value > range.max) return DEFAULTS[key];
    return value;
  };
  var COLOUR_KEYS = ["warmth", "brightness", "contrast", "saturate"];
  var migrate = (stored) => {
    if (stored === null || typeof stored !== "object") return stored;
    if (stored.schemaVersion === SCHEMA_VERSION) return stored;
    const migrated = { ...stored };
    for (const key of COLOUR_KEYS) delete migrated[key];
    return migrated;
  };
  var normalize = (raw) => {
    const stored = migrate(raw);
    const settings = {};
    for (const key of KEYS) {
      const value = stored?.[key];
      settings[key] = value === void 0 ? DEFAULTS[key] : inRange(key, value);
    }
    settings.subtitleLanguages = settings.subtitleLanguages.slice();
    settings.audioLanguages = settings.audioLanguages.slice();
    if (stored && typeof stored === "object" && stored.subtitleLanguages === void 0 && stored.isRussianPreferred === false) {
      settings.subtitleLanguages = [];
    }
    settings.schemaVersion = SCHEMA_VERSION;
    settings.disabledHosts = Array.isArray(settings.disabledHosts) ? settings.disabledHosts.slice() : [];
    return settings;
  };
  var readSettings = async () => {
    try {
      const stored = await browser.storage.local.get(STORAGE_KEY);
      return normalize(stored[STORAGE_KEY]);
    } catch (error) {
      console.error("Video2Player: could not read settings", error);
      return normalize(null);
    }
  };
  var writeSettings = async (patch) => {
    const current = await readSettings();
    const next = normalize({ ...current, ...patch });
    try {
      await browser.storage.local.set({ [STORAGE_KEY]: next });
    } catch (error) {
      console.error("Video2Player: could not save settings", error);
    }
    return next;
  };
  var resetSettings = async () => {
    try {
      await browser.storage.local.remove(STORAGE_KEY);
    } catch (error) {
      console.error("Video2Player: could not reset settings", error);
    }
    return normalize(null);
  };
  var isHostEnabled = (settings, host) => !settings.disabledHosts.includes(host);
  var setHostEnabled = async (host, isEnabled) => {
    const settings = await readSettings();
    const others = settings.disabledHosts.filter((entry) => entry !== host);
    const disabledHosts = isEnabled ? others : others.concat(host);
    return writeSettings({ disabledHosts });
  };

  // src/lib/introprint.js
  var STEP_S = 0.2;
  var MIN_INTRO_CELLS = Math.round(30 / STEP_S);
  var MAX_INTRO_CELLS = Math.round(150 / STEP_S);
  var RECORD_CELLS = Math.round(600 / STEP_S);

  // src/lib/introstore.js
  var STORAGE_KEY2 = "video2playerIntros";
  var pending = Promise.resolve();
  var clearIntroStore = async () => {
    try {
      await browser.storage.local.remove(STORAGE_KEY2);
    } catch (error) {
      console.error("Video2Player: could not clear learned intros", error);
    }
  };

  // src/popup/popup.js
  var hostLabel = document.getElementById("site-host");
  var enabledToggle = document.getElementById("site-enabled");
  var statusLine = document.getElementById("status");
  var resetButton = document.getElementById("reset");
  var readActiveTab = async () => {
    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    return tabs.length > 0 ? tabs[0] : null;
  };
  var readHost = (tab) => {
    if (!tab?.url) return null;
    try {
      const url = new URL(tab.url);
      return url.protocol === "http:" || url.protocol === "https:" ? url.host : null;
    } catch (error) {
      console.error("Video2Player: unreadable tab url", error);
      return null;
    }
  };
  var describeVideo = async (tab) => {
    if (!tab) return "No page to inspect.";
    try {
      const state = await browser.tabs.sendMessage(tab.id, {
        type: "query-state"
      }, { frameId: 0 });
      if (state?.videoCount > 0) {
        const plural = state.videoCount === 1 ? "video" : "videos";
        return `${state.videoCount} ${plural} detected on this page.`;
      }
      return "No video detected on this page yet.";
    } catch {
      return "Not active on this page.";
    }
  };
  var render = async () => {
    const tab = await readActiveTab();
    const host = readHost(tab);
    const settings = await readSettings();
    if (host === null) {
      hostLabel.textContent = "unsupported page";
      enabledToggle.checked = false;
      enabledToggle.disabled = true;
    } else {
      hostLabel.textContent = host;
      enabledToggle.checked = isHostEnabled(settings, host);
      enabledToggle.disabled = false;
      enabledToggle.onchange = () => setHostEnabled(host, enabledToggle.checked);
    }
    statusLine.textContent = await describeVideo(tab);
  };
  resetButton.addEventListener("click", async () => {
    await resetSettings();
    await clearIntroStore();
    await render();
    statusLine.textContent = "Settings and learned intros reset.";
  });
  render();
})();
