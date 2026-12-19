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
  var SUBTITLE_SIZES = [0.75, 1, 1.25, 1.5, 2];
  var SUBTITLE_POSITIONS = [
    { id: 0, label: "Bottom" },
    { id: 0.2, label: "Raised" },
    { id: 0.5, label: "Middle" },
    { id: 1, label: "Top" }
  ];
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
  var onSettingsChanged = (handler) => {
    const listener = (changes, area) => {
      if (area !== "local" || !changes[STORAGE_KEY]) return;
      handler(normalize(changes[STORAGE_KEY].newValue));
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
  };
  var isHostEnabled = (settings, host) => !settings.disabledHosts.includes(host);

  // src/content/shell.js
  var MAX_Z_INDEX = "2147483647";
  var PINNED_HOST_STYLE = {
    position: "fixed",
    margin: "0",
    padding: "0",
    border: "0",
    display: "block",
    visibility: "visible",
    opacity: "1",
    transform: "none",
    filter: "none",
    "z-index": MAX_Z_INDEX,
    "color-scheme": "dark"
  };
  var pinStyle = (element, styles) => {
    for (const name of Object.keys(styles)) {
      element.style.setProperty(name, styles[name], "important");
    }
  };
  var createShadowHost = (css, extraHostStyle) => {
    const host = document.createElement("div");
    host.dataset.video2player = "";
    pinStyle(host, PINNED_HOST_STYLE);
    if (extraHostStyle) pinStyle(host, extraHostStyle);
    const shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = css;
    shadow.append(style);
    return { host, shadow };
  };
  var SVG_NAMESPACE = "http://www.w3.org/2000/svg";
  var SVG_TAGS = /* @__PURE__ */ new Set([
    "svg",
    "path",
    "circle",
    "rect",
    "g",
    "line",
    "text"
  ]);
  var el = (tag, attributes, children) => {
    const node = SVG_TAGS.has(tag) ? document.createElementNS(SVG_NAMESPACE, tag) : document.createElement(tag);
    if (attributes) {
      for (const name of Object.keys(attributes)) {
        if (name === "text") node.textContent = attributes[name];
        else node.setAttribute(name, attributes[name]);
      }
    }
    if (children) node.append(...children);
    return node;
  };

  // src/content/controls/badge.css
  var badge_default = "/* Video2Player pill: gradient capsule with the play-and-arrow mark.\n   It slides in once and then stays put for as long as the video is in view. */\n\n.badge {\n  position: relative;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  gap: 6px;\n  height: 40px;\n  min-width: 52px;\n  margin: 0;\n  padding: 0 14px;\n  overflow: hidden;\n  border: 1.5px solid rgba(255, 255, 255, 0.18);\n  border-radius: 20px;\n  background: linear-gradient(225deg, #a437c4 0%, #7f2edc 50%, #6930ea 100%);\n  box-shadow:\n    0 2px 10px rgba(127, 46, 220, 0.5),\n    0 1px 3px rgba(0, 0, 0, 0.3);\n  color: #fff;\n  font:\n    600 13px/1 -apple-system,\n    'Segoe UI',\n    Roboto,\n    sans-serif;\n  letter-spacing: 0.01em;\n  white-space: nowrap;\n  cursor: pointer;\n  user-select: none;\n  -webkit-user-select: none;\n  touch-action: manipulation;\n  -webkit-tap-highlight-color: transparent;\n  transition:\n    transform 120ms ease,\n    box-shadow 120ms ease;\n}\n\n/* `backwards`, not `both`: a forwards fill would pin the end state and stop\n   the pressed (:active) scale from ever applying. */\n.badge.is-entering {\n  animation: slide-in 280ms cubic-bezier(0.22, 1, 0.36, 1) backwards;\n}\n\n.badge:active {\n  transform: scale(0.94);\n  box-shadow: 0 1px 5px rgba(127, 46, 220, 0.6);\n}\n\n.badge:focus {\n  outline: none;\n}\n\n.badge:focus-visible {\n  outline: 2px solid #fff;\n  outline-offset: 2px;\n}\n\n@media (prefers-color-scheme: dark) {\n  .badge {\n    background: linear-gradient(225deg, #a437c4 0%, #7f2edc 50%, #6930ea 100%);\n    box-shadow:\n      0 2px 14px rgba(127, 46, 220, 0.55),\n      0 1px 4px rgba(0, 0, 0, 0.45);\n  }\n}\n\n.icon {\n  position: relative;\n  flex: none;\n  width: 20px;\n  height: 20px;\n  display: block;\n  fill: none;\n  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.25));\n}\n\n.label {\n  position: relative;\n  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);\n}\n\n.ripple {\n  position: absolute;\n  inset: 0;\n  border-radius: inherit;\n  background: rgba(255, 255, 255, 0);\n  pointer-events: none;\n}\n\n.ripple.is-active {\n  animation: ripple 350ms ease-out forwards;\n}\n\n@keyframes slide-in {\n  from {\n    opacity: 0;\n    transform: translateY(10px) scale(0.9);\n  }\n  to {\n    opacity: 1;\n    transform: translateY(0) scale(1);\n  }\n}\n\n@keyframes ripple {\n  from {\n    background: rgba(255, 255, 255, 0.3);\n  }\n  to {\n    background: rgba(255, 255, 255, 0);\n  }\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .badge.is-entering,\n  .ripple.is-active {\n    animation: none;\n  }\n}\n";

  // src/content/controls/badge.js
  var HEIGHT_PX = 40;
  var FALLBACK_WIDTH_PX = 130;
  var GAP_PX = 6;
  var INSET_PX = 12;
  var MIN_VISIBLE_RATIO = 0.35;
  var LABEL = "Open Player";
  var buildIcon = () => el(
    "svg",
    { class: "icon", viewBox: "0 0 24 24", "aria-hidden": "true" },
    [
      el("line", {
        x1: "6.5",
        y1: "5.5",
        x2: "17.5",
        y2: "12",
        stroke: "#ffffff",
        "stroke-width": "5.5",
        "stroke-linecap": "round"
      }),
      el("line", {
        x1: "6.5",
        y1: "18.5",
        x2: "17.5",
        y2: "12",
        stroke: "#e372fb",
        "stroke-opacity": "0.9",
        "stroke-width": "5.5",
        "stroke-linecap": "round"
      })
    ]
  );
  var createBadge = () => {
    const shell = createShadowHost(badge_default, {
      width: "max-content",
      height: `${HEIGHT_PX}px`,
      opacity: "0",
      "pointer-events": "none"
    });
    const ripple = el("div", { class: "ripple" });
    const button = el(
      "button",
      {
        class: "badge",
        type: "button",
        title: "Open in the built-in player",
        "aria-label": "Open in the built-in player"
      },
      [buildIcon(), el("span", { class: "label", text: LABEL }), ripple]
    );
    shell.shadow.append(button);
    let target = null;
    let frame = 0;
    let isMounted = false;
    const isMostlyVisible = (rect) => {
      const visibleTop = Math.max(rect.top, 0);
      const visibleBottom = Math.min(rect.bottom, window.innerHeight);
      const visible = Math.max(0, visibleBottom - visibleTop);
      return visible / rect.height >= MIN_VISIBLE_RATIO;
    };
    const conceal = () => {
      pinStyle(shell.host, { opacity: "0", "pointer-events": "none" });
    };
    const placement = (rect, width) => {
      const centred = rect.left + rect.width / 2 - width / 2;
      const below = rect.bottom + GAP_PX;
      const fitsBelow = below + HEIGHT_PX + INSET_PX <= window.innerHeight;
      const top = fitsBelow ? below : rect.bottom - HEIGHT_PX - INSET_PX;
      const maxLeft = window.innerWidth - width - INSET_PX;
      const maxTop = window.innerHeight - HEIGHT_PX - INSET_PX;
      return {
        left: `${Math.min(maxLeft, Math.max(INSET_PX, centred))}px`,
        top: `${Math.min(maxTop, Math.max(INSET_PX, top))}px`
      };
    };
    const reposition = () => {
      frame = 0;
      if (!target?.isConnected) {
        conceal();
        return;
      }
      const rect = target.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0 || !isMostlyVisible(rect)) {
        conceal();
        return;
      }
      const width = shell.host.offsetWidth || FALLBACK_WIDTH_PX;
      pinStyle(shell.host, {
        opacity: "1",
        "pointer-events": "auto",
        ...placement(rect, width)
      });
    };
    const scheduleReposition = () => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(reposition);
    };
    const playEntrance = () => {
      button.classList.remove("is-entering");
      void button.offsetWidth;
      button.classList.add("is-entering");
    };
    const show = (video) => {
      const isNewTarget = target !== video;
      target = video;
      if (!isMounted) {
        document.body.append(shell.host);
        window.addEventListener("scroll", scheduleReposition, true);
        window.addEventListener("resize", scheduleReposition);
        isMounted = true;
        playEntrance();
      } else if (isNewTarget) {
        playEntrance();
      }
      scheduleReposition();
    };
    const hide = () => {
      target = null;
      if (!isMounted) return;
      window.removeEventListener("scroll", scheduleReposition, true);
      window.removeEventListener("resize", scheduleReposition);
      if (frame !== 0) cancelAnimationFrame(frame);
      frame = 0;
      conceal();
      shell.host.remove();
      isMounted = false;
    };
    const api = { show, hide, refresh: scheduleReposition, onActivate: null };
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      ripple.classList.remove("is-active");
      void ripple.offsetWidth;
      ripple.classList.add("is-active");
      if (target && api.onActivate) api.onActivate(target);
    });
    return api;
  };

  // src/content/detect.js
  var MIN_WIDTH = 200;
  var MIN_HEIGHT = 150;
  var RESCAN_DELAY_MS = 250;
  var HAVE_METADATA = 1;
  var collectFromShadowRoots = (root, found) => {
    for (const element of root.querySelectorAll("*")) {
      if (!element.shadowRoot) continue;
      for (const video of element.shadowRoot.querySelectorAll("video")) {
        found.add(video);
      }
      collectFromShadowRoots(element.shadowRoot, found);
    }
  };
  var collectVideos = () => {
    const found = new Set(document.querySelectorAll("video"));
    if (found.size === 0) collectFromShadowRoots(document, found);
    return found;
  };
  var isPlayable = (video) => {
    if (!video.isConnected) return false;
    const rect = video.getBoundingClientRect();
    if (rect.width < MIN_WIDTH || rect.height < MIN_HEIGHT) return false;
    const style = getComputedStyle(video);
    if (style.visibility === "hidden" || style.display === "none") return false;
    if (Number(style.opacity) === 0) return false;
    return video.readyState >= HAVE_METADATA || video.currentSrc !== "";
  };
  var AD_CLASS = /(^|[\s_-])(ads?|adv|advert\w*|impression\w*|vast\w*|preroll\w*|midroll\w*|commercial\w*|sponsor\w*)([\s_-]|$)/i;
  var AD_MAX_S = 90;
  var AD_ANCESTORS = 6;
  var hasAdAncestor = (video) => {
    let node = video.parentElement;
    for (let depth = 0; node !== null && depth < AD_ANCESTORS; depth++) {
      const name = `${node.id ?? ""} ${String(node.className?.baseVal ?? node.className ?? "")}`;
      if (AD_CLASS.test(name)) return true;
      node = node.parentElement;
    }
    return false;
  };
  var isShortClip = (video) => Number.isFinite(video.duration) && video.duration > 0 && video.duration < AD_MAX_S;
  var isLikelyAd = (video) => hasAdAncestor(video) || isShortClip(video);
  var visibleArea = (rect) => {
    const width = Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0);
    const height = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
    return Math.max(0, width) * Math.max(0, height);
  };
  var scoreVideo = (video) => {
    const area = visibleArea(video.getBoundingClientRect());
    if (area === 0) return 0;
    const playingWeight = video.paused ? 1 : 3;
    const readyWeight = video.readyState >= HAVE_METADATA ? 1.5 : 1;
    const adWeight = isLikelyAd(video) ? 0.01 : 1;
    return area * playingWeight * readyWeight * adWeight;
  };
  var pickPrimary = (videos) => {
    let best = null;
    let bestScore = 0;
    for (const video of videos) {
      const score = scoreVideo(video);
      if (score > bestScore) {
        best = video;
        bestScore = score;
      }
    }
    return best;
  };
  var findPrimaryVideo = () => {
    const playable = Array.from(collectVideos()).filter(isPlayable);
    return pickPrimary(playable);
  };
  var createVideoWatcher = (onPrimaryChange) => {
    const playable = /* @__PURE__ */ new Set();
    let primary = null;
    let observer = null;
    let rescanTimer = null;
    let isRunning = false;
    const rescan = () => {
      rescanTimer = null;
      playable.clear();
      for (const video of collectVideos()) {
        if (isPlayable(video)) playable.add(video);
      }
      const next = pickPrimary(playable);
      if (next === primary) return;
      primary = next;
      onPrimaryChange(primary, playable.size);
    };
    const scheduleRescan = () => {
      if (rescanTimer !== null) return;
      rescanTimer = setTimeout(rescan, RESCAN_DELAY_MS);
    };
    const start2 = () => {
      if (isRunning) return;
      isRunning = true;
      observer = new MutationObserver(scheduleRescan);
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true
      });
      document.addEventListener("play", scheduleRescan, true);
      document.addEventListener("pause", scheduleRescan, true);
      document.addEventListener("loadedmetadata", scheduleRescan, true);
      window.addEventListener("resize", scheduleRescan);
      window.addEventListener("scroll", scheduleRescan, true);
      rescan();
    };
    const stop = () => {
      if (!isRunning) return;
      isRunning = false;
      if (observer) observer.disconnect();
      observer = null;
      if (rescanTimer !== null) clearTimeout(rescanTimer);
      rescanTimer = null;
      document.removeEventListener("play", scheduleRescan, true);
      document.removeEventListener("pause", scheduleRescan, true);
      document.removeEventListener("loadedmetadata", scheduleRescan, true);
      window.removeEventListener("resize", scheduleRescan);
      window.removeEventListener("scroll", scheduleRescan, true);
      playable.clear();
      primary = null;
    };
    return {
      start: start2,
      stop,
      getPrimary: () => primary,
      getCount: () => playable.size,
      reset: () => {
        primary = null;
        if (isRunning) scheduleRescan();
      }
    };
  };

  // src/content/video/pageapi.js
  var MAX_SCANNED_KEYS = 500;
  var pageWindow = () => {
    if (typeof window === "undefined") return null;
    return window.wrappedJSObject ?? window;
  };
  var toPage = (value) => {
    if (typeof cloneInto !== "function") return value;
    try {
      return cloneInto(value, pageWindow());
    } catch {
      return value;
    }
  };
  var read = (object, key) => {
    if (object === null || typeof object !== "object") return null;
    try {
      const value = object[key];
      return value === void 0 ? null : value;
    } catch {
      return null;
    }
  };
  var call = (object, name, ...args) => {
    if (object === null || typeof object !== "object") return null;
    let method;
    try {
      method = object[name];
    } catch {
      return null;
    }
    if (typeof method !== "function") return null;
    try {
      const value = Reflect.apply(method, object, args);
      return value === void 0 ? null : value;
    } catch (error) {
      console.warn(`Video2Player: ${name}() failed on the site's player`, error);
      return null;
    }
  };
  var write = (object, key, value) => {
    if (object === null || typeof object !== "object") return false;
    try {
      object[key] = value;
      return true;
    } catch {
      return false;
    }
  };
  var toArray = (value) => {
    const length = read(value, "length");
    if (typeof length !== "number" || !Number.isFinite(length)) return [];
    const items = [];
    for (let index = 0; index < length; index++) {
      items.push(read(value, index));
    }
    return items;
  };
  var isFunction = (object, name) => {
    if (object === null || typeof object !== "object") return false;
    try {
      return typeof object[name] === "function";
    } catch {
      return false;
    }
  };
  var findApiAncestor = (element, names) => {
    let node = element.parentElement;
    while (node !== null) {
      const waived = node.wrappedJSObject ?? node;
      for (const name of names) {
        if (isFunction(waived, name)) return waived;
      }
      node = node.parentElement;
    }
    return null;
  };
  var findGlobalMatches = (matchers) => {
    const scope = pageWindow();
    const found = {};
    if (scope === null) return found;
    let keys;
    try {
      keys = Object.keys(scope);
    } catch {
      return found;
    }
    let missing = matchers.length;
    const limit = Math.min(keys.length, MAX_SCANNED_KEYS);
    for (let index = 0; index < limit && missing > 0; index++) {
      const value = read(scope, keys[index]);
      if (value === null || typeof value !== "object") continue;
      for (const matcher of matchers) {
        if (found[matcher.name] !== void 0) continue;
        try {
          if (matcher.matches(value)) {
            found[matcher.name] = value;
            missing--;
          }
        } catch {
          continue;
        }
      }
    }
    return found;
  };

  // src/content/video/chapters.js
  var MAX_NODES = 3e4;
  var MAX_RENDERER_NODES = 400;
  var MS_PER_SECOND = 1e3;
  var MIN_CHAPTERS = 2;
  var RENDERER_KEYS = ["chapterRenderer", "macroMarkersListItemRenderer"];
  var readTitle = (renderer) => {
    const title = read(renderer, "title");
    const simple = read(title, "simpleText");
    if (typeof simple === "string" && simple !== "") return simple;
    const runs = toArray(read(title, "runs")).map((run) => read(run, "text")).filter((text) => typeof text === "string");
    return runs.join("");
  };
  var readStart = (renderer) => {
    const stack = [renderer];
    let budget = MAX_RENDERER_NODES;
    while (stack.length > 0 && budget > 0) {
      const node = stack.pop();
      budget -= 1;
      if (node === null || typeof node !== "object") continue;
      const millis = Number(read(node, "timeRangeStartMillis"));
      if (Number.isFinite(millis)) return millis / MS_PER_SECOND;
      const seconds = Number(read(node, "startTimeSeconds"));
      if (Number.isFinite(seconds)) return seconds;
      let keys;
      try {
        keys = Object.keys(node);
      } catch {
        continue;
      }
      for (const key of keys) stack.push(read(node, key));
    }
    return null;
  };
  var readChapter = (node) => {
    for (const key of RENDERER_KEYS) {
      const renderer = read(node, key);
      if (renderer === null) continue;
      const title = readTitle(renderer);
      const start2 = readStart(renderer);
      if (title === "" || start2 === null) continue;
      return { title, start: start2 };
    }
    return null;
  };
  var collect = (root) => {
    const found = [];
    const stack = [root];
    let budget = MAX_NODES;
    while (stack.length > 0 && budget > 0) {
      const node = stack.pop();
      budget -= 1;
      if (node === null || typeof node !== "object") continue;
      const chapter = readChapter(node);
      if (chapter !== null) {
        found.push(chapter);
        continue;
      }
      let keys;
      try {
        keys = Object.keys(node);
      } catch {
        continue;
      }
      for (const key of keys) stack.push(read(node, key));
    }
    return found;
  };
  var tidy = (chapters) => {
    const byStart = /* @__PURE__ */ new Map();
    for (const chapter of chapters) {
      if (!byStart.has(chapter.start)) byStart.set(chapter.start, chapter);
    }
    const sorted = Array.from(byStart.values()).sort(
      (first, second) => first.start - second.start
    );
    return sorted.length >= MIN_CHAPTERS ? sorted : [];
  };
  var readSiteChapters = (playerHost = null) => {
    const scope = pageWindow();
    const sources = [
      call(playerHost, "getPlayerResponse"),
      read(scope, "ytInitialData"),
      read(scope, "ytInitialPlayerResponse")
    ];
    for (const source of sources) {
      if (source === null) continue;
      const chapters = tidy(collect(source));
      if (chapters.length > 0) return chapters;
    }
    return [];
  };
  var chapterAt = (chapters, time) => {
    let current = null;
    for (const chapter of chapters) {
      if (chapter.start > time) break;
      current = chapter;
    }
    return current;
  };

  // src/content/controls/colorpanel.js
  var asPercent = (value) => `${Math.round(value * 100)}%`;
  var asWarmth = (value) => value === 0 ? "off" : `${Math.round(value / 0.45 * 100)}%`;
  var ROWS = [
    // A wider reach and a bigger step than the rest: brightness is the one people
    // come here for, on a dark film in a dark room, and at 5% a press with a
    // ceiling of 150% it took ten presses to do anything you would call
    // brightening — which reads as a control that does not work.
    {
      key: "brightness",
      label: "Brightness",
      min: 0.4,
      max: 2,
      step: 0.1,
      value: 1,
      format: asPercent
    },
    {
      key: "contrast",
      label: "Contrast",
      min: 0.5,
      max: 1.5,
      step: 0.05,
      value: 1,
      format: asPercent
    },
    {
      key: "saturate",
      label: "Saturation",
      min: 0,
      max: 2,
      step: 0.1,
      value: 1,
      format: asPercent
    },
    {
      key: "warmth",
      label: "Night light",
      min: 0,
      max: 0.45,
      step: 0.09,
      value: 0,
      format: asWarmth
    }
  ];
  var round = (value, step) => Math.round(value / step) * step;
  var buildStepper = (spec, onChange) => {
    const readout = el("span", {
      class: "step-value",
      text: spec.format(spec.value)
    });
    const minus = el("button", {
      class: "step-button",
      type: "button",
      text: "−",
      "aria-label": `Less ${spec.label.toLowerCase()}`
    });
    const plus = el("button", {
      class: "step-button",
      type: "button",
      text: "+",
      "aria-label": `More ${spec.label.toLowerCase()}`
    });
    let value = spec.value;
    const set = (next) => {
      value = round(Math.min(spec.max, Math.max(spec.min, next)), spec.step);
      readout.textContent = spec.format(value);
      minus.disabled = value <= spec.min;
      plus.disabled = value >= spec.max;
      return value;
    };
    minus.addEventListener(
      "click",
      () => onChange(spec.key, set(value - spec.step))
    );
    plus.addEventListener(
      "click",
      () => onChange(spec.key, set(value + spec.step))
    );
    set(spec.value);
    return {
      key: spec.key,
      reset: () => set(spec.value),
      set,
      root: el("div", { class: "step-row" }, [
        el("span", { class: "step-label", text: spec.label }),
        minus,
        readout,
        plus
      ])
    };
  };
  var createColorPanel = (onChange) => {
    const steppers = ROWS.map((spec) => buildStepper(spec, onChange));
    const byKey = new Map(steppers.map((stepper) => [stepper.key, stepper]));
    const reset = el("button", {
      class: "step-reset",
      type: "button",
      text: "Reset"
    });
    reset.addEventListener("click", () => {
      for (const stepper of steppers) onChange(stepper.key, stepper.reset());
    });
    const root = el("div", { class: "panel" }, [
      ...steppers.map((stepper) => stepper.root),
      reset
    ]);
    return {
      root,
      toggle: () => root.classList.toggle("is-open"),
      close: () => root.classList.remove("is-open"),
      isOpen: () => root.classList.contains("is-open"),
      setValue: (key, value) => byKey.get(key)?.set(value)
    };
  };

  var FONT_STORAGE_KEY = "video2playerFont";
  var MAX_FONT_BYTES = 25 * 1024 * 1024;
  var customFont = { name: null, face: null, style: null, loading: null };
  var copyBytes = (source) => {
    const length = source.length;
    const copy = new Uint8Array(length);
    try {
      copy.set(source);
      return copy;
    } catch {
    }
    for (let index = 0; index < length; index++) copy[index] = source[index];
    return copy;
  };
  var bytesToBase64 = (bytes) => {
    let binary = "";
    for (let index = 0; index < bytes.length; index += 32768) {
      binary += String.fromCharCode.apply(null, bytes.subarray(index, index + 32768));
    }
    return btoa(binary);
  };
  var base64ToBytes = (text) => {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    return bytes;
  };
  var fontShadowRoots = /* @__PURE__ */ new Map();
  var fontRuleText = "";
  var paintFontRule = (style) => {
    if (style.textContent !== fontRuleText) style.textContent = fontRuleText;
  };
  var registerFontShadow = (shadow) => {
    const style = document.createElement("style");
    paintFontRule(style);
    shadow.append(style);
    fontShadowRoots.set(shadow, style);
    return () => {
      style.remove();
      fontShadowRoots.delete(shadow);
    };
  };
  var fontRules = /* @__PURE__ */ new Map();
  var installFontStyle = (bytes, family) => {
    if (customFont.style === null) {
      customFont.style = document.createElement("style");
      (document.head ?? document.documentElement).append(customFont.style);
    }
    const mime = fontSignature(bytes)?.mime ?? "font/ttf";
    fontRules.set(family, `@font-face { font-family: '${family}'; src: url(data:${mime};base64,${bytesToBase64(bytes)}); }`);
    fontRuleText = Array.from(fontRules.values()).join("\n");
    paintFontRule(customFont.style);
    for (const style of fontShadowRoots.values()) paintFontRule(style);
  };
  var FONT_SIGNATURES = [
    { bytes: [0, 1, 0, 0], mime: "font/ttf" },
    { bytes: [116, 114, 117, 101], mime: "font/ttf" },
    { bytes: [116, 116, 99, 102], mime: "font/collection" },
    { bytes: [79, 84, 84, 79], mime: "font/otf" },
    { bytes: [119, 79, 70, 70], mime: "font/woff" },
    { bytes: [119, 79, 70, 50], mime: "font/woff2" }
  ];
  var fontSignature = (bytes) => FONT_SIGNATURES.find(
    (signature) => signature.bytes.every((value, index) => bytes[index] === value)
  ) ?? null;
  var fontRoutes = [
    {
      name: "FontFace",
      make: (bytes, family) => ({
        face: new FontFace(family, bytes.slice().buffer),
        fonts: document.fonts
      })
    },
    {
      name: "page FontFace",
      make: (bytes, family) => {
        const page = window.wrappedJSObject;
        if (!page?.FontFace || typeof cloneInto !== "function") throw new Error("no page FontFace");
        return {
          face: new page.FontFace(family, cloneInto(bytes.slice().buffer, window)),
          fonts: page.document.fonts
        };
      }
    }
  ];
  var FONT_POLL_MS = 50;
  var FONT_WAIT_MS = 2500;
  var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  var readFaceStatus = (face) => {
    try {
      const status = face.status;
      return typeof status === "string" ? status : "unknown";
    } catch {
      return "unknown";
    }
  };
  var waitForFace = async (face) => {
    const deadline = Date.now() + FONT_WAIT_MS;
    let status = readFaceStatus(face);
    while (status === "loading" || status === "unloaded") {
      if (Date.now() > deadline) return status;
      await sleep(FONT_POLL_MS);
      status = readFaceStatus(face);
    }
    return status;
  };
  var checkFontNow = (probe) => {
    try {
      return document.fonts.check(probe) === true;
    } catch {
      return false;
    }
  };
  var isCustomFontReady = async (family = CUSTOM_FONT_FAMILY) => {
    const probe = `20px '${family}'`;
    try {
      document.fonts.load(probe);
    } catch {
    }
    const deadline = Date.now() + FONT_WAIT_MS;
    while (Date.now() <= deadline) {
      if (checkFontNow(probe)) return true;
      await sleep(FONT_POLL_MS * 2);
    }
    return checkFontNow(probe);
  };
  var installFont = async (bytes, mark = () => {
  }, family = CUSTOM_FONT_FAMILY) => {
    const failures = [];
    for (const route of fontRoutes) {
      try {
        mark(`${route.name}/make`);
        const made = route.make(bytes, family);
        const face = made.face;
        const fonts = made.fonts;
        mark(`${route.name}/load`);
        try {
          face.load();
        } catch {
        }
        mark(`${route.name}/wait`);
        const status = await waitForFace(face);
        if (status === "error") throw new Error(`font data rejected (${route.name})`);
        mark(`${route.name}/add`);
        fonts.add(face);
        mark(`${route.name}/check`);
        if (await isCustomFontReady(family)) return { route: route.name, isReady: true, failures };
        failures.push(`${route.name}: added but not ready`);
      } catch (error) {
        failures.push(`${route.name}: ${safeErrorText(error)}`);
        try {
          console.warn(`Video2Player: font route ${route.name} failed`, safeErrorText(error));
        } catch {
        }
      }
    }
    mark("stylesheet");
    installFontStyle(bytes, family);
    mark("stylesheet/check");
    const isReady = await isCustomFontReady(family);
    return { route: "stylesheet", isReady, failures };
  };
  var FONT_INDEX_KEY = "video2playerFontIndex";
  var FONT_DATA_PREFIX = "video2playerFontData:";
  var MAX_SAVED_FONTS = 10;
  var fontLibrary = { list: null, loading: null, installs: /* @__PURE__ */ new Map() };
  var makeFontId = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  var cleanFontIndex = (value) => Array.isArray(value) ? value.filter(
    (entry) => entry && typeof entry.id === "string" && /^[a-z0-9_-]{1,40}$/i.test(entry.id) && typeof entry.name === "string"
  ).slice(0, MAX_SAVED_FONTS).map(({ id, name }) => ({ id, name })) : [];
  var loadFontLibrary = () => {
    if (fontLibrary.loading !== null) return fontLibrary.loading;
    fontLibrary.loading = (async () => {
      try {
        const stored = await browser.storage.local.get([FONT_INDEX_KEY, FONT_STORAGE_KEY]);
        let list = cleanFontIndex(stored[FONT_INDEX_KEY]);
        const legacy = stored[FONT_STORAGE_KEY];
        if (typeof legacy?.data === "string") {
          const id = "legacy";
          const name = typeof legacy.name === "string" ? legacy.name : "My font";
          list = [{ id, name }, ...list.filter((entry) => entry.id !== id)].slice(0, MAX_SAVED_FONTS);
          await browser.storage.local.set({ [FONT_DATA_PREFIX + id]: legacy.data, [FONT_INDEX_KEY]: list });
          await browser.storage.local.remove(FONT_STORAGE_KEY);
        }
        fontLibrary.list = list;
      } catch (error) {
        console.error("Video2Player: could not read the saved fonts", error);
        fontLibrary.list = fontLibrary.list ?? [];
      }
      return fontLibrary.list;
    })();
    return fontLibrary.loading;
  };
  var installSavedFont = (fontId) => {
    if (fontLibrary.installs.has(fontId)) return fontLibrary.installs.get(fontId);
    const job = (async () => {
      const key = FONT_DATA_PREFIX + fontId;
      const data = (await browser.storage.local.get(key))[key];
      if (typeof data !== "string") return null;
      return installFont(base64ToBytes(data), () => {
      }, savedFontFamily(fontId));
    })().catch((error) => {
      console.error("Video2Player: could not load a saved font", safeErrorText(error));
      fontLibrary.installs.delete(fontId);
      return null;
    });
    fontLibrary.installs.set(fontId, job);
    return job;
  };
  var readSavedFonts = () => fontLibrary.list ?? [];
  var fontError = (message) => Object.assign(new Error(message), { userMessage: message });
  var safeErrorText = (error) => {
    try {
      const parts = [error?.name, error?.message].filter((part) => typeof part === "string" && part !== "");
      const joined = parts.join(": ");
      return (joined || String(error)).slice(0, 140);
    } catch {
      return "unreadable error";
    }
  };
  var addonVersion = () => {
    try {
      return browser.runtime.getManifest().version;
    } catch {
      return "?";
    }
  };
  var readUserMessage = (error) => {
    try {
      return typeof error?.userMessage === "string" ? error.userMessage : null;
    } catch {
      return null;
    }
  };
  var saveFontFileSteps = async (file, mark) => {
    mark("size");
    if (file.size > MAX_FONT_BYTES) throw fontError("That font file is too large");
    mark("read");
    const bytes = copyBytes(new Uint8Array(await file.arrayBuffer()));
    mark("check");
    if (fontSignature(bytes) === null) throw fontError("Not a font file (.ttf, .otf, .woff, .woff2)");
    const name = file.name.replace(/\.(ttf|otf|woff2?|ttc)$/i, "") || "My font";
    mark("library");
    await loadFontLibrary();
    const list = readSavedFonts();
    const fontId = list.find((entry) => entry.name === name)?.id ?? makeFontId();
    mark("install");
    const installed = await installFont(bytes, (step) => mark(`install/${step}`), savedFontFamily(fontId));
    const isRejected = !installed.isReady && installed.failures.length > 0 && installed.failures.every((failure) => failure.includes("font data rejected"));
    if (isRejected) throw fontError("Firefox can't read this font file (damaged or unsupported). Try another font.");
    fontLibrary.installs.set(fontId, Promise.resolve(installed));
    mark("store");
    const next = [{ id: fontId, name }, ...list.filter((entry) => entry.id !== fontId)];
    const evicted = next.slice(MAX_SAVED_FONTS);
    fontLibrary.list = next.slice(0, MAX_SAVED_FONTS);
    let isStored = true;
    try {
      await browser.storage.local.set({
        [FONT_DATA_PREFIX + fontId]: bytesToBase64(bytes),
        [FONT_INDEX_KEY]: fontLibrary.list
      });
      if (evicted.length > 0) {
        await browser.storage.local.remove(evicted.map((entry) => FONT_DATA_PREFIX + entry.id));
      }
    } catch (error) {
      isStored = false;
      console.error("Video2Player: could not store the font", safeErrorText(error));
    }
    return { id: fontId, name, isStored, ...installed };
  };
  var saveFontFile = async (file) => {
    let stage = "start";
    try {
      return await saveFontFileSteps(file, (next) => {
        stage = next;
      });
    } catch (error) {
      if (readUserMessage(error) !== null) throw error;
      throw fontError(`[v${addonVersion()}] Font failed at "${stage}": ${safeErrorText(error)}`);
    }
  };
  var describeFontResult = (result) => {
    if (!result.isReady) return `[v${addonVersion()}] Font blocked here (${result.failures.concat(result.route).join("; ")})`;
    return result.isStored ? `Font saved · ${result.route}` : `Font works now, but saving failed · ${result.route}`;
  };

  // src/content/controls/menu.js
  var SPEED_RANGE = { min: 0.25, max: 4, step: 0.05 };
  var HOLD_SPEEDS = [1.5, 2, 2.5, 3, 3.5, 4];
  var formatRate = (rate) => `${Number(rate.toFixed(2))}x`;
  var buildChipRow = (label, extra = []) => {
    const chips = el("div", { class: "chips" });
    const row = el("div", { class: "menu-row" }, [
      el("span", { class: "menu-label", text: label }),
      chips,
      ...extra
    ]);
    return { row, chips };
  };
  var paintChips = (holder, options, onSelect) => {
    const chips = options.map(
      (option) => el("button", {
        class: "chip",
        type: "button",
        text: option.label,
        "data-id": String(option.id)
      })
    );
    const setActive = (id) => {
      for (const chip of chips) {
        chip.setAttribute("aria-pressed", String(chip.dataset.id === String(id)));
      }
    };
    for (const chip of chips) {
      chip.addEventListener("click", () => {
        const raw = chip.dataset.id;
        const id = Number(raw);
        setActive(raw);
        onSelect(Number.isNaN(id) ? raw : id);
      });
    }
    holder.chips.replaceChildren(...chips);
    return setActive;
  };
  var buildNote = (text) => el("span", { class: "menu-note", text });
  var buildSliderRow = (label, { min, max, step, value, format }, onInput) => {
    const input = el("input", {
      class: "slider",
      type: "range",
      min: String(min),
      max: String(max),
      step: String(step)
    });
    input.value = String(value);
    const output = el("span", { class: "slider-value", text: format(value) });
    const row = el("div", { class: "menu-row slider-row" }, [
      el("span", { class: "menu-label", text: label }),
      el("div", { class: "slider-line" }, [input, output])
    ]);
    input.addEventListener("input", () => {
      const next = Number(input.value);
      output.textContent = format(next);
      onInput(next);
    });
    return {
      row,
      set: (next) => {
        input.value = String(next);
        output.textContent = format(Number(input.value));
      }
    };
  };
  var buildDropdownRow = (label, options, getCurrent, onPick) => {
    const current = el("span", { class: "font-select-name" });
    const toggle = el("button", { class: "font-select", type: "button", "aria-expanded": "false" }, [
      current,
      el("span", { class: "font-select-chevron", "aria-hidden": "true" })
    ]);
    const list = el("div", { class: "font-options" });
    const row = el("div", { class: "menu-row" }, [el("span", { class: "menu-label", text: label }), toggle, list]);
    const setOpen = (isOpen) => {
      list.classList.toggle("is-open", isOpen);
      toggle.setAttribute("aria-expanded", String(isOpen));
    };
    const paint = () => {
      const active = getCurrent();
      const found = options.find((option) => option.id === active) ?? options[0];
      current.textContent = found.label;
      list.replaceChildren(...options.map((option) => {
        const item = el("button", { class: "font-option", type: "button", "aria-pressed": String(option.id === found.id) }, [
          el("span", { class: "font-option-name", text: option.label })
        ]);
        item.addEventListener("click", () => {
          onPick(option.id);
          setOpen(false);
          paint();
        });
        return item;
      }));
    };
    toggle.addEventListener("click", () => {
      const isOpen = !list.classList.contains("is-open");
      if (isOpen) paint();
      setOpen(isOpen);
    });
    paint();
    return { row, paint };
  };
  var buildToggleCell = (label, isOn, onToggle) => {
    const cell = el("button", { class: "menu-cell", type: "button" }, [
      el("span", { class: "menu-cell-label", text: label }),
      el("span", { class: "switch", "aria-hidden": "true" })
    ]);
    cell.setAttribute("role", "switch");
    cell.setAttribute("aria-checked", String(isOn));
    cell.addEventListener("click", () => {
      const next = cell.getAttribute("aria-checked") !== "true";
      cell.setAttribute("aria-checked", String(next));
      onToggle(next);
    });
    return cell;
  };
  var buildLanguagePicker = (title, getList, onChange) => {
    const summary = el("span", { class: "lang-summary" });
    const toggle = el("button", { class: "font-select lang-select", type: "button", "aria-expanded": "false" }, [
      summary,
      el("span", { class: "font-select-chevron", "aria-hidden": "true" })
    ]);
    const list = el("div", { class: "lang-list" });
    const clear = el("button", { class: "lang-clear", type: "button", text: "Clear" });
    const panel = el("div", { class: "font-options lang-options" }, [list, el("div", { class: "lang-actions" }, [clear])]);
    const row = el("div", { class: "menu-row" }, [el("span", { class: "menu-label", text: title }), toggle, panel]);
    const paint = () => {
      const chosen = getList();
      summary.textContent = chosen.length === 0 ? "Not set" : chosen.map((code) => `${languageName(code)} [${code}]`).join(", ");
      list.replaceChildren(...LANGUAGES.map((entry) => {
        const position = chosen.indexOf(entry.code);
        const item = el("button", { class: "lang-item", type: "button", "aria-pressed": String(position !== -1) }, [
          el("span", { class: "lang-check", "aria-hidden": "true" }),
          el("span", { class: "lang-name", text: `${entry.name} [${entry.code}]` }),
          el("span", { class: "lang-rank", text: position === -1 ? "" : String(position + 1) })
        ]);
        item.addEventListener("click", () => {
          const current = getList();
          const next = current.includes(entry.code) ? current.filter((code) => code !== entry.code) : [...current, entry.code];
          onChange(next);
          paint();
        });
        return item;
      }));
    };
    toggle.addEventListener("click", () => {
      const isOpen = !panel.classList.contains("is-open");
      panel.classList.toggle("is-open", isOpen);
      toggle.setAttribute("aria-expanded", String(isOpen));
      if (isOpen) paint();
    });
    clear.addEventListener("click", () => {
      onChange([]);
      paint();
    });
    paint();
    return { row, paint };
  };
  var buildActionCell = (label, onClick) => {
    const cell = el("button", { class: "menu-cell", type: "button" }, [
      el("span", { class: "menu-cell-label", text: label }),
      el("svg", { class: "menu-cell-icon", viewBox: "0 0 24 24" }, [
        el("path", { d: "M9 5l7 7-7 7" })
      ])
    ]);
    cell.addEventListener("click", onClick);
    return cell;
  };
  var createMenu = ({
    video,
    tracks,
    quality,
    audio,
    onPickFile,
    onRate,
    onNotice,
    isIntroSkipOn,
    onIntroSkip,
    subtitleStyle,
    onSubtitleStyle,
    onPickFont,
    onFontListOpen,
    languageSettings,
    onLanguages,
    seekSettings,
    onSeekSetting
  }) => {
    const speedRow = buildSliderRow(
      "Speed",
      { ...SPEED_RANGE, value: video.playbackRate, format: formatRate },
      (rate) => {
        video.playbackRate = rate;
        onRate(rate);
      }
    );
    const holdRow = buildDropdownRow(
      "Speed while holding",
      HOLD_SPEEDS.map((rate) => ({ id: rate, label: formatRate(rate) })),
      () => seekSettings.holdSpeed,
      (rate) => onSeekSetting("holdSpeed", rate)
    );
    const loadCell = buildActionCell("Load subtitle file (.srt .vtt .ass)", onPickFile);
    const nativeCell = buildToggleCell(
      "Native rendering",
      tracks.isNative(),
      () => {
        tracks.setNative(!tracks.isNative());
      }
    );
    const subtitleRow = buildChipRow("Subtitles", [
      el("div", { class: "menu-cells" }, [loadCell, nativeCell])
    ]);
    let setSubtitle = () => {
    };
    const paintSubtitles = () => {
      const options = [{ id: -1, label: "Off" }, ...tracks.list()];
      setSubtitle = paintChips(subtitleRow, options, (id) => tracks.choose(id));
      setSubtitle(tracks.getSelected());
    };
    const fontCurrent = el("span", { class: "font-select-name" });
    const fontSelect = el("button", { class: "font-select", type: "button", "aria-expanded": "false" }, [
      fontCurrent,
      el("span", { class: "font-select-chevron", "aria-hidden": "true" })
    ]);
    const fontOptions = el("div", { class: "font-options" });
    const fontRow = {
      row: el("div", { class: "menu-row" }, [
        el("span", { class: "menu-label", text: "Subtitle font" }),
        fontSelect,
        fontOptions
      ])
    };
    const fontChoices = () => [
      ...SUBTITLE_FONTS.map((font) => ({ id: font.id, label: font.label, isSaved: false })),
      ...readSavedFonts().map((entry) => ({ id: `${SAVED_FONT_PREFIX}${entry.id}`, label: entry.name, isSaved: true }))
    ];
    const setFontOpen = (isOpen) => {
      fontOptions.classList.toggle("is-open", isOpen);
      fontSelect.setAttribute("aria-expanded", String(isOpen));
    };
    const paintFonts = () => {
      const choices = fontChoices();
      const current = choices.find((choice) => choice.id === subtitleStyle.subtitleFont) ?? choices[0];
      fontCurrent.textContent = current.label;
      fontCurrent.style.fontFamily = fontStack(current.id);
      const items = choices.map((choice) => {
        const name = el("span", { class: "font-option-name", text: choice.label });
        name.style.fontFamily = fontStack(choice.id);
        const parts = [name];
        if (choice.isSaved) parts.push(el("span", { class: "font-option-tag", text: "file" }));
        const item = el("button", { class: "font-option", type: "button", "aria-pressed": String(choice.id === current.id) }, parts);
        item.addEventListener("click", () => {
          onSubtitleStyle("subtitleFont", choice.id);
          setFontOpen(false);
          paintFonts();
        });
        return item;
      });
      const loadItem = el("button", { class: "font-option font-option-load", type: "button" }, [
        el("span", { class: "font-option-name", text: "Load font file (.ttf .otf .woff)…" })
      ]);
      loadItem.addEventListener("click", () => {
        setFontOpen(false);
        onPickFont();
      });
      fontOptions.replaceChildren(...items, loadItem);
    };
    fontSelect.addEventListener("click", () => {
      const isOpen = !fontOptions.classList.contains("is-open");
      if (isOpen) {
        onFontListOpen?.();
        paintFonts();
      }
      setFontOpen(isOpen);
    });
    paintFonts();
    const sizeRow = buildSliderRow(
      "Subtitle size",
      {
        min: 50,
        max: 400,
        step: 5,
        value: Math.round(subtitleStyle.subtitleScale * 100),
        format: (percent) => `${percent}%`
      },
      (percent) => onSubtitleStyle("subtitleScale", percent / 100)
    );
    const skipRow = buildSliderRow(
      "Skip step (buttons and double tap)",
      {
        min: 1,
        max: 30,
        step: 1,
        value: seekSettings.doubleTapSeconds,
        format: (seconds) => `${seconds} s`
      },
      (seconds) => onSeekSetting("doubleTapSeconds", seconds)
    );
    const rateRow = buildSliderRow(
      "Swipe seek speed",
      {
        min: 2,
        max: 300,
        step: 2,
        value: seekSettings.scrubRate,
        format: (rate) => `${rate} s/cm`
      },
      (rate) => onSeekSetting("scrubRate", rate)
    );
    const liftRow = buildSliderRow(
      "Subtitle bottom margin",
      {
        min: 0,
        max: 100,
        step: 1,
        value: Math.round(subtitleStyle.subtitleLift * 100),
        format: (percent) => `${percent}%`
      },
      (percent) => onSubtitleStyle("subtitleLift", percent / 100)
    );
    liftRow.row.append(buildNote("Swipe a subtitle left or right to jump between lines, up or down to move it."));
    const setLift = (lift) => liftRow.set(Math.round(lift * 100));
    const introRow = el("div", { class: "menu-row" }, [
      el("span", { class: "menu-label", text: "Intros" }),
      el("div", { class: "menu-cells" }, [
        buildToggleCell("Offer to skip", isIntroSkipOn, onIntroSkip)
      ])
    ]);
    const qualityRow = buildChipRow("Quality");
    const paintQuality = () => {
      quality.refresh();
      const options = quality.getOptions();
      if (options.length === 0) {
        qualityRow.chips.replaceChildren(buildNote(quality.describe()));
        return;
      }
      const setQuality = paintChips(qualityRow, options, (id) => {
        if (!quality.select(id)) onNotice("The site would not change it");
      });
      setQuality(quality.getCurrent());
    };
    const buildOptionalRow = (label, source, onFail) => {
      const holder = buildChipRow(label);
      const paint = () => {
        source.refresh();
        const options = source.getOptions();
        holder.row.classList.toggle("is-empty", !source.isSwitchable());
        if (!source.isSwitchable()) return;
        const setActive = paintChips(holder, options, (id) => {
          if (!source.select(id)) onNotice(onFail);
        });
        setActive(source.getCurrent());
      };
      return { row: holder.row, paint };
    };
    const audioRow = buildOptionalRow(
      "Audio",
      audio,
      "The site would not change the track"
    );
    const subLangRow = buildLanguagePicker(
      "Preferred subtitle languages",
      () => languageSettings.subtitleLanguages,
      (next) => onLanguages("subtitleLanguages", next)
    );
    const audioLangRow = buildLanguagePicker(
      "Preferred audio languages",
      () => languageSettings.audioLanguages,
      (next) => onLanguages("audioLanguages", next)
    );
    paintSubtitles();
    qualityRow.chips.replaceChildren(buildNote("Reading the site…"));
    audioRow.row.classList.add("is-empty");
    const root = el("div", { class: "panel menu" }, [
      qualityRow.row,
      audioRow.row,
      audioLangRow.row,
      speedRow.row,
      holdRow.row,
      skipRow.row,
      rateRow.row,
      subtitleRow.row,
      subLangRow.row,
      fontRow.row,
      sizeRow.row,
      liftRow.row
    ]);
    const sections = [
      [qualityRow.row, "av"],
      [audioRow.row, "av"],
      [audioLangRow.row, "av"],
      [speedRow.row, "av"],
      [holdRow.row, "av"],
      [skipRow.row, "av"],
      [rateRow.row, "av"],
      [subtitleRow.row, "subs"],
      [subLangRow.row, "subs"],
      [fontRow.row, "subs"],
      [sizeRow.row, "subs"],
      [liftRow.row, "subs"]
    ];
    for (const [row, section] of sections) row.dataset.section = section;
    for (const row of [qualityRow.row, audioRow.row, subtitleRow.row]) row.dataset.list = "";
    root.dataset.view = "all";
    const refresh = () => {
      speedRow.set(video.playbackRate);
      holdRow.paint();
      paintSubtitles();
      paintFonts();
      subLangRow.paint();
      audioLangRow.paint();
      paintQuality();
      audioRow.paint();
    };
    const open = () => {
      refresh();
      root.classList.add("is-open");
      root.scrollTop = 0;
    };
    return {
      root,
      refresh,
      open,
      toggle: () => {
        if (root.classList.contains("is-open")) root.classList.remove("is-open");
        else open();
      },
      close: () => root.classList.remove("is-open"),
      isOpen: () => root.classList.contains("is-open"),
      setSubtitle: (id) => setSubtitle(id),
      setLift: (lift) => setLift(lift),
      showView: (view) => {
        const isSame = root.classList.contains("is-open") && root.dataset.view === view;
        if (isSame) {
          root.classList.remove("is-open");
          return false;
        }
        root.dataset.view = view;
        open();
        return true;
      }
    };
  };

  // src/content/controls/playlistpanel.js
  var CHECK_PATH = "M5 12.5l4.5 4.5L19 7.5";
  var buildEpisodeCell = (label, isCurrent, onPick) => {
    const cell = el("button", { class: "menu-cell", type: "button" }, [
      el("span", { class: "menu-cell-label", text: label })
    ]);
    if (isCurrent) {
      cell.classList.add("is-current");
      cell.setAttribute("aria-current", "true");
      cell.append(
        el("svg", { class: "menu-cell-check", viewBox: "0 0 24 24" }, [
          el("path", { d: CHECK_PATH })
        ])
      );
    }
    cell.addEventListener("click", onPick);
    return cell;
  };
  var createPlaylistPanel = ({ onSelect }) => {
    const root = el("div", { class: "panel menu playlist-panel" });
    let levels = [];
    const buildHeading = (index) => index === 0 ? null : el("span", { class: "menu-label", text: levels[index - 1].current });
    const buildLevelRow = (level, index) => {
      const isLast = index === levels.length - 1;
      const heading = buildHeading(index);
      const parts = heading === null ? [] : [heading];
      if (isLast) {
        const cells = level.labels.map(
          (label, option) => buildEpisodeCell(
            label,
            label === level.current,
            () => onSelect(index, option, true)
          )
        );
        parts.push(el("div", { class: "menu-cells" }, cells));
        return el("div", { class: "menu-row" }, parts);
      }
      const holder = { chips: el("div", { class: "chips" }) };
      const options = level.labels.map((label, option) => ({
        id: option,
        label
      }));
      const setActive = paintChips(
        holder,
        options,
        (option) => onSelect(index, option, false)
      );
      setActive(level.labels.indexOf(level.current));
      parts.push(holder.chips);
      return el("div", { class: "menu-row" }, parts);
    };
    const paint = () => {
      const { scrollTop } = root;
      root.replaceChildren(...levels.map(buildLevelRow));
      root.scrollTop = scrollTop;
    };
    const revealCurrent = () => {
      const current = root.querySelector(".menu-cell.is-current");
      if (current === null) {
        root.scrollTop = 0;
        return;
      }
      const middle = current.offsetTop - root.clientHeight / 2;
      root.scrollTop = Math.max(0, middle + current.offsetHeight / 2);
    };
    const isOpen = () => root.classList.contains("is-open");
    const open = () => {
      paint();
      root.classList.add("is-open");
      revealCurrent();
    };
    const close = () => root.classList.remove("is-open");
    return {
      root,
      setLevels: (next) => {
        levels = next;
        if (levels.length === 0) close();
        if (isOpen()) paint();
      },
      open,
      close,
      isOpen,
      toggle: () => {
        if (isOpen()) close();
        else open();
      }
    };
  };

  // src/content/video/engines.js
  var isHlsEngine = (value) => Array.isArray(read(value, "levels")) && typeof read(value, "currentLevel") === "number";
  var isDashPlayer = (value) => isFunction(value, "getBitrateInfoListFor") && isFunction(value, "setQualityFor");
  var isShakaPlayer = (value) => isFunction(value, "getVariantTracks") && isFunction(value, "selectVariantTrack");
  var isPlayerjsInstance = (value) => isFunction(value, "api") && typeof call(value, "api", "id") === "string";
  var ATTACHED_KEYS = ["hls", "_hls", "__hls", "hlsPlayer"];
  var findAttachedHls = (video) => {
    const element = video.wrappedJSObject ?? video;
    for (const key of ATTACHED_KEYS) {
      const candidate = read(element, key);
      if (candidate && isHlsEngine(candidate)) return candidate;
    }
    return null;
  };
  var MATCHERS = [
    { name: "hls", matches: isHlsEngine },
    { name: "dash", matches: isDashPlayer },
    { name: "shaka", matches: isShakaPlayer },
    { name: "playerjs", matches: isPlayerjsInstance }
  ];
  var capturedHls = /* @__PURE__ */ new Set();
  var unwrapPage = (value) => {
    try {
      return value?.wrappedJSObject ?? value;
    } catch {
      return value;
    }
  };
  var hookHlsPrototype = () => {
    const page = pageWindow();
    let proto = null;
    try {
      const Hls = page?.Hls;
      proto = typeof Hls === "function" ? Hls.prototype ?? null : null;
    } catch {
      return;
    }
    if (proto === null || read(proto, "__v2pHooked") === true) return;
    const original = read(proto, "trigger");
    if (typeof original !== "function") return;
    const capture = function(...args) {
      try {
        capturedHls.add(unwrapPage(this));
      } catch {
      }
      return Reflect.apply(original, this, args);
    };
    const hooked = typeof exportFunction === "function" ? exportFunction(capture, page) : capture;
    write(proto, "trigger", hooked);
    write(proto, "__v2pHooked", true);
  };
  var HIDDEN_SEARCH_DEPTH = 3;
  var HIDDEN_SEARCH_KEYS = 200;
  var SKIPPED_GLOBALS = /* @__PURE__ */ new Set(["window", "self", "top", "parent", "frames", "document", "globalThis", "opener", "navigator", "location", "history", "localStorage", "sessionStorage", "customElements", "Hls"]);
  var searchHls = (value, depth, seen, results) => {
    if (value === null || typeof value !== "object" || seen.has(value)) return;
    seen.add(value);
    if (isHlsEngine(value)) {
      results.push(value);
      return;
    }
    if (depth === 0 || typeof read(value, "nodeType") === "number") return;
    let keys = [];
    try {
      keys = Object.keys(value).slice(0, HIDDEN_SEARCH_KEYS);
    } catch {
      return;
    }
    for (const key of keys) searchHls(read(value, key), depth - 1, seen, results);
  };
  var mediaMatches = (engine, video) => {
    const media = read(engine, "media");
    if (media === null) return false;
    return media === video || media === unwrapPage(video) || unwrapPage(media) === unwrapPage(video);
  };
  var pickHls = (candidates, video) => {
    const live = candidates.filter((engine) => read(engine, "media") !== null);
    return live.find((engine) => mediaMatches(engine, video)) ?? (live.length === 1 ? live[0] : null);
  };
  var findHiddenHls = (video) => {
    hookHlsPrototype();
    const fromHook = pickHls(Array.from(capturedHls), video);
    if (fromHook !== null) return fromHook;
    const page = pageWindow();
    const results = [];
    const seen = /* @__PURE__ */ new Set();
    let globals = [];
    try {
      globals = Object.keys(page).filter((key) => !SKIPPED_GLOBALS.has(key) && !key.startsWith("on"));
    } catch {
      return null;
    }
    for (const key of globals.slice(0, 400)) {
      const value = read(page, key);
      if (value === null || typeof value !== "object") continue;
      searchHls(value, HIDDEN_SEARCH_DEPTH, seen, results);
    }
    return pickHls(results, video);
  };
  var findPlayerjsGlobal = () => {
    for (const item of toArray(read(pageWindow(), "pljssglobal"))) {
      try {
        if (isPlayerjsInstance(item)) return item;
      } catch {
        continue;
      }
    }
    return null;
  };
  var findEngines = (video, host = null) => {
    const found = findGlobalMatches(MATCHERS);
    if (found.playerjs === void 0) {
      const fromList = findPlayerjsGlobal();
      if (fromList !== null) found.playerjs = fromList;
    }
    if (host !== null) {
      for (const matcher of MATCHERS) {
        try {
          if (matcher.matches(host)) found[matcher.name] = host;
        } catch {
          continue;
        }
      }
    }
    if (found.hls === void 0) {
      const attached = findAttachedHls(video) ?? findHiddenHls(video);
      if (attached !== null) found.hls = attached;
    }
    return found;
  };
  var hasPlayerjs = () => isFunction(pageWindow(), "Playerjs");

  // src/content/video/sitemenu.js
  var SITE_MENU_ITEMS = '[class*="__menu__container"] [role="menuitemradio"], [class*="__menu__container"] [role="menuitemcheckbox"]';
  var QUALITY_TITLE = /качеств|quality|разрешен/i;
  var AUDIO_TITLE = /озвучк|перевод|audio|dub|voice|звук/i;
  var cleanMenuLabel = (node) => {
    const copy = node.cloneNode(true);
    for (const extra of copy.querySelectorAll('[class*="__menu__value"], [class*="__badge"], [class*="sr-only"]')) extra.remove();
    return (copy.textContent ?? "").trim().replace(/\s+/g, " ");
  };
  var paneTitle = (pane) => {
    const back = pane.querySelector('[class*="--back"]');
    if (back !== null) {
      const visible = back.querySelector('[aria-hidden="true"]') ?? back;
      const title = cleanMenuLabel(visible);
      if (title !== "") return title;
    }
    return pane.id ?? "";
  };
  var readSiteMenus = () => {
    const panes = /* @__PURE__ */ new Map();
    for (const item of document.querySelectorAll(SITE_MENU_ITEMS)) {
      const pane = item.closest("[id]") ?? item.parentElement?.parentElement ?? null;
      if (pane === null) continue;
      if (!panes.has(pane)) panes.set(pane, []);
      panes.get(pane).push(item);
    }
    return Array.from(panes, ([pane, items]) => ({ title: paneTitle(pane), id: pane.id ?? "", items }));
  };
  var findSiteMenu = (titlePattern, idPattern) => readSiteMenus().find(
    (menu) => menu.items.length > 1 && (titlePattern.test(menu.title) || idPattern.test(menu.id))
  ) ?? null;
  var buildSiteMenuAdapter = (find) => {
    if (find() === null) return null;
    const options = () => (find()?.items ?? []).map((item, index) => ({
      id: String(index),
      label: cleanMenuLabel(item) || `Option ${index + 1}`,
      item
    }));
    return {
      name: "site menu",
      hasAuto: false,
      diagnose: () => `${options().length} in the site's menu`,
      list: () => options().map(({ id, label }) => ({ id, label })),
      current: () => options().find((option) => option.item.getAttribute("aria-checked") === "true")?.id ?? null,
      select: (id) => {
        const option = options().find((entry) => entry.id === id);
        if (option === void 0) return false;
        option.item.click();
        return true;
      }
    };
  };
  var createSiteMenuQualityAdapter = () => buildSiteMenuAdapter(() => findSiteMenu(QUALITY_TITLE, /quality$/i));
  var createSiteMenuAudio = () => buildSiteMenuAdapter(() => findSiteMenu(AUDIO_TITLE, /(audio|translation|voice|dub)$/i));

  // src/content/video/audiotracks.js
  var trackLabel = (name, language, index) => {
    if (typeof name === "string" && name !== "") return name;
    if (typeof language === "string" && language !== "") return language;
    return `Track ${index + 1}`;
  };
  var buildHlsTracks = (engine) => ({
    name: "hls.js",
    list: () => toArray(read(engine, "audioTracks")).map((track, index) => ({
      id: String(index),
      label: trackLabel(read(track, "name"), read(track, "lang"), index),
      language: read(track, "lang") ?? ""
    })),
    current: () => {
      const index = read(engine, "audioTrack");
      return typeof index === "number" && index >= 0 ? String(index) : null;
    },
    select: (id) => write(engine, "audioTrack", Number(id))
  });
  var buildDashTracks = (player) => {
    let known = /* @__PURE__ */ new Map();
    const collect2 = () => {
      known = /* @__PURE__ */ new Map();
      return toArray(call(player, "getTracksFor", "audio")).map(
        (track, index) => {
          const id = String(index);
          known.set(id, track);
          const labels = toArray(read(track, "labels"));
          return {
            id,
            label: trackLabel(
              read(labels[0] ?? null, "text"),
              read(track, "lang"),
              index
            )
          };
        }
      );
    };
    return {
      name: "dash.js",
      list: collect2,
      current: () => {
        const track = call(player, "getCurrentTrackFor", "audio");
        const language = read(track, "lang");
        const found = collect2().find(
          (entry) => read(known.get(entry.id), "lang") === language
        );
        return found === void 0 ? null : found.id;
      },
      select: (id) => {
        if (known.size === 0) collect2();
        const track = known.get(id);
        if (track === void 0) return false;
        call(player, "setCurrentTrack", track);
        return true;
      }
    };
  };
  var buildShakaTracks = (player) => ({
    name: "shaka",
    list: () => toArray(call(player, "getAudioLanguages")).filter((language) => typeof language === "string" && language !== "").map((language) => ({ id: language, label: language })),
    current: () => {
      const active = toArray(call(player, "getVariantTracks")).find(
        (track) => read(track, "active") === true
      );
      const language = read(active ?? null, "language");
      return typeof language === "string" && language !== "" ? language : null;
    },
    select: (id) => {
      call(player, "selectAudioLanguage", id);
      return true;
    }
  });
  var buildPlayerjsTracks = (instance) => ({
    name: "playerjs",
    list: () => toArray(call(instance, "api", "audiotracks")).filter((label) => typeof label === "string" && label !== "").map((label) => ({ id: label, label })),
    current: () => {
      const shown = call(instance, "api", "audiotrack");
      return typeof shown === "string" && shown !== "" ? shown : null;
    },
    select: (id) => {
      call(instance, "api", "audiotrack", id);
      return true;
    }
  });
  var buildNativeTracks = (video) => {
    const element = video.wrappedJSObject ?? video;
    const list = read(element, "audioTracks");
    if (typeof read(list, "length") !== "number") return null;
    return {
      name: "element",
      list: () => toArray(list).map((track, index) => ({
        id: String(index),
        label: trackLabel(read(track, "label"), read(track, "language"), index)
      })),
      current: () => {
        const tracks = toArray(list);
        const index = tracks.findIndex(
          (track) => read(track, "enabled") === true
        );
        return index === -1 ? null : String(index);
      },
      // Exactly one enabled at a time: switching is turning the others off.
      select: (id) => {
        const wanted = Number(id);
        const tracks = toArray(list);
        if (Number.isNaN(wanted) || tracks[wanted] === void 0) return false;
        tracks.forEach(
          (track, index) => write(track, "enabled", index === wanted)
        );
        return true;
      }
    };
  };
  var BUILDERS = [
    { kind: "hls", build: buildHlsTracks },
    { kind: "dash", build: buildDashTracks },
    { kind: "shaka", build: buildShakaTracks },
    { kind: "playerjs", build: buildPlayerjsTracks }
  ];
  var createAudioTracks = (video, host = null) => {
    let adapter = null;
    let options = [];
    let chosen = null;
    const detect = () => {
      try {
        const fromMenu = createSiteMenuAudio();
        if (fromMenu !== null && fromMenu.list().length > 1) return fromMenu;
      } catch (error) {
        console.warn("Video2Player: could not read the site's audio menu", error);
      }
      try {
        const fromList = createSiteDropdownAudio();
        if (fromList !== null && fromList.list().length > 1) return fromList;
      } catch (error) {
        console.warn("Video2Player: could not read the site's dub list", error);
      }
      const engines = findEngines(video, host);
      for (const { kind, build } of BUILDERS) {
        const engine = engines[kind];
        if (engine === void 0) continue;
        try {
          const candidate = build(engine);
          if (candidate.list().length > 0) return candidate;
        } catch (error) {
          console.warn("Video2Player: an audio adapter threw while probing", error);
        }
      }
      try {
        const native = buildNativeTracks(video);
        if (native !== null && native.list().length > 0) return native;
      } catch (error) {
        console.warn("Video2Player: the element refused its audio list", error);
      }
      return null;
    };
    const refresh = () => {
      adapter = detect();
      options = adapter === null ? [] : adapter.list();
      if (!options.some((option) => option.id === chosen)) chosen = null;
      return options;
    };
    return {
      refresh,
      getOptions: () => options,
      // One track is not a choice, it is a fact, and a row offering it is a row
      // in the way.
      isSwitchable: () => options.length > 1,
      getCurrent: () => {
        if (chosen !== null) return chosen;
        return adapter === null ? null : adapter.current();
      },
      select: (id) => {
        if (adapter === null) return false;
        const wanted = String(id);
        if (adapter.select(wanted) !== true) return false;
        chosen = wanted;
        return true;
      }
    };
  };

  // src/content/video/sitedropdowns.js
  var DROPDOWN_KINDS = [
    {
      root: ".playlist-group",
      head: ".playlist-title",
      items: ".playlist-dropdown > button, .playlist-dropdown > [role='button']",
      isActive: (item) => item.classList.contains("is-active")
    },
    {
      root: ".select[data-select]",
      head: ".select__item",
      items: ".select__drop-item",
      isActive: (item) => item.classList.contains("active"),
      press: (group, item) => {
        armSiteAutoplay();
        const id = item.getAttribute("data-id");
        const kind = /^(.*?)Type\d*$/.exec(group.root.getAttribute("data-select") ?? "")?.[1];
        if (id === null || !kind) {
          item.click();
          return;
        }
        const twins = Array.from(document.querySelectorAll(`.select[data-select^="${CSS.escape(kind)}Type"] .select__drop-item`)).filter((node) => node.getAttribute("data-id") === id);
        for (const node of twins.length > 0 ? twins : [item]) node.click();
      }
    },
    {
      root: '[class*="dropdown_"]',
      head: '[class*="head_"]',
      items: '[class*="menu_"] > [class*="item_"]',
      isActive: (item) => /(^|\s)active_/.test(String(item.className))
    }
  ];
  var armSiteAutoplay = () => {
    try {
      const page = pageWindow();
      if (page !== null && typeof read(page, "autoplayNext") === "number") write(page, "autoplayNext", 1);
    } catch {
    }
  };
  var EPISODIC_LABEL = /сезон|сери[яиі]|season|episode|эпизод|епізод/i;
  var labelOf = (node) => (node.textContent ?? "").trim().replace(/\s+/g, " ");
  var readDropdowns = () => {
    const groups = [];
    for (const kind of DROPDOWN_KINDS) {
      for (const rootNode of document.querySelectorAll(kind.root)) {
        const head = rootNode.querySelector(kind.head);
        const items = Array.from(rootNode.querySelectorAll(kind.items));
        if (head === null || items.length === 0) continue;
        const labels = items.map(labelOf);
        const activeIndex = items.findIndex(kind.isActive);
        const current = activeIndex === -1 ? labelOf(head) : labels[activeIndex];
        const isEpisodic = labels.every((label) => EPISODIC_LABEL.test(label));
        const twinKey = rootNode.matches(".select[data-select]") ? /^(.*?)Type\d*$/.exec(rootNode.getAttribute("data-select") ?? "")?.[1] ?? null : null;
        if (twinKey !== null && groups.some((group) => group.twinKey === twinKey)) continue;
        groups.push({ root: rootNode, kind, head, items, labels, activeIndex, current, isEpisodic, twinKey });
      }
    }
    return groups;
  };
  var pressDropdown = (group, index) => {
    const item = group?.items[index];
    if (item === void 0) return false;
    if (typeof group.kind.press === "function") {
      group.kind.press(group, item);
      return true;
    }
    group.head.click();
    item.click();
    return true;
  };
  var episodicDropdowns = () => readDropdowns().filter((group) => group.isEpisodic && group.items.length > 1);
  var findDubDropdown = () => readDropdowns().find((group) => !group.isEpisodic && group.items.length > 1) ?? null;
  var createSiteDropdownAudio = () => {
    if (findDubDropdown() === null) return null;
    return {
      name: "site dropdown",
      hasAuto: false,
      diagnose: () => `${findDubDropdown()?.items.length ?? 0} in the site's list`,
      list: () => (findDubDropdown()?.labels ?? []).map((label, index) => ({ id: String(index), label })),
      current: () => {
        const group = findDubDropdown();
        return group === null || group.activeIndex === -1 ? null : String(group.activeIndex);
      },
      select: (id) => pressDropdown(findDubDropdown(), Number(id))
    };
  };

  var SETTING_ACTIVE = /(^|\s)active_/;
  var findSettingsList = (titlePattern) => {
    for (const item of document.querySelectorAll('[class*="item_"]')) {
      const title = item.querySelector(':scope > [class*="header_"] [class*="title_"]');
      if (title === null || !titlePattern.test(labelOf(title))) continue;
      const options = Array.from(item.querySelectorAll(':scope > [class*="submenu_"] li'));
      if (options.length > 1) return options;
    }
    return null;
  };
  var createSettingsListQualityAdapter = () => {
    if (findSettingsList(QUALITY_TITLE) === null) return null;
    const options = () => (findSettingsList(QUALITY_TITLE) ?? []).map((node, index) => ({
      id: String(index),
      label: labelOf(node) || `Option ${index + 1}`,
      node
    }));
    return {
      name: "site settings",
      hasAuto: false,
      diagnose: () => `${options().length} in the site's settings`,
      list: () => options().map(({ id, label }) => ({ id, label })),
      current: () => options().find((option) => SETTING_ACTIVE.test(String(option.node.className)))?.id ?? null,
      select: (id) => {
        const option = options().find((entry) => entry.id === id);
        if (option === void 0) return false;
        option.node.click();
        return true;
      }
    };
  };

  // src/content/video/playlist.js
  var MAX_LEVELS = 8;
  var MIN_OPTIONS = 2;
  var textOf = (element) => (element.textContent || "").trim();
  var readLevel = (element) => {
    const [chip, list] = element.children;
    if (chip === void 0 || list === void 0) return null;
    const current = textOf(chip);
    if (current === "") return null;
    const options = [];
    for (const row of list.children) {
      const label = textOf(row);
      if (label !== "") options.push({ label, row });
    }
    if (options.length < MIN_OPTIONS) return null;
    return { chip, current, options };
  };
  var press = (target) => {
    const box = target.getBoundingClientRect();
    const clientX = box.left + box.width / 2;
    const clientY = box.top + box.height / 2;
    const shared = {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX,
      clientY,
      view: window
    };
    const touch = new Touch({ identifier: 1, target, clientX, clientY });
    const touching = {
      bubbles: true,
      cancelable: true,
      composed: true,
      touches: [touch],
      targetTouches: [touch],
      changedTouches: [touch]
    };
    const lifted = { ...touching, touches: [], targetTouches: [] };
    target.dispatchEvent(new PointerEvent("pointerdown", shared));
    target.dispatchEvent(new TouchEvent("touchstart", touching));
    target.dispatchEvent(new MouseEvent("mousedown", shared));
    target.dispatchEvent(new TouchEvent("touchend", lifted));
    target.dispatchEvent(new PointerEvent("pointerup", shared));
    target.dispatchEvent(new MouseEvent("mouseup", shared));
    target.dispatchEvent(new MouseEvent("click", shared));
  };
  var createPlaylist = (video, host = null) => {
    let player = null;
    let playerId = "";
    let levels = [];
    const levelAt = (index) => document.getElementById(`${playerId}_playlist${index}`);
    const choosePlayerjs = (index) => (option) => {
      const opened = readLevel(levelAt(index));
      if (opened === null) return false;
      press(opened.chip);
      const shown = readLevel(levelAt(index)) ?? opened;
      const chosen = shown.options[option];
      if (chosen === void 0) return false;
      press(chosen.row);
      return true;
    };
    const readPlayerjsLevels = () => {
      player = findEngines(video, host).playerjs ?? null;
      if (player === null) return [];
      const id = call(player, "api", "id");
      if (typeof id !== "string" || id === "") return [];
      playerId = id;
      const found = [];
      for (let index = 1; index <= MAX_LEVELS; index++) {
        const element = levelAt(index);
        if (element === null) continue;
        const level = readLevel(element);
        if (level !== null) found.push({ ...level, choose: choosePlayerjs(index) });
      }
      return found.reverse();
    };
    const readDropdownLevels = () => episodicDropdowns().map((group, position) => ({
      current: group.current,
      options: group.labels.map((label) => ({ label })),
      choose: (option) => pressDropdown(episodicDropdowns()[position], option)
    }));
    const refresh = () => {
      levels = [];
      playerId = "";
      levels = readPlayerjsLevels();
      if (levels.length === 0) levels = readDropdownLevels();
      return levels.length > 0;
    };
    const select = (level, option) => {
      const step = levels[level];
      return step !== void 0 && step.choose(option);
    };
    const neighbour = (direction) => {
      const last = levels.length - 1;
      if (last < 0) return null;
      const { current, options } = levels[last];
      const index = options.findIndex((option) => option.label === current);
      const target = index + direction;
      if (index === -1 || target < 0 || target >= options.length) return null;
      return { level: last, option: target };
    };
    return {
      refresh,
      // A film has no path to walk; a series has one.
      has: () => levels.length > 0,
      // What the bar draws: a value and the choices behind it, one per step.
      getLevels: () => levels.map(({ current, options }) => ({
        current,
        labels: options.map((option) => option.label)
      })),
      select,
      canStep: (direction) => neighbour(direction) !== null,
      step: (direction) => {
        const target = neighbour(direction);
        return target !== null && select(target.level, target.option);
      }
    };
  };

  // src/content/video/qualityadapters.js
  var AUTO_ID = "auto";
  var YOUTUBE_LABELS = {
    tiny: "144p",
    small: "240p",
    medium: "360p",
    large: "480p",
    hd720: "720p",
    hd1080: "1080p",
    hd1440: "1440p",
    hd2160: "2160p",
    highres: "4320p"
  };
  var YOUTUBE_LOWEST = "tiny";
  var YOUTUBE_HIGHEST = "highres";
  var YOUTUBE_LADDER = [
    { key: "highres", height: 4320 },
    { key: "hd2160", height: 2160 },
    { key: "hd1440", height: 1440 },
    { key: "hd1080", height: 1080 },
    { key: "hd720", height: 720 },
    { key: "large", height: 480 },
    { key: "medium", height: 360 },
    { key: "small", height: 240 },
    { key: "tiny", height: 144 }
  ];
  var youtubeKeyFor = (height) => {
    for (const rung of YOUTUBE_LADDER) {
      if (height >= rung.height) return rung.key;
    }
    return "tiny";
  };
  var inLadderOrder = (keys) => YOUTUBE_LADDER.filter((rung) => keys.has(rung.key)).map((rung) => rung.key);
  var heightLabel = (height, fallback) => typeof height === "number" && height > 0 ? `${height}p` : fallback;
  var byHeightDescending = (first, second) => second.height - first.height;
  var sourceLabel = (source, index) => {
    const explicit = source.dataset.label || source.getAttribute("title");
    if (explicit) return explicit;
    const match = /(\d{3,4})[pP]/.exec(source.src);
    return match ? `${match[1]}p` : `Source ${index + 1}`;
  };
  var createSourceAdapter = (video) => {
    const sources = Array.from(video.querySelectorAll("source"));
    if (sources.length < 2) return null;
    const options = sources.map((source, index) => ({
      id: String(index),
      label: sourceLabel(source, index),
      src: source.src
    }));
    return {
      name: "sources",
      hasAuto: false,
      list: () => options.map(({ id, label }) => ({ id, label })),
      current: () => {
        const found = options.find((option) => option.src === video.currentSrc);
        return found ? found.id : null;
      },
      // The element is reloaded, so the position and the playing state are
      // carried across by hand.
      select: (id) => {
        const option = options.find((entry) => entry.id === id);
        if (!option || video.currentSrc === option.src) return false;
        const resumeAt = video.currentTime;
        const wasPlaying = !video.paused;
        const restore = () => {
          video.removeEventListener("loadedmetadata", restore);
          video.currentTime = resumeAt;
          if (wasPlaying) video.play().catch(() => {
          });
        };
        video.addEventListener("loadedmetadata", restore);
        video.src = option.src;
        video.load();
        return true;
      }
    };
  };
  var findYouTubePlayer = (host) => {
    if (host !== null && isFunction(host, "getAvailableQualityLevels")) {
      return host;
    }
    const element = document.querySelector("#movie_player, .html5-video-player");
    if (element === null) return null;
    const player = element.wrappedJSObject ?? element;
    return isFunction(player, "getAvailableQualityLevels") ? player : null;
  };
  var createYouTubeAdapter = (video, host) => {
    const player = findYouTubePlayer(host);
    if (player === null) return null;
    const advertised = () => toArray(call(player, "getAvailableQualityLevels")).filter(
      (level) => typeof level === "string" && level !== AUTO_ID
    );
    const fromFormats = () => {
      const response = call(player, "getPlayerResponse");
      const streaming = read(response, "streamingData");
      const formats = toArray(read(streaming, "adaptiveFormats")).concat(
        toArray(read(streaming, "formats"))
      );
      const keys = /* @__PURE__ */ new Set();
      for (const format of formats) {
        const height = read(format, "height");
        if (typeof height === "number" && height > 0) {
          keys.add(youtubeKeyFor(height));
        }
      }
      return inLadderOrder(keys);
    };
    const levels = () => {
      const listed = advertised();
      return listed.length > 0 ? listed : fromFormats();
    };
    return {
      name: "youtube",
      hasAuto: true,
      // Which of the two ways in produced something, in the words of whoever has
      // to work out why a film is not offering the rung they want.
      diagnose: () => `${advertised().length} listed, ${fromFormats().length} in formats`,
      list: () => levels().map((level) => ({
        id: level,
        label: YOUTUBE_LABELS[level] ?? level
      })),
      current: () => {
        const quality = call(player, "getPlaybackQuality");
        return typeof quality === "string" ? quality : null;
      },
      // Both calls together: the range is what pins the ladder for the rest of
      // the video, while setPlaybackQuality is what older players listen to.
      select: (id) => {
        if (id === AUTO_ID) {
          call(
            player,
            "setPlaybackQualityRange",
            YOUTUBE_LOWEST,
            YOUTUBE_HIGHEST
          );
          call(player, "setPlaybackQuality", AUTO_ID);
          return true;
        }
        call(player, "setPlaybackQualityRange", id, id);
        call(player, "setPlaybackQuality", id);
        return true;
      }
    };
  };
  var buildHlsAdapter = (engine) => {
    const levels = () => toArray(read(engine, "levels")).map((level, index) => ({
      index,
      height: read(level, "height") ?? 0,
      bitrate: read(level, "bitrate") ?? 0
    }));
    return {
      name: "hls.js",
      hasAuto: true,
      list: () => levels().sort(byHeightDescending).map((level) => ({
        id: String(level.index),
        label: heightLabel(
          level.height,
          `${Math.round(level.bitrate / 1e3)}k`
        )
      })),
      current: () => {
        const level = read(engine, "currentLevel");
        return typeof level === "number" && level >= 0 ? String(level) : AUTO_ID;
      },
      select: (id) => {
        const index = id === AUTO_ID ? -1 : Number(id);
        if (Number.isNaN(index)) return false;
        write(engine, "nextLevel", index);
        return write(engine, "currentLevel", index);
      }
    };
  };
  var buildDashAdapter = (player) => {
    const setAuto = (isOn) => {
      call(
        player,
        "updateSettings",
        toPage({ streaming: { abr: { autoSwitchBitrate: { video: isOn } } } })
      );
    };
    const levels = () => toArray(call(player, "getBitrateInfoListFor", "video")).map((info) => ({
      index: read(info, "qualityIndex") ?? 0,
      height: read(info, "height") ?? 0,
      bitrate: read(info, "bitrate") ?? 0
    }));
    return {
      name: "dash.js",
      hasAuto: true,
      list: () => levels().sort(byHeightDescending).map((level) => ({
        id: String(level.index),
        label: heightLabel(
          level.height,
          `${Math.round(level.bitrate / 1e3)}k`
        )
      })),
      current: () => {
        const index = call(player, "getQualityFor", "video");
        return typeof index === "number" ? String(index) : null;
      },
      select: (id) => {
        if (id === AUTO_ID) {
          setAuto(true);
          return true;
        }
        const index = Number(id);
        if (Number.isNaN(index)) return false;
        setAuto(false);
        call(player, "setQualityFor", "video", index, true);
        return true;
      }
    };
  };
  var buildShakaAdapter = (player) => {
    let known = /* @__PURE__ */ new Map();
    const collect2 = () => {
      known = /* @__PURE__ */ new Map();
      return toArray(call(player, "getVariantTracks")).map((track) => {
        const id = String(read(track, "id"));
        known.set(id, track);
        return {
          id,
          height: read(track, "height") ?? 0,
          bandwidth: read(track, "bandwidth") ?? 0,
          isActive: read(track, "active") === true
        };
      });
    };
    return {
      name: "shaka",
      hasAuto: true,
      list: () => collect2().sort(byHeightDescending).map((track) => ({
        id: track.id,
        label: heightLabel(
          track.height,
          `${Math.round(track.bandwidth / 1e3)}k`
        )
      })),
      current: () => {
        const active = collect2().find((track) => track.isActive);
        return active ? active.id : null;
      },
      select: (id) => {
        if (id === AUTO_ID) {
          call(player, "configure", toPage({ abr: { enabled: true } }));
          return true;
        }
        if (known.size === 0) collect2();
        const track = known.get(id);
        if (track === void 0) return false;
        call(player, "configure", toPage({ abr: { enabled: false } }));
        call(player, "selectVariantTrack", track, true);
        return true;
      }
    };
  };
  var AUTO_WORDS = /^(auto|авто|авто\u0301|autom)/i;
  var heightOf = (label) => {
    const match = /(\d{3,4})/.exec(label);
    return match === null ? 0 : Number(match[1]);
  };
  var orderLabels = (labels) => {
    const auto = labels.filter((label) => AUTO_WORDS.test(label));
    const rest = labels.filter((label) => !AUTO_WORDS.test(label)).sort((first, second) => heightOf(second) - heightOf(first));
    return auto.concat(rest);
  };
  var matchLabel = (labels, shown) => {
    if (typeof shown !== "string" || shown === "") return null;
    const found = labels.filter((label) => shown.startsWith(label)).sort((first, second) => second.length - first.length);
    return found.length > 0 ? found[0] : null;
  };
  var listQualities = (instance) => toArray(call(instance, "api", "qualities")).filter(
    (label) => typeof label === "string" && label !== ""
  );
  var buildPlayerjsAdapter = (instance) => ({
    name: "playerjs",
    // The site's own list already carries its own word for auto, and it is the
    // only one this player answers to.
    hasAuto: false,
    diagnose: () => `${listQualities(instance).length} in the site's list`,
    // The site's word for auto is kept as the id, since it is the one the
    // player answers to, but the chip says it in the sheet's own language.
    list: () => orderLabels(listQualities(instance)).map((label) => ({
      id: label,
      label: AUTO_WORDS.test(label) ? "Auto" : label
    })),
    current: () => matchLabel(listQualities(instance), call(instance, "api", "quality")),
    select: (id) => {
      const labels = listQualities(instance);
      if (!labels.includes(id)) return false;
      if (matchLabel(labels, call(instance, "api", "quality")) === id) {
        return true;
      }
      call(instance, "api", "quality", labels.indexOf(id));
      if (matchLabel(listQualities(instance), call(instance, "api", "quality")) !== id) {
        call(instance, "api", "quality", id);
      }
      return true;
    }
  });
  var BUILDERS2 = [
    { kind: "hls", build: buildHlsAdapter },
    { kind: "dash", build: buildDashAdapter },
    { kind: "shaka", build: buildShakaAdapter },
    { kind: "playerjs", build: buildPlayerjsAdapter }
  ];
  var createEngineAdapter = (video, host) => {
    const engines = findEngines(video, host);
    for (const { kind, build } of BUILDERS2) {
      const engine = engines[kind];
      if (engine === void 0) continue;
      if (kind === "playerjs" && !hasPlayerjs()) continue;
      const adapter = build(engine);
      if (adapter.list().length > 0) return adapter;
    }
    return null;
  };
  var ADAPTERS = [
    createSiteMenuQualityAdapter,
    createSettingsListQualityAdapter,
    createSourceAdapter,
    createYouTubeAdapter,
    createEngineAdapter
  ];

  // src/content/video/quality.js
  var createQuality = (video, host = null, adapters = ADAPTERS) => {
    let adapter = null;
    let options = [];
    let chosen = null;
    const detect = () => {
      for (const create of adapters) {
        try {
          const candidate = create(video, host);
          if (candidate !== null) return candidate;
        } catch (error) {
          console.warn("Video2Player: a quality adapter threw while probing", error);
        }
      }
      return null;
    };
    const refresh = () => {
      adapter = detect();
      if (adapter === null) {
        options = [];
        chosen = null;
        return options;
      }
      const listed = adapter.list();
      const auto = adapter.hasAuto ? [{ id: AUTO_ID, label: "Auto" }] : [];
      options = listed.length > 0 ? auto.concat(listed) : [];
      if (!options.some((option) => option.id === chosen)) chosen = null;
      return options;
    };
    const describe2 = () => {
      const size = video.videoWidth === 0 ? "" : `${video.videoWidth}×${video.videoHeight} · `;
      if (adapter !== null) {
        const detail = adapter.diagnose ? adapter.diagnose() : "no levels yet";
        return `${size}${adapter.name}: ${detail}`;
      }
      return `${size}set by the site`;
    };
    return {
      refresh,
      describe: describe2,
      getOptions: () => options,
      getEngine: () => adapter === null ? null : adapter.name,
      isSwitchable: () => options.length > 1,
      getCurrent: () => {
        if (chosen !== null) return chosen;
        return adapter === null ? null : adapter.current();
      },
      select: (id) => {
        if (adapter === null) return false;
        const wanted = String(id);
        if (adapter.select(wanted) !== true) return false;
        chosen = wanted;
        return true;
      }
    };
  };

  // src/content/gestures/zones.js
  var ZONE = {
    SEEK: "seek",
    HOLD_LEFT: "holdLeft",
    HOLD_RIGHT: "holdRight",
    DEAD: "dead"
  };
  var SEEK_TOP = 0.72;
  var SEEK_BOTTOM = 0.88;
  var SIDES_TOP = 0.1;
  var LEFT_EDGE = 0.4;
  var RIGHT_EDGE = 0.6;
  var hitTest = (x, y, width, height, band = null) => {
    const seekTop = band ? band.top : SEEK_TOP * height;
    const seekBottom = band ? band.bottom : SEEK_BOTTOM * height;
    if (y >= seekTop && y <= seekBottom) return ZONE.SEEK;
    if (y < SIDES_TOP * height || y > seekTop) return ZONE.DEAD;
    if (x < LEFT_EDGE * width) return ZONE.HOLD_LEFT;
    if (x > RIGHT_EDGE * width) return ZONE.HOLD_RIGHT;
    return ZONE.DEAD;
  };
  var isDragZone = (zone) => zone === ZONE.SEEK;
  var isHoldZone = (zone) => zone === ZONE.HOLD_LEFT || zone === ZONE.HOLD_RIGHT;

  // src/content/gestures/swipe.js
  var VERTICAL_BIAS = 1.5;
  var MIN_TRAVEL_RATIO = 0.12;
  var SWIPE = {
    NEXT: 1,
    PREVIOUS: -1
  };
  var isVerticalMove = (dx, dy) => Math.abs(dy) > Math.abs(dx) * VERTICAL_BIAS;
  var readSwipe = (dy, height) => {
    if (Math.abs(dy) < height * MIN_TRAVEL_RATIO) return null;
    return dy < 0 ? SWIPE.NEXT : SWIPE.PREVIOUS;
  };
  var isFeedShaped = (viewWidth, viewHeight, videoWidth, videoHeight) => viewHeight > viewWidth && videoHeight > videoWidth;

  // src/content/gestures/recognizer.js
  var HOLD_DELAY_MS = 350;
  var MULTI_TAP_WINDOW_MS = 320;
  var SEEK_RUN_MS = 700;
  var MOVE_TOLERANCE_PX = 12;
  var MODE = {
    IDLE: "idle",
    PENDING: "pending",
    DRAG: "drag",
    HOLD: "hold",
    PINCH: "pinch",
    SWIPE: "swipe",
    ABANDONED: "abandoned",
    SCRUB: "scrub"
  };
  var distanceBetween = (first, second) => {
    const dx = first.x - second.x;
    const dy = first.y - second.y;
    return Math.hypot(dx, dy);
  };
  var createRecognizer = (surface, handlers, { canSwipe = () => false, getSeekBand = () => null, canScrub = () => false } = {}) => {
    const pointers = /* @__PURE__ */ new Map();
    let mode = MODE.IDLE;
    let anchor = null;
    let holdTimer = null;
    let tapTimer = null;
    let tapCount = 0;
    let tapZone = ZONE.DEAD;
    let pinchStartDistance = 0;
    let isEnabled = true;
    const emit = (name, detail) => {
      const handler = handlers[name];
      if (handler) handler(detail);
    };
    const localPoint = (event) => {
      const rect = surface.getBoundingClientRect();
      return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        width: rect.width,
        height: rect.height
      };
    };
    const clearHoldTimer = () => {
      if (holdTimer === null) return;
      clearTimeout(holdTimer);
      holdTimer = null;
    };
    const flushTaps = () => {
      tapTimer = null;
      const isSeekRun = isHoldZone(tapZone);
      if (tapCount === 1) emit("tap", { zone: tapZone });
      else if (!isSeekRun) emit("multiTap", { zone: tapZone, count: tapCount });
      tapCount = 0;
    };
    const registerTap = (zone, point) => {
      const isSideRun = tapCount > 0 && isHoldZone(tapZone);
      if (zone === ZONE.DEAD && !isSideRun) {
        emit("tap", { zone });
        return;
      }
      if (tapCount === 0 || zone !== ZONE.DEAD && zone !== tapZone) {
        tapCount = 0;
        tapZone = zone;
      }
      tapCount += 1;
      if (tapTimer !== null) clearTimeout(tapTimer);
      if (tapCount >= 2 && isHoldZone(tapZone)) {
        emit("multiTap", {
          zone: tapZone,
          count: tapCount,
          x: point.x,
          y: point.y
        });
        tapTimer = setTimeout(flushTaps, SEEK_RUN_MS);
        return;
      }
      tapTimer = setTimeout(flushTaps, MULTI_TAP_WINDOW_MS);
    };
    const startPinch = () => {
      clearHoldTimer();
      if (mode === MODE.DRAG) emit("dragEnd", { zone: anchor.zone });
      if (mode === MODE.HOLD) emit("holdEnd", { zone: anchor.zone });
      if (mode === MODE.SCRUB) emit("scrubEnd", { isCancelled: true });
      const points = Array.from(pointers.values());
      pinchStartDistance = distanceBetween(points[0], points[1]);
      mode = MODE.PINCH;
      emit("pinchStart", {});
    };
    const handleDown = (event) => {
      if (!isEnabled) return;
      surface.setPointerCapture(event.pointerId);
      const point = localPoint(event);
      pointers.set(event.pointerId, point);
      if (pointers.size === 2) {
        startPinch();
        return;
      }
      if (pointers.size > 2) return;
      anchor = {
        x: point.x,
        y: point.y,
        lastX: point.x,
        lastY: point.y,
        zone: hitTest(point.x, point.y, point.width, point.height, getSeekBand())
      };
      mode = MODE.PENDING;
      holdTimer = setTimeout(() => {
        holdTimer = null;
        if (mode !== MODE.PENDING || !isHoldZone(anchor.zone)) return;
        mode = MODE.HOLD;
        emit("holdStart", { zone: anchor.zone });
      }, HOLD_DELAY_MS);
    };
    const handlePinchMove = () => {
      const points = Array.from(pointers.values());
      if (points.length < 2) return;
      const spread = distanceBetween(points[0], points[1]);
      if (pinchStartDistance === 0) return;
      emit("pinchMove", { scale: spread / pinchStartDistance });
    };
    const handleMove = (event) => {
      if (!pointers.has(event.pointerId)) return;
      const point = localPoint(event);
      pointers.set(event.pointerId, point);
      if (mode === MODE.PINCH) {
        handlePinchMove();
        return;
      }
      const isSettled = mode === MODE.ABANDONED || mode === MODE.HOLD || mode === MODE.SWIPE;
      if (isSettled) return;
      if (mode === MODE.PENDING) {
        const dx = point.x - anchor.x;
        const dy = point.y - anchor.y;
        if (Math.hypot(dx, dy) < MOVE_TOLERANCE_PX) return;
        clearHoldTimer();
        if (isVerticalMove(dx, dy) && canSwipe()) {
          mode = MODE.SWIPE;
          return;
        }
        if (!isDragZone(anchor.zone)) {
          if (Math.abs(dx) > Math.abs(dy) && canScrub()) {
            mode = MODE.SCRUB;
            emit("scrubStart", {});
          } else {
            mode = MODE.ABANDONED;
            return;
          }
        } else {
          mode = MODE.DRAG;
          emit("dragStart", { zone: anchor.zone, x: anchor.x, y: anchor.y });
        }
      }
      if (mode === MODE.SCRUB) {
        emit("scrubMove", { dx: point.x - anchor.x });
        return;
      }
      if (mode !== MODE.DRAG) return;
      emit("dragMove", {
        zone: anchor.zone,
        dx: point.x - anchor.lastX,
        dy: point.y - anchor.lastY,
        x: point.x,
        y: point.y,
        width: point.width,
        height: point.height
      });
      anchor.lastX = point.x;
      anchor.lastY = point.y;
    };
    const finishSwipe = (event) => {
      const point = localPoint(event);
      const direction = readSwipe(point.y - anchor.y, point.height);
      if (direction !== null) emit("swipe", { direction });
    };
    const handleUp = (event) => {
      if (!pointers.has(event.pointerId)) return;
      pointers.delete(event.pointerId);
      if (mode === MODE.PINCH) {
        if (pointers.size >= 2) return;
        emit("pinchEnd", {});
        mode = pointers.size === 0 ? MODE.IDLE : MODE.ABANDONED;
        return;
      }
      if (pointers.size > 0) return;
      clearHoldTimer();
      if (mode === MODE.DRAG) emit("dragEnd", { zone: anchor.zone });
      else if (mode === MODE.HOLD) emit("holdEnd", { zone: anchor.zone });
      else if (mode === MODE.SWIPE) finishSwipe(event);
      else if (mode === MODE.SCRUB) emit("scrubEnd", { isCancelled: false });
      else if (mode === MODE.PENDING && anchor.zone === ZONE.SEEK && handlers.seekTap) emit("seekTap", { x: anchor.x, y: anchor.y });
      else if (mode === MODE.PENDING) registerTap(anchor.zone, anchor);
      mode = MODE.IDLE;
    };
    const handleCancel = (event) => {
      if (!pointers.has(event.pointerId)) return;
      pointers.delete(event.pointerId);
      clearHoldTimer();
      if (mode === MODE.DRAG) emit("dragEnd", { zone: anchor.zone });
      if (mode === MODE.HOLD) emit("holdEnd", { zone: anchor.zone });
      if (mode === MODE.PINCH && pointers.size < 2) emit("pinchEnd", {});
      if (mode === MODE.SCRUB) {
        emit("scrubEnd", { isCancelled: true });
        mode = MODE.ABANDONED;
      }
      if (pointers.size === 0) mode = MODE.IDLE;
    };
    const blockContextMenu = (event) => event.preventDefault();
    surface.addEventListener("contextmenu", blockContextMenu);
    surface.addEventListener("pointerdown", handleDown);
    surface.addEventListener("pointermove", handleMove);
    surface.addEventListener("pointerup", handleUp);
    surface.addEventListener("pointercancel", handleCancel);
    return {
      setEnabled: (value) => {
        isEnabled = value;
      },
      destroy: () => {
        clearHoldTimer();
        if (tapTimer !== null) clearTimeout(tapTimer);
        surface.removeEventListener("contextmenu", blockContextMenu);
        surface.removeEventListener("pointerdown", handleDown);
        surface.removeEventListener("pointermove", handleMove);
        surface.removeEventListener("pointerup", handleUp);
        surface.removeEventListener("pointercancel", handleCancel);
      }
    };
  };

  // src/lib/time.js
  var SECONDS_PER_MINUTE = 60;
  var SECONDS_PER_HOUR = 3600;
  var PLACEHOLDER = "--:--";
  var isFiniteTime = (seconds) => typeof seconds === "number" && Number.isFinite(seconds);
  var formatClock = (seconds) => {
    if (!isFiniteTime(seconds)) return PLACEHOLDER;
    const total = Math.max(0, Math.floor(seconds));
    const hours = Math.floor(total / SECONDS_PER_HOUR);
    const minutes = Math.floor(total / SECONDS_PER_MINUTE) % SECONDS_PER_MINUTE;
    const secs = String(total % SECONDS_PER_MINUTE).padStart(2, "0");
    if (hours === 0) return `${minutes}:${secs}`;
    return `${hours}:${String(minutes).padStart(2, "0")}:${secs}`;
  };

  // src/content/controls/seekbar.js
  var PREVIEW_INTERVAL_MS = 120;
  var PRECISION_STEPS = [
    { withinPx: 40, factor: 1 },
    { withinPx: 100, factor: 0.5 },
    { withinPx: 180, factor: 0.25 },
    { withinPx: Infinity, factor: 0.1 }
  ];
  var precisionFor = (distancePx) => {
    for (const step of PRECISION_STEPS) {
      if (distancePx <= step.withinPx) return step;
    }
    return PRECISION_STEPS[PRECISION_STEPS.length - 1];
  };
  var createSeekBar = (video, seek, onTotalClick = null) => {
    const elapsed = el("span", { class: "time", text: "0:00" });
    const totalLabel = el("button", { class: "time time-total", type: "button", title: "Total or remaining time", text: "--:--" });
    let isRemaining = false;
    totalLabel.addEventListener("click", () => onTotalClick?.());
    const fill = el("div", { class: "seek-fill" });
    const marks = el("div", { class: "seek-marks" });
    const zones = el("div", { class: "seek-zones" });
    const track = el("div", { class: "seek-track" }, [fill, zones, marks]);
    const headTime = el("span", { class: "seek-time", text: "0:00" });
    const thumb = el("div", { class: "seek-thumb" });
    const area = el("div", { class: "seek-area" }, [track, thumb, headTime]);
    const chapterLabel = el("div", { class: "chapter" });
    const root = el("div", { class: "seekbar" }, [
      chapterLabel,
      el("div", { class: "seek-row" }, [elapsed, area, totalLabel])
    ]);
    let isScrubbing = false;
    let scrubTime = 0;
    let lastPreviewAt = 0;
    let chapters = [];
    let arePlaced = false;
    let spans = [];
    const duration = () => Number.isFinite(video.duration) ? video.duration : 0;
    const placeMarks = () => {
      const total = duration();
      if (arePlaced || chapters.length === 0 || total === 0) return;
      const dividers = chapters.filter((chapter) => chapter.start > 0 && chapter.start < total).map((chapter) => {
        const mark = el("span", { class: "seek-mark" });
        mark.style.left = `${chapter.start / total * 100}%`;
        return mark;
      });
      marks.replaceChildren(...dividers);
      arePlaced = true;
    };
    const placeZones = () => {
      const total = duration();
      if (total === 0) return;
      const drawn = spans.map((span) => {
        const zone = el("span", { class: "seek-zone" });
        zone.style.left = `${span.start / total * 100}%`;
        zone.style.width = `${(span.end - span.start) / total * 100}%`;
        return zone;
      });
      zones.replaceChildren(...drawn);
    };
    const showChapter = (time) => {
      if (chapters.length === 0) return;
      const chapter = chapterAt(chapters, time);
      const title = chapter === null ? "" : chapter.title;
      if (chapterLabel.textContent === title) return;
      chapterLabel.textContent = title;
      chapterLabel.classList.toggle("is-visible", title !== "");
    };
    const paint = (time) => {
      const total = duration();
      placeMarks();
      showChapter(time);
      const ratio = total > 0 ? Math.min(1, Math.max(0, time / total)) : 0;
      fill.style.transform = `scaleX(${ratio})`;
      area.style.setProperty("--progress", `${ratio * 100}%`);
      headTime.textContent = formatClock(time);
      const hasTotal = Number.isFinite(video.duration) && total > 0;
      totalLabel.textContent = isRemaining && hasTotal ? `-${formatClock(Math.max(0, total - time))}` : formatClock(video.duration);
      if (!isScrubbing) elapsed.textContent = formatClock(time);
    };
    const sync = () => {
      if (isScrubbing) return;
      paint(video.currentTime);
    };
    const timeAtClientX = (clientX) => {
      const total = duration();
      const rect = track.getBoundingClientRect();
      if (total === 0 || rect.width === 0) return null;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      return ratio * total;
    };
    const isOverTrack = (clientX, reachPx) => {
      const rect = track.getBoundingClientRect();
      return rect.width > 0 && clientX >= rect.left - reachPx && clientX <= rect.right + reachPx;
    };
    const previewAt = (time) => {
      scrubTime = time;
      paint(scrubTime);
      const now = performance.now();
      if (now - lastPreviewAt < PREVIEW_INTERVAL_MS) return;
      lastPreviewAt = now;
      seek(scrubTime, false);
    };
    const start2 = (clientX = null) => {
      scrubTime = video.currentTime;
      lastPreviewAt = 0;
      elapsed.textContent = formatClock(scrubTime);
      isScrubbing = true;
      root.classList.add("is-scrubbing");
      const time = clientX === null ? null : timeAtClientX(clientX);
      if (time !== null) previewAt(time);
    };
    const barCenter = (fallback) => {
      const rect = track.getBoundingClientRect();
      if (rect.height === 0) return fallback;
      return rect.top + rect.height / 2;
    };
    const move = ({ clientX }) => {
      const time = timeAtClientX(clientX);
      if (time !== null) previewAt(time);
    };
    const end = () => {
      if (!isScrubbing) return;
      isScrubbing = false;
      root.classList.remove("is-scrubbing");
      if (duration() > 0) seek(scrubTime);
      paint(scrubTime);
    };
    video.addEventListener("timeupdate", sync);
    video.addEventListener("durationchange", sync);
    video.addEventListener("durationchange", placeZones);
    video.addEventListener("seeked", sync);
    sync();
    return {
      root,
      track,
      start: start2,
      move,
      end,
      timeAtClientX,
      isOverTrack,
      setRemaining: (value) => {
        isRemaining = value;
        paint(isScrubbing ? scrubTime : video.currentTime);
      },
      setZones: (list) => {
        spans = list;
        placeZones();
      },
      setChapters: (list) => {
        chapters = list;
        arePlaced = false;
        placeMarks();
        showChapter(video.currentTime);
      },
      destroy: () => {
        video.removeEventListener("timeupdate", sync);
        video.removeEventListener("durationchange", sync);
        video.removeEventListener("durationchange", placeZones);
        video.removeEventListener("seeked", sync);
      }
    };
  };

  // src/content/video/seek.js
  var createSeeker = (video, host) => {
    const isSiteSeekable = isFunction(host, "seekTo");
    return (seconds, isFinal = true) => {
      const limit = Number.isFinite(video.duration) ? video.duration : seconds;
      const time = Math.min(limit, Math.max(0, seconds));
      if (isSiteSeekable) call(host, "seekTo", time, isFinal);
      else video.currentTime = time;
      return time;
    };
  };

  // src/content/controls/skipfeedback.js
  var LINGER_MS = 700;
  var ARROW_COUNT = 3;
  var ARROW_PATH = "M7 5 17 12 7 19z";
  var buildArrow = () => el("svg", { class: "skip-arrow", viewBox: "0 0 24 24" }, [
    el("path", { d: ARROW_PATH })
  ]);
  var buildSide = (side) => {
    const ripple = el("span", { class: "skip-ripple" });
    const arrows = el(
      "span",
      { class: "skip-arrows" },
      Array.from({ length: ARROW_COUNT }, buildArrow)
    );
    const label = el("span", { class: "skip-label" });
    const root = el("div", { class: `skip-feedback is-${side}` }, [
      ripple,
      el("div", { class: "skip-content" }, [arrows, label])
    ]);
    return { root, ripple, label, total: 0, timer: null };
  };
  var createSkipFeedback = () => {
    const sides = { back: buildSide("back"), forward: buildSide("forward") };
    const hide = (side) => {
      if (side.timer !== null) clearTimeout(side.timer);
      side.timer = null;
      side.total = 0;
      side.root.classList.remove("is-visible");
    };
    const ripple = (side, x, y) => {
      const { ripple: wave, root } = side;
      wave.style.left = `${x - root.offsetLeft}px`;
      wave.style.top = `${y - root.offsetTop}px`;
      wave.classList.remove("is-rippling");
      void wave.offsetWidth;
      wave.classList.add("is-rippling");
    };
    const show = (seconds, x, y) => {
      const isForward = seconds > 0;
      const side = isForward ? sides.forward : sides.back;
      hide(isForward ? sides.back : sides.forward);
      side.total += Math.abs(seconds);
      side.label.textContent = `${side.total} seconds`;
      side.root.classList.add("is-visible");
      ripple(side, x, y);
      if (side.timer !== null) clearTimeout(side.timer);
      side.timer = setTimeout(() => hide(side), LINGER_MS);
    };
    return {
      roots: [sides.back.root, sides.forward.root],
      show,
      destroy: () => {
        hide(sides.back);
        hide(sides.forward);
      }
    };
  };

  // src/content/controls/introskip.js
  var HIDE_BEFORE_END_S = 1.5;
  var LAND_EARLY_S = 0.2;
  var createIntroSkip = (video, seek) => {
    const label = el("span", { text: "Skip intro" });
    let site = null;
    const button = el("button", { class: "intro-skip", type: "button" }, [
      label,
      el("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
        el("path", { d: "M5 6l6 6-6 6M13 6l6 6-6 6" })
      ])
    ]);
    let span = null;
    const update = () => {
      const time = video.currentTime;
      const isOn = site !== null || span !== null && time >= span.start - 1 && time < span.end - HIDE_BEFORE_END_S;
      button.classList.toggle("is-visible", isOn);
    };
    button.addEventListener("click", () => {
      if (site !== null) {
        const target = site.node;
        for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
          target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
        }
        target.click();
        button.classList.remove("is-visible");
        return;
      }
      if (span === null) return;
      seek(span.end - LAND_EARLY_S);
      button.classList.remove("is-visible");
    });
    video.addEventListener("timeupdate", update);
    video.addEventListener("seeked", update);
    return {
      root: button,
      show: (next) => {
        span = next;
        update();
      },
      setSite: (next) => {
        const wasNode = site?.node ?? null;
        site = next;
        const text = next === null ? "Skip intro" : next.label;
        if (label.textContent !== text) label.textContent = text;
        if (wasNode !== (next?.node ?? null)) update();
      },
      destroy: () => {
        video.removeEventListener("timeupdate", update);
        video.removeEventListener("seeked", update);
      }
    };
  };

  // src/content/controls/siteskip.js
  var SITE_SKIP_POLL_MS = 600;
  var SITE_SKIP_TEXT = /^(пропустить|пропустити|skip)/i;
  var SITE_SKIP_WORD = /пропуст|skip/i;
  var isShown = (node) => {
    let current = node;
    for (let depth = 0; current !== null && depth < 6; depth++) {
      const style = getComputedStyle(current);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) < 0.05) return false;
      current = current.parentElement;
    }
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  var VIDEO_ANCHORS = /* @__PURE__ */ new WeakMap();
  var SITE_NEXT = /(^|[^a-z])next([^a-z]|$)|следующ|наступн|далее/i;
  var SITE_PREV = /(^|[^a-z])prev(ious)?([^a-z]|$)|предыдущ|попередн/i;
  var SITE_STEP_EXCLUDE = /autoplay|автовоспр|paginat|page|страниц|slide|слайд|carousel|swiper|month|месяц|year/i;
  var SITE_STEP_NODES = 'button, [role="button"], [data-plyr], [data-allplay]';
  var SITE_STEP_DEPTH = 4;
  var stepLabel = (node) => {
    const parts = ["aria-label", "title", "data-plyr", "data-allplay", "data-action"].map((name) => node.getAttribute(name) ?? "");
    parts.push(String(node.className?.baseVal ?? node.className ?? ""));
    const text = (node.textContent ?? "").trim().replace(/\s+/g, " ");
    if (text.length <= 30) parts.push(text);
    return parts.join(" ");
  };
  var OFF_CLASS = /(^|\s)(hidden|is-hidden|disabled|is-disabled|d-none)(\s|$)/i;
  var isOffControl = (node) => {
    if (node.disabled || node.closest("[hidden]") !== null) return true;
    if (node.getAttribute("aria-disabled") === "true") return true;
    if (OFF_CLASS.test(String(node.className?.baseVal ?? node.className ?? ""))) return true;
    try {
      return getComputedStyle(node).display === "none";
    } catch {
      return false;
    }
  };
  var findStepNear = (start, direction, exclude = null, maxDepth = SITE_STEP_DEPTH) => {
    const pattern = direction > 0 ? SITE_NEXT : SITE_PREV;
    let scope = start;
    for (let depth = 0; scope !== null && scope !== document.documentElement && depth < maxDepth; depth++) {
      for (const node of scope.querySelectorAll(SITE_STEP_NODES)) {
        if (exclude !== null && exclude.contains(node)) continue;
        if (isOffControl(node)) continue;
        const label = stepLabel(node);
        if (pattern.test(label) && !SITE_STEP_EXCLUDE.test(label)) return node;
      }
      scope = scope.parentElement;
    }
    return null;
  };
  var findSiteStep = (direction, stage, video) => findStepNear(VIDEO_ANCHORS.get(video)?.parentElement ?? null, direction, stage);

  // src/content/framebridge.js
  var BRIDGE_KEY = "irisStepBridge";
  var FRAME_STEP_DEPTH = 7;
  var PARENT_FRESH_MS = 3e3;
  var parentSteps = { prev: false, next: false, at: 0 };
  var isFramed = () => {
    try {
      return window.parent !== window;
    } catch {
      return false;
    }
  };
  var askParent = (type, direction = 0) => {
    if (!isFramed()) return;
    try {
      window.parent.postMessage({ [BRIDGE_KEY]: 1, type, direction }, "*");
    } catch {
    }
  };
  var parentCanStep = (direction) => performance.now() - parentSteps.at < PARENT_FRESH_MS && (direction > 0 ? parentSteps.next : parentSteps.prev);
  var frameElementFor = (source) => Array.from(document.querySelectorAll("iframe, frame")).find((frame) => {
    try {
      return frame.contentWindow === source;
    } catch {
      return false;
    }
  }) ?? null;
  var readBridgeMessage = (data) => {
    try {
      if (data === null || typeof data !== "object" || data[BRIDGE_KEY] !== 1) return null;
      return {
        type: String(data.type),
        direction: Number(data.direction),
        prev: data.prev === true,
        next: data.next === true,
        nonce: String(data.nonce ?? ""),
        count: Math.max(0, Number(data.count) || 0),
        wait: Math.max(0, Number(data.wait) || 0)
      };
    } catch {
      return null;
    }
  };
  var FRAME_COUNT_WAIT_MS = 700;
  var FRAME_COUNT_MIN_WAIT_MS = 60;
  var countOwnVideos = () => Array.from(collectVideos()).filter((video) => {
    if (hasAdAncestor(video)) return false;
    return isPlayable(video) || video.closest("[data-video2player-stage]") !== null;
  }).length;
  var countWithFrames = (wait) => new Promise((resolve) => {
    let total = countOwnVideos();
    const frames = Array.from(document.querySelectorAll("iframe, frame")).map((frame) => {
      try {
        return frame.contentWindow;
      } catch {
        return null;
      }
    }).filter((frame) => frame !== null);
    if (frames.length === 0 || wait < FRAME_COUNT_MIN_WAIT_MS) {
      resolve(total);
      return;
    }
    const nonce = Math.random().toString(36).slice(2);
    const pending = new Set(frames);
    let timer = 0;
    const finish = () => {
      window.removeEventListener("message", handleReply);
      clearTimeout(timer);
      resolve(total);
    };
    const handleReply = (event) => {
      const message = readBridgeMessage(event.data);
      if (message === null || message.type !== "count-reply" || message.nonce !== nonce || !pending.has(event.source)) return;
      pending.delete(event.source);
      total += message.count;
      if (pending.size === 0) finish();
    };
    window.addEventListener("message", handleReply);
    timer = setTimeout(finish, wait);
    for (const frame of frames) {
      try {
        frame.postMessage({ [BRIDGE_KEY]: 1, type: "count", nonce, wait: Math.floor(wait * 0.6) }, "*");
      } catch {
        pending.delete(frame);
      }
    }
    if (pending.size === 0) finish();
  });
  var listenStepBridge = () => {
    window.addEventListener("message", (event) => {
      const message = readBridgeMessage(event.data);
      if (message === null || message.type === "count-reply") return;
      if (message.type === "count") {
        if (event.source !== window.parent) return;
        const source = event.source;
        countWithFrames(message.wait).then((count) => {
          try {
            source.postMessage({ [BRIDGE_KEY]: 1, type: "count-reply", nonce: message.nonce, count }, "*");
          } catch {
          }
        });
        return;
      }
      if (message.type === "state") {
        if (event.source === window.parent) parentSteps = { prev: message.prev, next: message.next, at: performance.now() };
        return;
      }
      const frame = frameElementFor(event.source);
      if (frame === null) return;
      const start = frame.parentElement;
      if (message.type === "query") {
        event.source.postMessage({
          [BRIDGE_KEY]: 1,
          type: "state",
          prev: findStepNear(start, -1, null, FRAME_STEP_DEPTH) !== null,
          next: findStepNear(start, 1, null, FRAME_STEP_DEPTH) !== null
        }, "*");
        return;
      }
      if (message.type === "press" && (message.direction === 1 || message.direction === -1)) {
        findStepNear(start, message.direction, null, FRAME_STEP_DEPTH)?.click();
      }
    });
  };
  var SITE_SKIP_IGNORE = /навигац|навігац|navigation|содержим|вміст|content|меню|menu/i;
  var SITE_SKIP_DEPTH = 6;
  var isOnScreen = (node) => {
    const rect = node.getBoundingClientRect();
    return rect.right > 0 && rect.bottom > 0 && rect.left < window.innerWidth && rect.top < window.innerHeight;
  };
  var skipScopes = (video) => {
    const scopes = [];
    let scope = video ? VIDEO_ANCHORS.get(video)?.parentElement ?? null : null;
    for (let depth = 0; scope !== null && scope !== document.documentElement && depth < SITE_SKIP_DEPTH; depth++) {
      scopes.push(scope);
      scope = scope.parentElement;
    }
    return scopes.length > 0 ? scopes : [document];
  };
  var findSiteSkip = (stage, video = null) => {
    const seen = /* @__PURE__ */ new Set();
    for (const scope of skipScopes(video)) {
      for (const node of scope.querySelectorAll('[class*="skip" i], button, [role="button"]')) {
        if (seen.has(node)) continue;
        seen.add(node);
        if (stage.contains(node)) continue;
        const label = (node.textContent ?? "").trim().replace(/\s+/g, " ");
        if (label === "" || label.length > 40 || SITE_SKIP_IGNORE.test(label)) continue;
        const isSkip = SITE_SKIP_TEXT.test(label) || /skip/i.test(String(node.className)) && SITE_SKIP_WORD.test(label);
        if (!isSkip || !isShown(node) || !isOnScreen(node)) continue;
        return { node, label };
      }
    }
    return null;
  };

  // src/lib/introprint.js
  var STEP_S = 0.2;
  var BANDS = 33;
  var LOW_HZ = 250;
  var HIGH_HZ = 4e3;
  var LEVEL_CENTRE_DB = -70;
  var LEVEL_STEPS_PER_DB = 2;
  var QUANT = 127;
  var LEARN_WINDOW_CELLS = 30;
  var RECOGNISE_WINDOW_CELLS = 20;
  var MATCH_SCORE = 0.6;
  var LEARN_CHECKS = 3;
  var RECOGNISE_CHECKS = 5;
  var RECOGNISE_EVERY_CELLS = 2;
  var LAG_TOLERANCE_CELLS = 2;
  var LEARN_EVERY_CELLS = 5;
  var QUICK_WINDOW_CELLS = 5;
  var QUICK_SPAN_CELLS = 15;
  var QUICK_SCORE = 0.7;
  var QUICK_CHECKS = 2;
  var CONFIRM_WITHIN_CELLS = 40;
  var MIDWAY_WINDOW_CELLS = 15;
  var MIDWAY_SCORE = 0.65;
  var MIDWAY_EVERY_CELLS = 2;
  var TIE_SCORE = 0.05;
  var EDGE_SCORE = 0.3;
  var EDGE_SMOOTH_CELLS = 5;
  var CELL_SCORE = 0.6;
  var MIN_INTRO_CELLS = Math.round(30 / STEP_S);
  var MAX_INTRO_CELLS = Math.round(150 / STEP_S);
  var RECORD_CELLS = Math.round(600 / STEP_S);
  var MAX_FILLED_GAP_CELLS = 3;
  var bandEdges = (sampleRate, fftSize) => {
    const hzPerBin = sampleRate / fftSize;
    const edges = [];
    for (let band = 0; band <= BANDS; band++) {
      const hz = LOW_HZ * (HIGH_HZ / LOW_HZ) ** (band / BANDS);
      edges.push(Math.round(hz / hzPerBin));
    }
    return edges;
  };
  var bandsFromSpectrum = (decibels, edges) => {
    const bands = new Float32Array(BANDS);
    for (let band = 0; band < BANDS; band++) {
      const from = edges[band];
      const to = Math.max(from + 1, edges[band + 1]);
      let power = 0;
      for (let bin = from; bin < to; bin++) power += 10 ** (decibels[bin] / 10);
      bands[band] = 10 * Math.log10(power / (to - from) + 1e-12);
    }
    return bands;
  };
  var toLevel = (decibels) => {
    const steps = (decibels - LEVEL_CENTRE_DB) * LEVEL_STEPS_PER_DB;
    return Math.max(-128, Math.min(127, Math.round(steps)));
  };
  var createCellBuilder = (onCell) => {
    const sum = new Float64Array(BANDS);
    let cell = -1;
    let count = 0;
    let emitted = -1;
    let previous = null;
    const flush = () => {
      if (count === 0) return;
      const levels = new Int8Array(BANDS);
      for (let m = 0; m < BANDS; m++) levels[m] = toLevel(sum[m] / count);
      const gap = cell - emitted;
      if (previous !== null && gap > 1 && gap <= MAX_FILLED_GAP_CELLS) {
        for (let index = emitted + 1; index < cell; index++) {
          onCell(index, previous);
        }
      }
      onCell(cell, levels);
      emitted = cell;
      previous = levels;
    };
    return {
      push: (seconds, bands) => {
        const index = Math.floor(seconds / STEP_S);
        if (index !== cell) {
          flush();
          sum.fill(0);
          count = 0;
          cell = index;
        }
        for (let m = 0; m < BANDS; m++) sum[m] += bands[m];
        count += 1;
      },
      reset: () => {
        sum.fill(0);
        count = 0;
        cell = -1;
        emitted = -1;
        previous = null;
      }
    };
  };
  var createRecording = (length) => ({
    cells: new Int8Array(length * BANDS),
    heard: new Uint8Array(length),
    length
  });
  var writeCell = (recording, index, levels) => {
    if (index < 0 || index >= recording.length) return;
    recording.cells.set(levels, index * BANDS);
    recording.heard[index] = 1;
  };
  var copyRange = (recording, from, to) => {
    const copy = createRecording(to - from);
    copy.cells.set(recording.cells.subarray(from * BANDS, to * BANDS));
    copy.heard.set(recording.heard.subarray(from, to));
    return copy;
  };
  var averageOf = (recording) => {
    const mean = new Float64Array(BANDS);
    let count = 0;
    for (let index = 0; index < recording.length; index++) {
      if (!recording.heard[index]) continue;
      count += 1;
      const at = index * BANDS;
      for (let m = 0; m < BANDS; m++) mean[m] += recording.cells[at + m];
    }
    return mean.map((value) => count === 0 ? 0 : value / count);
  };
  var shapeInto = (target, at, levels, from, mean) => {
    let centre = 0;
    for (let m = 0; m < BANDS; m++) centre += levels[from + m] - mean[m];
    centre /= BANDS;
    let norm = 0;
    const shaped = new Float64Array(BANDS);
    for (let m = 0; m < BANDS; m++) {
      shaped[m] = levels[from + m] - mean[m] - centre;
      norm += shaped[m] * shaped[m];
    }
    norm = Math.sqrt(norm) || 1;
    for (let m = 0; m < BANDS; m++) {
      target[at + m] = Math.round(shaped[m] / norm * QUANT);
    }
  };
  var prepare = (recording, live) => {
    const mean = averageOf(recording);
    const shaped = new Int8Array(recording.cells.length);
    for (let index = 0; index < recording.length; index++) {
      if (!recording.heard[index]) continue;
      shapeInto(shaped, index * BANDS, recording.cells, index * BANDS, mean);
    }
    const liveShaped = new Int8Array(live.cells.length);
    const liveDone = new Uint8Array(live.length);
    return {
      recording,
      shaped,
      liveShaped,
      liveCell: (index) => {
        if (liveDone[index]) return;
        shapeInto(liveShaped, index * BANDS, live.cells, index * BANDS, mean);
        liveDone[index] = 1;
      },
      // A cell written again after a seek back has to be shaped again.
      forget: (index) => {
        liveDone[index] = 0;
      }
    };
  };
  var dot = (a, aIndex, b, bIndex) => {
    let total = 0;
    const aStart = aIndex * BANDS;
    const bStart = bIndex * BANDS;
    for (let m = 0; m < BANDS; m++) total += a[aStart + m] * b[bStart + m];
    return total / (QUANT * QUANT);
  };
  var isHeard = (recording, from, length) => {
    for (let index = from; index < from + length; index++) {
      if (!recording.heard[index]) return false;
    }
    return true;
  };
  var windowScore = (reference, liveStart, at, window2) => {
    let total = 0;
    for (let k = 0; k < window2; k++) {
      total += dot(reference.liveShaped, liveStart + k, reference.shaped, at + k);
    }
    return total / window2;
  };
  var findBest = (live, liveEnd, reference, window2, span) => {
    const liveStart = liveEnd - window2;
    const none = { score: -1, at: -1 };
    if (liveStart < 0 || !isHeard(live, liveStart, window2)) return none;
    for (let k = liveStart; k < liveEnd; k++) reference.liveCell(k);
    const { recording } = reference;
    const last = Math.min(span, recording.length - window2);
    if (last < 0) return none;
    const scores = new Float32Array(last + 1).fill(-1);
    let best = none;
    for (let at = 0; at <= last; at++) {
      if (!recording.heard[at] || !recording.heard[at + window2 - 1]) continue;
      scores[at] = windowScore(reference, liveStart, at, window2);
      if (scores[at] > best.score) best = { score: scores[at], at };
    }
    for (let at = last; at > best.at; at--) {
      const isClose = scores[at] >= best.score - TIE_SCORE;
      if (isClose && liveStart - at >= -LAG_TOLERANCE_CELLS) {
        return { score: scores[at], at };
      }
    }
    return best;
  };
  var createAgreement = (count, bar) => {
    let checks = [];
    return {
      add: (score, lag) => {
        const isPossible = lag >= -LAG_TOLERANCE_CELLS;
        const check = { score: isPossible ? score : -1, lag };
        checks = [...checks, check].slice(-count);
        if (checks.length < count) return null;
        if (checks.some((check2) => check2.score < bar)) return null;
        const lags = checks.map((check2) => check2.lag);
        const spread = Math.max(...lags) - Math.min(...lags);
        return spread <= LAG_TOLERANCE_CELLS ? lags.at(-1) : null;
      },
      clear: () => {
        checks = [];
      }
    };
  };
  var agreementAt = (live, reference, liveIndex, lag, cells) => {
    let total = 0;
    for (let k = 0; k < cells; k++) {
      const at = liveIndex - k;
      const other = at - lag;
      if (at < 0 || other < 0 || other >= reference.recording.length) return -1;
      if (!live.heard[at] || !reference.recording.heard[other]) return -1;
      reference.liveCell(at);
      total += dot(reference.liveShaped, at, reference.shaped, other);
    }
    return total / cells;
  };
  var createIntroTracker = ({ intros, previous }) => {
    const live = createRecording(RECORD_CELLS + MAX_INTRO_CELLS);
    const known = intros.map((recording) => ({
      ...prepare(recording, live),
      agreement: createAgreement(RECOGNISE_CHECKS, MATCH_SCORE),
      quick: createAgreement(QUICK_CHECKS, QUICK_SCORE),
      midway: createAgreement(QUICK_CHECKS, MIDWAY_SCORE)
    }));
    const earlier = previous.map((recording) => ({
      ...prepare(recording, live),
      agreement: createAgreement(LEARN_CHECKS, MATCH_SCORE)
    }));
    const references = [...known, ...earlier];
    let found = null;
    let likely = null;
    let learning = null;
    let isRewatch = false;
    let lastCell = -1;
    let confirmations = 0;
    const span = (entry, lag) => ({
      start: lag,
      end: lag + entry.recording.length,
      recording: entry.recording
    });
    const offer = (index, entry, lag) => {
      likely = {
        kind: "likely",
        ...span(entry, lag),
        entry,
        lag,
        deadline: index + CONFIRM_WITHIN_CELLS
      };
      confirmations = 0;
      return likely;
    };
    const look = (index, entry, agreement, window2, reach) => {
      const best = findBest(live, index + 1, entry, window2, reach);
      return agreement.add(best.score, index + 1 - window2 - best.at);
    };
    const glimpse = (index) => {
      const isMidwayTurn = index % MIDWAY_EVERY_CELLS === 0;
      for (const entry of known) {
        const start2 = look(
          index,
          entry,
          entry.quick,
          QUICK_WINDOW_CELLS,
          QUICK_SPAN_CELLS
        );
        if (start2 !== null) return offer(index, entry, start2);
        if (!isMidwayTurn) continue;
        const midway = look(
          index,
          entry,
          entry.midway,
          MIDWAY_WINDOW_CELLS,
          entry.recording.length
        );
        if (midway !== null) return offer(index, entry, midway);
      }
      return null;
    };
    const confirm = (index) => {
      const { entry, lag } = likely;
      const score = agreementAt(live, entry, index, lag, RECOGNISE_WINDOW_CELLS);
      confirmations = score >= MATCH_SCORE ? confirmations + 1 : 0;
      if (confirmations < RECOGNISE_CHECKS * RECOGNISE_EVERY_CELLS) return null;
      found = { kind: "known", ...span(entry, lag) };
      likely = null;
      return found;
    };
    const recognise = (index) => {
      for (const entry of known) {
        const best = findBest(
          live,
          index + 1,
          entry,
          RECOGNISE_WINDOW_CELLS,
          entry.recording.length
        );
        const lag = entry.agreement.add(
          best.score,
          index + 1 - RECOGNISE_WINDOW_CELLS - best.at
        );
        if (lag === null) continue;
        found = { kind: "known", ...span(entry, lag) };
        return found;
      }
      return null;
    };
    const startLearning = (index, entry, lag) => {
      let start2 = index + 1 - LEARN_WINDOW_CELLS;
      while (agreementAt(live, entry, start2 - 1, lag, EDGE_SMOOTH_CELLS) >= EDGE_SCORE) {
        start2 -= 1;
      }
      learning = {
        entry,
        lag,
        start: Math.max(0, start2 - EDGE_SMOOTH_CELLS + 1)
      };
    };
    const followLearning = (index) => {
      const { start: start2, lag, entry } = learning;
      if (index - start2 > MAX_INTRO_CELLS) {
        isRewatch = true;
        learning = null;
        return null;
      }
      const score = agreementAt(live, entry, index, lag, EDGE_SMOOTH_CELLS);
      if (score >= EDGE_SCORE) return null;
      let end = index;
      while (end > start2 && agreementAt(live, entry, end - 1, lag, 1) < CELL_SCORE) {
        end -= 1;
      }
      learning = null;
      if (end - start2 < MIN_INTRO_CELLS) return null;
      const intro = copyRange(live, start2, end);
      intro.heard.fill(1);
      found = { kind: "learned", start: start2, end, recording: intro };
      return found;
    };
    const tryLearning = (index) => {
      if (index >= RECORD_CELLS) return;
      for (const entry of earlier) {
        const best = findBest(
          live,
          index + 1,
          entry,
          LEARN_WINDOW_CELLS,
          entry.recording.length
        );
        const lag = entry.agreement.add(
          best.score,
          index + 1 - LEARN_WINDOW_CELLS - best.at
        );
        if (lag === null) continue;
        startLearning(index, entry, lag);
        return;
      }
    };
    const step = (index) => {
      if (found !== null || isRewatch) return null;
      if (learning !== null) return followLearning(index);
      if (likely !== null) {
        const confirmed = confirm(index);
        if (confirmed !== null) return confirmed;
        if (index <= likely.deadline) return null;
        likely = null;
        return { kind: "dismissed" };
      }
      const hint = glimpse(index);
      if (hint !== null) return hint;
      if (index % RECOGNISE_EVERY_CELLS === 0) {
        const hit = recognise(index);
        if (hit !== null) return hit;
      }
      if (index % LEARN_EVERY_CELLS === 0) tryLearning(index);
      return null;
    };
    return {
      push: (index, levels) => {
        writeCell(live, index, levels);
        for (const entry of references) entry.forget(index);
        const isJump = index !== lastCell + 1;
        lastCell = index;
        if (isJump) {
          for (const entry of references) entry.agreement.clear();
          for (const entry of known) {
            entry.quick.clear();
            entry.midway.clear();
          }
          learning = null;
          if (likely !== null) {
            found = { kind: "known", ...span(likely.entry, likely.lag) };
            likely = null;
          }
        }
        return step(index);
      },
      getFound: () => found,
      // What this episode leaves for the next one to learn from: the start of it,
      // unless it turned out to be an episode heard before.
      getRecording: () => isRewatch ? null : copyRange(live, 0, RECORD_CELLS)
    };
  };

  // src/lib/introstore.js
  var STORAGE_KEY2 = "video2playerIntros";
  var VERSION = 2;
  var MAX_INTROS = 12;
  var MAX_PREVIOUS = 2;
  var CHUNK = 32768;
  var toBase64 = (bytes) => {
    let binary = "";
    for (let start2 = 0; start2 < bytes.length; start2 += CHUNK) {
      binary += String.fromCharCode(...bytes.subarray(start2, start2 + CHUNK));
    }
    return btoa(binary);
  };
  var fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  var packCells = ({ cells }) => toBase64(new Uint8Array(cells.buffer, cells.byteOffset, cells.byteLength));
  var MIN_HEARD_CELLS = 300;
  var countHeard = (recording) => recording.heard.reduce((total, flag) => total + flag, 0);
  var unpack = (entry) => {
    const recording = createRecording(entry.length);
    const cells = fromBase64(entry.cells);
    if (cells.length !== entry.length * BANDS) return null;
    recording.cells.set(new Int8Array(cells.buffer));
    if (entry.heard === void 0) recording.heard.fill(1);
    else recording.heard.set(fromBase64(entry.heard));
    return { ...recording, id: entry.id, seenAt: entry.seenAt };
  };
  var empty = () => ({ version: VERSION, nextId: 1, intros: [], previous: [] });
  var readRaw = async () => {
    try {
      const stored = await browser.storage.local.get(STORAGE_KEY2);
      const raw = stored[STORAGE_KEY2];
      if (raw?.version !== VERSION) return empty();
      return raw;
    } catch (error) {
      console.error("Video2Player: could not read learned intros", error);
      return empty();
    }
  };
  var readIntroStore = async () => {
    const raw = await readRaw();
    const decode = (list) => list.map(unpack).filter((entry) => entry !== null);
    try {
      return { intros: decode(raw.intros), previous: decode(raw.previous) };
    } catch (error) {
      console.error("Video2Player: learned intros are unreadable", error);
      return { intros: [], previous: [] };
    }
  };
  var writeEpisode = async ({ found, recording }) => {
    const raw = await readRaw();
    const now = Date.now();
    let { intros } = raw;
    let { nextId } = raw;
    if (found?.kind === "learned") {
      const entry = {
        id: nextId,
        length: found.recording.length,
        cells: packCells(found.recording),
        seenAt: now
      };
      nextId += 1;
      intros = [entry, ...intros];
    } else if (found?.kind === "known") {
      intros = intros.map(
        (entry) => entry.id === found.recording.id ? { ...entry, seenAt: now } : entry
      );
    }
    intros = intros.toSorted((first, second) => second.seenAt - first.seenAt).slice(0, MAX_INTROS);
    let { previous } = raw;
    if (recording !== null && countHeard(recording) >= MIN_HEARD_CELLS) {
      const entry = {
        id: nextId,
        length: recording.length,
        cells: packCells(recording),
        heard: toBase64(recording.heard),
        seenAt: now
      };
      nextId += 1;
      previous = [entry, ...previous].slice(0, MAX_PREVIOUS);
    }
    const next = { version: VERSION, nextId, intros, previous };
    try {
      await browser.storage.local.set({ [STORAGE_KEY2]: next });
    } catch (error) {
      console.error("Video2Player: could not save learned intros", error);
    }
  };
  var pending = Promise.resolve();
  var saveEpisode = (episode) => {
    pending = pending.then(() => writeEpisode(episode));
    return pending;
  };

  // src/content/video/introwatch.js
  var FFT_SIZE = 8192;
  var SAMPLE_MS = 100;
  var MIN_EPISODE_S = 600;
  var graphs = /* @__PURE__ */ new WeakMap();
  var originOf = (url) => {
    try {
      return new URL(url, location.href).origin;
    } catch {
      return null;
    }
  };
  var canListen = (video) => {
    const source = video.currentSrc;
    if (source === "" || video.srcObject) return false;
    if (source.startsWith("blob:")) {
      return originOf(source.slice("blob:".length)) === location.origin;
    }
    if (video.crossOrigin !== null) return true;
    return originOf(source) === location.origin;
  };
  var connect = (video) => {
    if (graphs.has(video)) return graphs.get(video);
    let graph = null;
    try {
      const context = new AudioContext();
      const source = context.createMediaElementSource(video);
      const analyser = context.createAnalyser();
      analyser.fftSize = FFT_SIZE;
      analyser.smoothingTimeConstant = 0;
      source.connect(context.destination);
      source.connect(analyser);
      graph = { context, analyser };
    } catch (error) {
      console.warn("Video2Player: cannot listen to this video", error);
    }
    graphs.set(video, graph);
    return graph;
  };
  var isEpisode = (video) => Number.isFinite(video.duration) && video.duration >= MIN_EPISODE_S;
  var createIntroWatch = (video, { onFound }) => {
    let graph = null;
    let timer = null;
    let tracker = null;
    let builder = null;
    let bins = null;
    let edges = null;
    let episode = "";
    let isEnabled = false;
    let isFoundSaved = false;
    let generation = 0;
    const finish = () => {
      if (tracker === null) return;
      const found = isFoundSaved ? null : tracker.getFound();
      const recording = tracker.getRecording();
      tracker = null;
      saveEpisode({ found, recording });
    };
    const onCell = (index, levels) => {
      if (tracker === null) return;
      const result = tracker.push(index, levels);
      if (result === null) return;
      if (result.kind === "dismissed") {
        onFound(null);
        return;
      }
      onFound({ start: result.start * STEP_S, end: result.end * STEP_S });
      if (result.kind === "learned") {
        isFoundSaved = true;
        saveEpisode({ found: result, recording: null });
      }
    };
    const sample = () => {
      if (tracker === null || graph === null) return;
      const isSteady = !video.paused && !video.seeking && !video.ended && video.playbackRate === 1;
      if (!isSteady) {
        builder.reset();
        return;
      }
      graph.analyser.getFloatFrequencyData(bins);
      builder.push(video.currentTime, bandsFromSpectrum(bins, edges));
    };
    const begin = async () => {
      finish();
      generation += 1;
      const current = generation;
      episode = video.currentSrc;
      if (!isEnabled || !isEpisode(video) || !canListen(video)) return;
      graph = connect(video);
      if (graph === null) return;
      graph.context.resume().catch(() => {
      });
      const store = await readIntroStore();
      if (current !== generation || !isEnabled) return;
      const { sampleRate } = graph.context;
      edges = bandEdges(sampleRate, FFT_SIZE);
      bins = new Float32Array(graph.analyser.frequencyBinCount);
      builder = createCellBuilder(onCell);
      isFoundSaved = false;
      tracker = createIntroTracker(store);
    };
    const handleSource = () => {
      if (video.currentSrc !== episode || tracker === null) begin();
    };
    const start2 = () => {
      if (timer !== null) return;
      timer = setInterval(sample, SAMPLE_MS);
      video.addEventListener("durationchange", handleSource);
      video.addEventListener("loadedmetadata", handleSource);
      begin();
    };
    const stop = () => {
      if (timer === null) return;
      clearInterval(timer);
      timer = null;
      video.removeEventListener("durationchange", handleSource);
      video.removeEventListener("loadedmetadata", handleSource);
      generation += 1;
      finish();
    };
    return {
      setEnabled: (value) => {
        isEnabled = value;
        if (value) start2();
        else stop();
      },
      destroy: stop
    };
  };

  // src/content/video/sitecaptions.js
  var PROBE_INTERVAL_MS = 1e3;
  var CONTAINER_SELECTORS = [
    ".ytp-caption-window-container",
    ".shaka-text-container",
    ".vjs-text-track-display",
    ".jw-captions",
    ".plyr__captions",
    ".pjscaptions",
    '[id^="pjs_"][id$="_subtitle"]'
  ];
  var LINE_SELECTORS = [
    ".ytp-caption-segment",
    ".caption-visual-line",
    ".vjs-text-track-cue",
    ".jw-text-track-cue",
    ".shaka-text-wrapper span"
  ];
  var readLines = (container) => {
    for (const selector of LINE_SELECTORS) {
      const lines = container.querySelectorAll(selector);
      if (lines.length === 0) continue;
      return Array.from(lines).map((line) => line.textContent.trim()).filter((line) => line !== "").join("\n");
    }
    const copy = container.cloneNode(true);
    for (const br of copy.querySelectorAll("br")) br.replaceWith("\n");
    return copy.textContent.split("\n").map((line) => line.trim()).filter((line) => line !== "").join("\n");
  };
  var findContainer = () => {
    for (const selector of CONTAINER_SELECTORS) {
      const found = document.querySelector(selector);
      if (found !== null) return found;
    }
    return null;
  };
  var findYouTubePlayer2 = (host) => {
    if (host !== null && isFunction(host, "getOption")) return host;
    const element = document.querySelector("#movie_player, .html5-video-player");
    if (element === null) return null;
    const player = element.wrappedJSObject ?? element;
    return isFunction(player, "getOption") ? player : null;
  };
  var createYouTubeTracks = (host) => {
    const player = findYouTubePlayer2(host);
    if (player === null) return null;
    const tracklist = () => {
      const list = toArray(call(player, "getOption", "captions", "tracklist"));
      if (list.length > 0) return list;
      call(player, "loadModule", "captions");
      return toArray(call(player, "getOption", "captions", "tracklist"));
    };
    const describe2 = (track, index) => {
      const name = read(track, "displayName") ?? read(track, "languageName");
      if (typeof name === "string" && name !== "") return name;
      const code = read(track, "languageCode");
      const isNamed = typeof code === "string" && code !== "";
      return isNamed ? code : `Track ${index + 1}`;
    };
    return {
      list: () => tracklist().map((track, index) => describe2(track, index)),
      isOn: () => {
        const track = call(player, "getOption", "captions", "track");
        const code = read(track, "languageCode");
        return typeof code === "string" && code !== "";
      },
      activeIndex: () => {
        const current = call(player, "getOption", "captions", "track");
        const code = read(current, "languageCode");
        if (typeof code !== "string" || code === "") return -1;
        return tracklist().findIndex(
          (track) => read(track, "languageCode") === code
        );
      },
      select: (index) => {
        const track = tracklist()[index];
        if (track === void 0) return false;
        call(player, "setOption", "captions", "track", track);
        return true;
      },
      disable: () => {
        call(player, "setOption", "captions", "track", toPage({}));
      }
    };
  };
  var findPlayerjsForCaptions = () => {
    try {
      return findGlobalMatches([{ name: "playerjs", matches: isPlayerjsInstance }]).playerjs ?? findPlayerjsGlobal();
    } catch {
      return null;
    }
  };
  var createPlayerjsTracks = () => {
    const player = findPlayerjsForCaptions();
    if (player === null) return null;
    const names = () => toArray(call(player, "api", "subtitles")).map((name) => String(name));
    const currentName = () => {
      const name = call(player, "api", "subtitle");
      return typeof name === "string" ? name : "";
    };
    return {
      list: () => names(),
      isOn: () => currentName() !== "" && names().includes(currentName()),
      activeIndex: () => names().indexOf(currentName()),
      select: (index) => {
        call(player, "api", "subtitle", index);
        return true;
      },
      disable: () => {
      }
    };
  };
  var createSiteCaptions = (onText, host = null) => {
    const youtube = createYouTubeTracks(host) ?? createPlayerjsTracks();
    let container = null;
    let observer = null;
    let probeTimer = null;
    let isMirroring = false;
    let lastText = "";
    const emit = (text) => {
      if (!isMirroring || text === lastText) return;
      lastText = text;
      onText(text);
    };
    const readNow = () => {
      if (!isMirroring || container === null || !container.isConnected) return;
      emit(readLines(container));
    };
    const watch = (found) => {
      container = found;
      observer = new MutationObserver(readNow);
      observer.observe(container, {
        childList: true,
        subtree: true,
        characterData: true
      });
      readNow();
    };
    const unwatch = () => {
      if (observer !== null) observer.disconnect();
      observer = null;
      container = null;
    };
    const probe = () => {
      probeTimer = null;
      if (container !== null && !container.isConnected) unwatch();
      if (container === null) {
        const found = findContainer();
        if (found !== null) watch(found);
      } else {
        readNow();
      }
      probeTimer = setTimeout(probe, PROBE_INTERVAL_MS);
    };
    probe();
    return {
      // A site source is worth offering when the site can actually produce one.
      list: () => youtube === null ? [] : youtube.list(),
      hasContainer: () => container !== null,
      isOn: () => youtube === null ? container !== null : youtube.isOn(),
      activeIndex: () => youtube === null ? 0 : youtube.activeIndex(),
      select: (index) => {
        isMirroring = true;
        lastText = "";
        if (youtube !== null) youtube.select(index);
        readNow();
      },
      // The site's own caption layer sits behind the stage where nobody can see
      // it, so turning ours off is a matter of no longer mirroring it.
      disable: () => {
        isMirroring = false;
        lastText = "";
        if (youtube !== null) youtube.disable();
        onText("");
      },
      destroy: () => {
        if (probeTimer !== null) clearTimeout(probeTimer);
        probeTimer = null;
        unwatch();
      }
    };
  };

  // src/lib/subtitles.js
  var ARROW = "-->";
  var TIMESTAMP = /(?:(\d{1,3}):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/;
  var TAG = /<[^>]*>/g;
  var CUE_SETTING = /\{\\[^}]*\}/g;
  var toSeconds = (match) => {
    const hours = Number(match[1] ?? 0);
    const minutes = Number(match[2]);
    const seconds = Number(match[3]);
    const millis = Number(match[4].padEnd(3, "0"));
    return hours * 3600 + minutes * 60 + seconds + millis / 1e3;
  };
  var parseRange = (line) => {
    const halves = line.split(ARROW);
    if (halves.length !== 2) return null;
    const start2 = TIMESTAMP.exec(halves[0]);
    const end = TIMESTAMP.exec(halves[1]);
    if (!start2 || !end) return null;
    return { start: toSeconds(start2), end: toSeconds(end) };
  };
  var ASS_STYLE = /\{\\([ibus])([01])\}/g;
  var clean = (text) => text.replace(ASS_STYLE, (match, tag, isOn) => isOn === "1" ? `<${tag}>` : `</${tag}>`).replace(CUE_SETTING, "").replace(/\\N/g, "\n").trim();
  var hasVisibleText = (text) => text.replace(TAG, "").trim() !== "";
  var ASS_TIME = /^(\d+):(\d{1,2}):(\d{1,2})[.,](\d{1,3})$/;
  var ASS_FIELDS = ["layer", "start", "end", "style", "name", "marginl", "marginr", "marginv", "effect", "text"];
  var assSeconds = (value) => {
    const match = ASS_TIME.exec(String(value ?? "").trim());
    if (!match) return null;
    return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number(match[4].padEnd(3, "0")) / 1e3;
  };
  var assToMarkup = (raw) => {
    if (/\\p[1-9]/.test(raw)) return "";
    const escaped = raw.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    return escaped.replace(/\{([^}]*)\}/g, (match, body) => {
      let tags = "";
      for (const part of body.matchAll(/\\([ibus])(\d+)/g)) {
        tags += part[2] === "0" ? `</${part[1]}>` : `<${part[1]}>`;
      }
      return tags;
    }).replace(/\\[Nn]/g, "\n").replace(/\\h/g, "\u00a0").trim();
  };
  var parseAss = (source) => {
    const cues = [];
    let isEvents = false;
    let fields = ASS_FIELDS;
    for (const raw of source.split("\n")) {
      const line = raw.trim();
      if (/^\[.*\]$/.test(line)) {
        isEvents = /^\[events\]$/i.test(line);
        continue;
      }
      if (!isEvents) continue;
      if (/^format\s*:/i.test(line)) {
        fields = line.slice(line.indexOf(":") + 1).split(",").map((field) => field.trim().toLowerCase());
        continue;
      }
      if (!/^dialogue\s*:/i.test(line)) continue;
      const parts = line.slice(line.indexOf(":") + 1).split(",");
      const textAt = fields.indexOf("text");
      const lastField = textAt === -1 ? fields.length - 1 : textAt;
      const head = parts.slice(0, lastField);
      const start = assSeconds(head[fields.indexOf("start")]);
      const end = assSeconds(head[fields.indexOf("end")]);
      if (start === null || end === null || end < start) continue;
      const markup = assToMarkup(parts.slice(lastField).join(","));
      if (!hasVisibleText(markup)) continue;
      cues.push({ start, end, text: markup });
    }
    return cues;
  };
  var parseTimed = (source) => {
    const cues = [];
    let current = null;
    const flush = (isBeforeArrow) => {
      if (current === null) return;
      const body = [];
      let sawBlank = false;
      for (const line of current.lines) {
        if (line.trim() === "") {
          sawBlank = true;
          break;
        }
        body.push(line);
      }
      if (isBeforeArrow && !sawBlank && body.length > 1 && /^\d+$/.test(body[body.length - 1].trim())) body.pop();
      const markup = clean(body.join("\n"));
      if (hasVisibleText(markup)) cues.push({ start: current.range.start, end: current.range.end, text: markup });
      current = null;
    };
    for (const line of source.split("\n")) {
      if (line.includes(ARROW)) {
        const range = parseRange(line);
        if (range && range.end >= range.start) {
          flush(true);
          current = { range, lines: [] };
          continue;
        }
      }
      if (current !== null) current.lines.push(line);
    }
    flush(false);
    return cues;
  };
  var parseSubtitles = (source) => {
    if (typeof source !== "string") return [];
    const normalized = source.replace(/\r\n?/g, "\n").replace(/^\uFEFF/, "");
    const isAss = /^\s*\[events\]\s*$/im.test(normalized) || /^dialogue\s*:/im.test(normalized);
    const cues = isAss ? parseAss(normalized) : parseTimed(normalized);
    cues.sort((first, second) => first.start - second.start);
    return cues;
  };
  var countZeros = (bytes, parity) => {
    let zeros = 0;
    const limit = Math.min(bytes.length, 4e3);
    for (let index = parity; index < limit; index += 2) if (bytes[index] === 0) zeros += 1;
    return zeros;
  };
  var decodeSubtitleBytes = (buffer) => {
    const bytes = new Uint8Array(buffer);
    if (bytes[0] === 255 && bytes[1] === 254) return new TextDecoder("utf-16le").decode(bytes);
    if (bytes[0] === 254 && bytes[1] === 255) return new TextDecoder("utf-16be").decode(bytes);
    const half = Math.min(bytes.length, 4e3) / 2;
    if (half > 20 && countZeros(bytes, 1) > half * 0.3 && countZeros(bytes, 0) < half * 0.05) return new TextDecoder("utf-16le").decode(bytes);
    if (half > 20 && countZeros(bytes, 0) > half * 0.3 && countZeros(bytes, 1) < half * 0.05) return new TextDecoder("utf-16be").decode(bytes);
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return new TextDecoder("windows-1251").decode(bytes);
    }
  };
  var CUE_COLOURS = {
    white: "#ffffff",
    lime: "#00ff00",
    cyan: "#00ffff",
    red: "#ff0000",
    yellow: "#ffff00",
    magenta: "#ff00ff",
    blue: "#0000ff",
    black: "#000000"
  };
  var SAFE_COLOUR = /^(#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\([\d\s.,%]+\))$/i;
  var STYLE_TAGS = {
    i: "i",
    em: "em",
    b: "b",
    strong: "strong",
    u: "u",
    s: "s",
    strike: "s",
    del: "s",
    sub: "sub",
    sup: "sup",
    ruby: "ruby",
    rt: "rt"
  };
  var SPAN_TAGS = /* @__PURE__ */ new Set(["c", "v", "lang", "font", "span"]);
  var NAMED_ENTITIES = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: "\u00a0",
    lrm: "\u200e",
    rlm: "\u200f"
  };
  var decodeEntities = (text) => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, name) => {
    if (name[0] === "#") {
      const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return Number.isFinite(code) && code > 0 && code <= 1114111 ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[name.toLowerCase()] ?? match;
  });
  var escapeMarkup = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  var applyCueClasses = (node, classes) => {
    for (const raw of classes) {
      const name = raw.toLowerCase();
      if (CUE_COLOURS[name]) node.style.color = CUE_COLOURS[name];
      const background = name.startsWith("bg_") ? CUE_COLOURS[name.slice(3)] : void 0;
      if (background) node.style.backgroundColor = background;
    }
  };
  var renderCueMarkup = (target, source) => {
    const root = document.createDocumentFragment();
    const stack = [{ name: null, node: root }];
    const top = () => stack[stack.length - 1].node;
    const addText = (part) => {
      if (part !== "") top().append(decodeEntities(part));
    };
    let last = 0;
    for (const match of source.matchAll(/<([^<>]*)>/g)) {
      addText(source.slice(last, match.index));
      last = match.index + match[0].length;
      const body = match[1].trim();
      if (body === "" || /^\d/.test(body)) continue;
      if (body[0] === "/") {
        const name = body.slice(1).trim().split(/[\s.]/)[0].toLowerCase();
        const at = stack.map((entry) => entry.name).lastIndexOf(name);
        if (at > 0) stack.length = at;
        continue;
      }
      const head = body.split(/\s+/)[0].replace(/\/$/, "");
      const [rawName, ...classes] = head.split(".");
      const name = rawName.toLowerCase();
      if (name === "br") {
        top().append("\n");
        continue;
      }
      let node = null;
      if (STYLE_TAGS[name]) node = document.createElement(STYLE_TAGS[name]);
      else if (SPAN_TAGS.has(name)) node = document.createElement("span");
      if (node === null) continue;
      applyCueClasses(node, classes);
      if (name === "font") {
        const colour = /color\s*=\s*["']?([^"'\s>]+)/i.exec(body);
        if (colour && SAFE_COLOUR.test(colour[1])) node.style.color = colour[1];
      }
      top().append(node);
      if (!body.endsWith("/")) stack.push({ name, node });
    }
    addText(source.slice(last));
    target.replaceChildren(root);
  };
  var findCueText = (cues, time) => {
    const texts = [];
    for (const cue of cues) {
      if (cue.start > time) break;
      if (time <= cue.end) texts.push(cue.text);
    }
    return texts.join("\n");
  };

  // src/content/video/tracks.js
  var CUE_LOAD_RETRY_MS = 300;
  var CUE_LOAD_ATTEMPTS = 10;
  var ADOPT_RETRY_MS = 600;
  var FILE_ID_BASE = 1e3;
  var SITE_ID_BASE = 2e3;
  var isSiteId = (id) => id >= SITE_ID_BASE;
  var describe = (track, index) => track.label || track.language || `Track ${index + 1}`;
  var readCues = (track) => {
    const cues = [];
    if (!track.cues) return cues;
    for (const cue of track.cues) {
      cues.push({ start: cue.startTime, end: cue.endTime, text: cue.text });
    }
    return cues;
  };
  var loadTrackCues = (track, onReady) => {
    let attempts = 0;
    const poll = () => {
      const cues = readCues(track);
      if (cues.length > 0 || attempts >= CUE_LOAD_ATTEMPTS) {
        onReady(cues);
        return;
      }
      attempts += 1;
      setTimeout(poll, CUE_LOAD_RETRY_MS);
    };
    poll();
  };
  var LANGUAGES = [
    { code: "ru", name: "Русский", alt: ["rus"], words: ["рус", "russian"] },
    { code: "en", name: "English", alt: ["eng"], words: ["english", "англ"] },
    { code: "ja", name: "日本語 (Japanese)", alt: ["jpn", "jp"], words: ["japan", "япон"] },
    { code: "uk", name: "Українська", alt: ["ukr", "ua"], words: ["україн", "украин", "ukrain"] },
    { code: "be", name: "Беларуская", alt: ["bel"], words: ["белару", "белорус", "belarus"] },
    { code: "kk", name: "Қазақша", alt: ["kaz"], words: ["казах", "қазақ", "kazakh"] },
    { code: "de", name: "Deutsch", alt: ["ger", "deu"], words: ["deutsch", "german", "немец"] },
    { code: "fr", name: "Français", alt: ["fre", "fra"], words: ["français", "francais", "french", "француз"] },
    { code: "es", name: "Español", alt: ["spa"], words: ["español", "espanol", "spanish", "испан"] },
    { code: "it", name: "Italiano", alt: ["ita"], words: ["italiano", "italian", "итальян"] },
    { code: "pt", name: "Português", alt: ["por"], words: ["portugu", "португал"] },
    { code: "pl", name: "Polski", alt: ["pol"], words: ["polski", "polish", "польск"] },
    { code: "cs", name: "Čeština", alt: ["cze", "ces"], words: ["čeština", "cestina", "czech", "чешск"] },
    { code: "sk", name: "Slovenčina", alt: ["slo", "slk"], words: ["sloven", "slovak", "словац"] },
    { code: "tr", name: "Türkçe", alt: ["tur"], words: ["türkçe", "turkce", "turkish", "турец"] },
    { code: "ar", name: "العربية (Arabic)", alt: ["ara"], words: ["arabic", "العربية", "араб"] },
    { code: "he", name: "עברית (Hebrew)", alt: ["heb", "iw"], words: ["hebrew", "иврит"] },
    { code: "fa", name: "فارسی (Persian)", alt: ["per", "fas"], words: ["persian", "farsi", "персид"] },
    { code: "hi", name: "हिन्दी (Hindi)", alt: ["hin"], words: ["hindi", "хинди"] },
    { code: "zh", name: "中文 (Chinese)", alt: ["chi", "zho", "cmn"], words: ["chinese", "mandarin", "中文", "китай"] },
    { code: "ko", name: "한국어 (Korean)", alt: ["kor"], words: ["korean", "한국어", "корей"] },
    { code: "th", name: "ไทย (Thai)", alt: ["tha"], words: ["thai", "тайск"] },
    { code: "vi", name: "Tiếng Việt", alt: ["vie"], words: ["vietnam", "tiếng việt", "вьетнам"] },
    { code: "id", name: "Bahasa Indonesia", alt: ["ind", "in"], words: ["indonesia", "индонез"] },
    { code: "ms", name: "Bahasa Melayu", alt: ["may", "msa"], words: ["melayu", "malay", "малай"] },
    { code: "nl", name: "Nederlands", alt: ["dut", "nld"], words: ["nederlands", "dutch", "нидерл", "голланд"] },
    { code: "sv", name: "Svenska", alt: ["swe"], words: ["svenska", "swedish", "швед"] },
    { code: "no", name: "Norsk", alt: ["nor", "nb", "nob"], words: ["norsk", "norwegian", "норвеж"] },
    { code: "da", name: "Dansk", alt: ["dan"], words: ["dansk", "danish", "датск"] },
    { code: "fi", name: "Suomi", alt: ["fin"], words: ["suomi", "finnish", "финск"] },
    { code: "hu", name: "Magyar", alt: ["hun"], words: ["magyar", "hungarian", "венгер"] },
    { code: "ro", name: "Română", alt: ["rum", "ron"], words: ["română", "romana", "romanian", "румын"] },
    { code: "bg", name: "Български", alt: ["bul"], words: ["българ", "bulgarian", "болгар"] },
    { code: "sr", name: "Српски", alt: ["srp"], words: ["српск", "serbian", "сербск"] },
    { code: "hr", name: "Hrvatski", alt: ["hrv", "scr"], words: ["hrvatsk", "croatian", "хорват"] },
    { code: "el", name: "Ελληνικά", alt: ["gre", "ell"], words: ["ελληνικ", "greek", "греч"] },
    { code: "ka", name: "ქართული (Georgian)", alt: ["geo", "kat"], words: ["georgian", "ქართული", "грузин"] },
    { code: "hy", name: "Հայերեն (Armenian)", alt: ["arm", "hye"], words: ["armenian", "հայերեն", "армян"] },
    { code: "az", name: "Azərbaycanca", alt: ["aze"], words: ["azərbaycan", "azerbaijan", "азерб"] },
    { code: "uz", name: "Oʻzbekcha", alt: ["uzb"], words: ["uzbek", "o'zbek", "узбек"] },
    { code: "lt", name: "Lietuvių", alt: ["lit"], words: ["lietuv", "lithuanian", "литов"] },
    { code: "lv", name: "Latviešu", alt: ["lav"], words: ["latvie", "latvian", "латыш"] },
    { code: "et", name: "Eesti", alt: ["est"], words: ["eesti", "estonian", "эстон"] }
  ];
  var escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  var LANGUAGE_PATTERNS = new Map(LANGUAGES.map((entry) => [
    entry.code,
    entry.words.map((word) => new RegExp(`(^|[^\\p{L}])${escapeRegExp(word)}`, "iu"))
  ]));
  var languageName = (code) => LANGUAGES.find((entry) => entry.code === code)?.name ?? code;
  var languageMatches = (code, language, label) => {
    const entry = LANGUAGES.find((item) => item.code === code);
    const base = String(language ?? "").toLowerCase().split(/[-_]/)[0];
    if (base !== "" && (base === code || entry?.alt.includes(base))) return true;
    const text = String(label ?? "");
    return (LANGUAGE_PATTERNS.get(code) ?? []).some((pattern) => pattern.test(text));
  };
  var languageRank = (languages, language, label) => languages.findIndex((code) => languageMatches(code, language, label));
  var PARTIAL_LABEL = /forced|sign|song|надпис|форс|песн/i;
  var AUTO_LABEL = /auto|автомат/i;
  var FULL_LABEL = /full|полн/i;
  var COMMENTARY_LABEL = /comment|коммент/i;
  var PREFER_RETRY_MS = [600, 2e3, 5e3];
  var AUDIO_PREFER_MS = [800, 2500, 6e3, 12e3];
  var trackQuality = (candidate, isSubtitle) => {
    const text = String(candidate.label ?? "");
    if (!isSubtitle) return COMMENTARY_LABEL.test(text) ? 0 : 2;
    if (candidate.isForced || PARTIAL_LABEL.test(text)) return 0;
    if (FULL_LABEL.test(text)) return 3;
    if (AUTO_LABEL.test(text)) return 1;
    return 2;
  };
  var compareKeys = (first, second) => {
    for (let index = 0; index < first.length; index++) {
      if (first[index] !== second[index]) return first[index] - second[index];
    }
    return 0;
  };
  var pickPreferred = (candidates, languages, isSubtitle) => {
    if (languages.length === 0) return null;
    let best = null;
    let bestKey = null;
    candidates.forEach((candidate, index) => {
      const rank = languageRank(languages, candidate.language, candidate.label);
      if (rank === -1) return;
      const quality = trackQuality(candidate, isSubtitle);
      if (quality === 0) return;
      const key = [rank, -quality, candidate.isDefault ? 0 : 1, index];
      if (bestKey === null || compareKeys(key, bestKey) < 0) {
        best = candidate.id;
        bestKey = key;
      }
    });
    return best;
  };
  var createTrackManager = (video, onCue, onSelection, host = null, options = {}) => {
    const loaded = [];
    let cues = [];
    let selected = -1;
    let lastText = "";
    let isNative = false;
    const nativeTracks = () => Array.from(video.textTracks);
    const silenceAll = () => {
      for (const track of nativeTracks()) track.mode = "disabled";
    };
    const activeCues = () => {
      if (selected === -1 || isSiteId(selected)) return [];
      if (loaded.some((entry) => entry.id === selected)) return cues;
      const track = nativeTracks()[selected];
      if (!track) return [];
      return isNative ? readCues(track) : cues;
    };
    const findStep = (direction) => {
      const list = activeCues();
      if (list.length === 0) return { hasLines: false, cue: null };
      const time = video.currentTime + 0.05;
      let current = -1;
      for (let index = 0; index < list.length; index++) {
        if (list[index].start > time) break;
        current = index;
      }
      if (direction > 0) return { hasLines: true, cue: list[current + 1] ?? null };
      if (current === -1) return { hasLines: true, cue: null };
      const isShowing = video.currentTime <= list[current].end;
      const cue = isShowing ? list[current - 1] ?? null : list[current];
      return { hasLines: true, cue };
    };
    const emit = (text) => {
      if (text === lastText) return;
      lastText = text;
      onCue(text);
    };
    const site = createSiteCaptions((text) => {
      if (isSiteId(selected)) emit(escapeMarkup(text));
    }, host);
    const update = () => {
      if (selected === -1 || isNative || isSiteId(selected)) return;
      emit(findCueText(cues, video.currentTime));
    };
    const siteOptions = () => site.list().map((label, index) => ({
      id: SITE_ID_BASE + index,
      label
    }));
    const list = () => {
      const items = nativeTracks().map((track, index) => ({
        id: index,
        label: describe(track, index)
      }));
      for (const entry of loaded) {
        items.push({ id: entry.id, label: entry.label });
      }
      const fromSite = siteOptions();
      if (fromSite.length > 0) return items.concat(fromSite);
      if (site.hasContainer()) {
        items.push({ id: SITE_ID_BASE, label: "Site captions" });
      }
      return items;
    };
    const select = (id) => {
      const wasSite = isSiteId(selected);
      selected = id;
      cues = [];
      emit("");
      onSelection(id);
      if (isSiteId(id)) {
        silenceAll();
        site.select(id - SITE_ID_BASE);
        return;
      }
      if (wasSite) site.disable();
      if (id === -1) {
        silenceAll();
        return;
      }
      const custom = loaded.find((entry) => entry.id === id);
      if (custom) {
        silenceAll();
        cues = custom.cues;
        update();
        return;
      }
      const tracks = nativeTracks();
      for (let index = 0; index < tracks.length; index++) {
        if (index !== id) tracks[index].mode = "disabled";
        else tracks[index].mode = isNative ? "showing" : "hidden";
      }
      if (isNative) return;
      loadTrackCues(tracks[id], (list2) => {
        cues = list2;
        update();
      });
    };
    const addCues = (label, text) => {
      const parsed = parseSubtitles(text);
      if (parsed.length === 0) return null;
      const id = FILE_ID_BASE + loaded.length;
      loaded.push({ id, label, cues: parsed });
      return id;
    };
    const adoptShowingTrack = () => {
      if (selected !== -1) return true;
      const tracks = nativeTracks();
      for (let index = 0; index < tracks.length; index++) {
        if (tracks[index].mode !== "showing") continue;
        select(index);
        return true;
      }
      if (site.isOn()) {
        select(SITE_ID_BASE + Math.max(0, site.activeIndex()));
        return true;
      }
      return false;
    };
    video.addEventListener("timeupdate", update);
    video.addEventListener("seeked", update);
    let isUserChoice = false;
    const preferredLanguages = typeof options.preferLanguages === "function" ? options.preferLanguages : () => [];
    const hlsSubtitleFlags = () => {
      try {
        const engine = findEngines(video, host).hls;
        if (!engine) return [];
        return toArray(read(engine, "subtitleTracks")).map((track) => ({
          name: read(track, "name"),
          lang: read(track, "lang"),
          isForced: read(track, "forced") === true || read(read(track, "attrs"), "FORCED") === "YES",
          isDefault: read(track, "default") === true
        }));
      } catch {
        return [];
      }
    };
    const pickPreferredTrack = () => {
      const languages = preferredLanguages();
      if (languages.length === 0) return null;
      const flags = hlsSubtitleFlags();
      const flagFor = (track) => flags.find(
        (flag) => flag.name === track.label && (!flag.lang || !track.language || flag.lang === track.language)
      ) ?? null;
      const native = [];
      nativeTracks().forEach((track, index) => {
        if (track.kind !== "subtitles" && track.kind !== "captions") return;
        const flag = flagFor(track);
        native.push({
          id: index,
          language: track.language,
          label: track.label,
          isForced: flag?.isForced === true,
          isDefault: flag?.isDefault === true
        });
      });
      const fromNative = pickPreferred(native, languages, true);
      if (fromNative !== null) return fromNative;
      const fromSite = site.list().map((label, index) => ({ id: SITE_ID_BASE + index, language: "", label }));
      return pickPreferred(fromSite, languages, true);
    };
    const preferTrack = () => {
      if (isUserChoice) return false;
      const id = pickPreferredTrack();
      if (id === null) return false;
      if (id !== selected) select(id);
      return true;
    };
    const settle = () => preferTrack() || adoptShowingTrack();
    const handleAddTrack = () => setTimeout(preferTrack, 0);
    video.textTracks.addEventListener("addtrack", handleAddTrack);
    settle();
    const preferTimers = PREFER_RETRY_MS.map((delay) => setTimeout(settle, delay));
    return {
      list,
      select,
      addCues,
      findStep,
      choose: (id) => {
        isUserChoice = true;
        select(id);
      },
      refreshPreference: () => preferTrack(),
      getSelected: () => selected,
      setNative: (value) => {
        isNative = value;
        emit("");
        if (selected !== -1) select(selected);
      },
      isNative: () => isNative,
      // The site paints its own captions; only ours are drawn by the player.
      isSiteSelected: () => isSiteId(selected),
      destroy: () => {
        for (const timer of preferTimers) clearTimeout(timer);
        video.textTracks.removeEventListener("addtrack", handleAddTrack);
        video.removeEventListener("timeupdate", update);
        video.removeEventListener("seeked", update);
        site.destroy();
        silenceAll();
      }
    };
  };

  var CUE_BASE_PX = 20;
  var SEEK_TAP_REACH_PX = 12;
  var SCRUB_DPI = 400;
  var SCRUB_DEAD_CM = 0.75;
  var SCRUB_STEP_CM = 0.1;
  var SCRUB_PREVIEW_MS = 120;
  var CUE_TRAVEL = 0.55;
  var CUE_MOVE_PX = 10;
  var CUE_SWIPE_PX = 40;

  // src/content/video/zoom.js
  var MIN_SCALE = 1;
  var SNAP_TOLERANCE = 0.04;
  var computeCoverScale = (videoWidth, videoHeight, stageWidth, stageHeight) => {
    if (videoWidth <= 0 || videoHeight <= 0) return 1;
    if (stageWidth <= 0 || stageHeight <= 0) return 1;
    const videoAspect = videoWidth / videoHeight;
    const stageAspect = stageWidth / stageHeight;
    const ratio = videoAspect > stageAspect ? videoAspect / stageAspect : stageAspect / videoAspect;
    return Number.isFinite(ratio) ? ratio : 1;
  };
  var clampScale = (scale, maxScale) => Math.min(Math.max(MIN_SCALE, maxScale), Math.max(MIN_SCALE, scale));
  var snapScale = (scale, targets) => {
    for (const target of targets) {
      if (Math.abs(scale - target) <= SNAP_TOLERANCE * target) return target;
    }
    return scale;
  };
  var clampPan = (x, y, scale, stageWidth, stageHeight) => {
    const maxX = Math.max(0, stageWidth * (scale - 1) / 2);
    const maxY = Math.max(0, stageHeight * (scale - 1) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y))
    };
  };

  // src/content/video/visuals.js
  var TRANSFORM_TRANSITION = "transform 260ms cubic-bezier(0.32, 0.72, 0, 1)";
  var FILTER_TRANSITION = "filter 320ms ease";
  var buildFilter = ({ saturate, contrast, brightness }) => {
    const isNeutral = saturate === 1 && contrast === 1 && brightness === 1;
    if (isNeutral) return "none";
    const tone = `contrast(${contrast}) brightness(${brightness})`;
    return `saturate(${saturate}) ${tone}`;
  };
  var FIT = "fit";
  var FILL = "fill";
  var FREE = "free";
  var createVisuals = (video, stage) => {
    const colour = { saturate: 1, contrast: 1, brightness: 1 };
    const view = { scale: 1, x: 0, y: 0 };
    let intent = FIT;
    let freeFactor = 1;
    let isPinching = false;
    const apply = () => {
      const filter = buildFilter(colour);
      const isUnzoomed = view.scale === 1 && view.x === 0 && view.y === 0;
      const offset = `translate(${view.x}px, ${view.y}px)`;
      const transform = isUnzoomed ? "none" : `${offset} scale(${view.scale})`;
      const transition = isPinching ? FILTER_TRANSITION : `${FILTER_TRANSITION}, ${TRANSFORM_TRANSITION}`;
      video.style.setProperty("filter", filter, "important");
      video.style.setProperty("transform", transform, "important");
      video.style.setProperty("transition", transition, "important");
    };
    const stageSize = () => {
      const rect = stage.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    };
    const coverScale = () => {
      const size = stageSize();
      return computeCoverScale(
        video.videoWidth,
        video.videoHeight,
        size.width,
        size.height
      );
    };
    const place = (scale) => {
      const size = stageSize();
      const cover = computeCoverScale(
        video.videoWidth,
        video.videoHeight,
        size.width,
        size.height
      );
      view.scale = snapScale(clampScale(scale, cover), [1, cover]);
      const pan = clampPan(view.x, view.y, view.scale, size.width, size.height);
      view.x = pan.x;
      view.y = pan.y;
      apply();
      return view.scale;
    };
    const remember = (scale) => {
      const cover = coverScale();
      if (scale === 1) {
        intent = FIT;
      } else if (scale === cover) {
        intent = FILL;
      } else {
        intent = FREE;
        freeFactor = cover > 0 ? scale / cover : 1;
      }
    };
    const setScale = (scale) => {
      const applied = place(scale);
      remember(applied);
      return applied;
    };
    const relayout = () => {
      if (video.videoWidth === 0) return false;
      const cover = coverScale();
      if (intent === FIT) {
        place(1);
      } else if (intent === FILL) {
        place(cover);
      } else {
        place(freeFactor * cover);
      }
      return true;
    };
    apply();
    return {
      relayout,
      // The site rewrites the video's inline style and the guard puts the
      // position and the size back — but the crop lives in `transform`, which
      // the guard knows nothing about, so it has to be written again here or the
      // picture drops back into its letterbox the moment the site touches it.
      repin: apply,
      // Crops the letterbox away, which is what most people want on a phone.
      setColour: (patch) => {
        Object.assign(colour, patch);
        apply();
      },
      getColour: () => ({ ...colour }),
      beginPinch: () => {
        isPinching = true;
        return view.scale;
      },
      pinchTo: (scale) => setScale(scale),
      endPinch: () => {
        isPinching = false;
        return setScale(view.scale);
      },
      reset: () => {
        view.x = 0;
        view.y = 0;
        return setScale(1);
      },
      getScale: () => view.scale
    };
  };

  // src/content/ui.js
  var CHROME_IDLE_MS = 3e3;
  var TOAST_MS = 900;
  var HINT_MS = 2200;
  var SKIP_SECONDS = 10;
  var SIDE_SKIP_SECONDS = {
    [ZONE.HOLD_LEFT]: -SKIP_SECONDS,
    [ZONE.HOLD_RIGHT]: SKIP_SECONDS
  };
  var PLAYLIST_SETTLE_MS = 600;
  var SWITCH_RESUME_MS = 1500;
  var SITE_PLAY_SELECTOR = '[data-allplay="play"], [data-plyr="play"]';
  var SITE_AD_PLAY_SELECTOR = '[data-allplay="play-ads"], [data-plyr="play-ads"]';
  var SITE_PLAY_DEPTH = 5;
  var CHAPTER_TRIES_MS = [1200, 4e3, 1e4];
  var SEEK_REACH_PX = 28;
  var IS_TOP_FRAME = window.top === window.self;
  var GEAR = { teeth: 8, outer: 9.6, root: 7.4, tip: 9, base: 14, hub: 3 };
  var gearPoint = (radius, degrees) => {
    const angle = (degrees - 90) * Math.PI / 180;
    const x = 12 + radius * Math.cos(angle);
    const y = 12 + radius * Math.sin(angle);
    return `${x.toFixed(2)} ${y.toFixed(2)}`;
  };
  var buildGearPath = () => {
    const { teeth, outer, root, tip, base, hub } = GEAR;
    const parts = [];
    for (let index = 0; index < teeth; index++) {
      const centre = index * 360 / teeth;
      const start2 = gearPoint(root, centre - base);
      parts.push(index === 0 ? `M${start2}` : `A${root} ${root} 0 0 1 ${start2}`);
      parts.push(`L${gearPoint(outer, centre - tip)}`);
      parts.push(`A${outer} ${outer} 0 0 1 ${gearPoint(outer, centre + tip)}`);
      parts.push(`L${gearPoint(root, centre + base)}`);
    }
    parts.push(`A${root} ${root} 0 0 1 ${gearPoint(root, -base)}Z`);
    parts.push(`M${12 + hub} 12a${hub} ${hub} 0 1 1-${hub * 2} 0`);
    parts.push(` ${hub} ${hub} 0 1 1 ${hub * 2} 0z`);
    return parts.join("");
  };
  var ICON = {
    exit: "M6 6l12 12M18 6L6 18",
    chevron: "M7 10l5 5 5-5",
    settings: buildGearPath(),
    play: "M8 5 19 12 8 19z",
    fullscreen: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
    pause: "M6 5h3.6v14H6zM14.4 5h3.6v14h-3.6z",
    back: "M19 12H5M11 6l-6 6 6 6",
    audio: "M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
    subtitles: "M3 5h18v14H3zM6 11h5M13 11h5M6 15h8M16 15h2",
    prev: "M6 5.5v13M18 5.5 8.5 12 18 18.5z",
    next: "M18 5.5v13M6 5.5 15.5 12 6 18.5z",
    more: "M12 3.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 16.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"
  };
  var LOOP_PATHS = [
    "M4 11V9a3 3 0 0 1 3-3h12",
    "M16 3l3 3-3 3",
    "M20 13v2a3 3 0 0 1-3 3H5",
    "M8 21l-3-3 3-3"
  ];
  var buildIcon2 = (path) => el("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    el("path", { d: path })
  ]);
  var LOCK_BODY = "M7.6 10.6h8.8a2.1 2.1 0 0 1 2.1 2.1v6.6a2.1 2.1 0 0 1-2.1 2.1H7.6a2.1 2.1 0 0 1-2.1-2.1v-6.6a2.1 2.1 0 0 1 2.1-2.1z";
  var LOCK_HOLE = "M12 14.3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 1 0 0-3z";
  var buildLockIcon = (isClosed) => el("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, isClosed ? [
    el("path", { d: "M8.6 10.6V7.9a3.4 3.4 0 0 1 6.8 0v2.7", fill: "none" }),
    el("path", { d: `${LOCK_BODY}${LOCK_HOLE}`, fill: "currentColor", "fill-rule": "evenodd", stroke: "none" })
  ] : [
    el("path", { d: "M8.6 10.6V7.9a3.4 3.4 0 0 1 6.6-1.2", fill: "none" }),
    el("path", { d: LOCK_BODY, fill: "none" }),
    el("circle", { cx: "12", cy: "15", r: "1.25", fill: "currentColor", stroke: "none" }),
    el("path", { d: "M12 15.6v2", fill: "none" })
  ]);
  var buildSpeedIcon = () => el("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
    el("path", { d: "M3 6.5 11 12l-8 5.5zM12 6.5 20 12l-8 5.5z" })
  ]);
  var buildLoopIcon = () => el(
    "svg",
    { viewBox: "0 0 24 24", "aria-hidden": "true" },
    LOOP_PATHS.map((d) => el("path", { d }))
  );
  var tidy2 = (text) => typeof text === "string" ? text.replace(/\s+/g, " ").trim() : "";
  var readTitle2 = (video) => tidy2(video.getAttribute("aria-label")) || tidy2(video.title) || tidy2(document.title) || (IS_TOP_FRAME ? location.hostname : "Video");
  var readSite = () => IS_TOP_FRAME ? location.hostname.replace(/^www\./, "") : "";
  var readResolution = (height) => {
    if (!Number.isFinite(height) || height <= 0) return "";
    return height >= 2160 ? "4K" : `${height}p`;
  };
  var buildButton = (label, icon, onClick, className = "button") => {
    const attributes = { class: className, type: "button", title: label };
    const graphic = typeof icon === "string" ? buildIcon2(icon) : icon;
    const button = el("button", attributes, [graphic]);
    button.addEventListener("click", onClick);
    return button;
  };
  var buildPaletteIcon = () => el("span", { class: "picture-icon", "aria-hidden": "true" });
  var buildSkipIcon = (seconds) => {
    const isForward = seconds > 0;
    const arc = isForward ? "M12 4.5A7.5 7.5 0 1 0 19.5 12" : "M12 4.5A7.5 7.5 0 1 1 4.5 12";
    const head = isForward ? "M12 1.4 12 7.6 15.6 4.5z" : "M12 1.4 12 7.6 8.4 4.5z";
    return el("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, [
      el("path", { d: arc }),
      el("path", { d: head, fill: "currentColor", stroke: "none" }),
      el("text", {
        x: "12",
        y: "15.6",
        "text-anchor": "middle",
        "font-size": "8.5",
        "font-weight": "600",
        fill: "currentColor",
        stroke: "none",
        text: String(Math.abs(seconds))
      })
    ]);
  };
  var createOverlay = ({
    video,
    stage,
    onExpectSwitch,
    shadow,
    layers,
    onExit,
    settings,
    onPersist,
    playerHost,
    onFeedStep,
    onFullscreen,
    isChromeShown = true
  }) => {
    const surface = el("div", { class: "layer surface" });
    const toast = el("div", { class: "toast" });
    const speedText = el("span", { class: "speed-hud-text" });
    const speedHud = el("div", { class: "speed-hud", "aria-live": "polite" }, [buildSpeedIcon(), speedText]);
    const formatSpeedLabel = (rate) => `${rate.toFixed(1).replace(".", ",")}X Speed Playing`;
    const chrome = el("div", { class: "chrome" });
    const cueText = el("span", { class: "cue-text" });
    const cueBox = el("div", { class: "cue" }, [cueText]);
    const filePicker = el("input", {
      type: "file",
      class: "file-picker"
    });
    const fontPicker = el("input", { type: "file", class: "file-picker" });
    const buttons = {
      exit: null,
      loop: null,
      colour: null,
      menu: null,
      playlist: null,
      play: null,
      fullscreen: null
    };
    const menuRef = { setSubtitle: () => {
    } };
    const playlistRef = {
      refresh: () => {
      },
      isOpen: () => false,
      close: () => {
      }
    };
    video.playbackRate = 1;
    const initialLoop = video.loop;
    const visuals = createVisuals(video, stage);
    const quality = createQuality(video, playerHost);
    const audio = createAudioTracks(video, playerHost);
    let isAudioChosen = false;
    const preferAudio = () => {
      const languages = settings.audioLanguages ?? [];
      if (isAudioChosen || languages.length === 0) return;
      try {
        audio.refresh();
        const options = audio.getOptions();
        if (options.length < 2) return;
        const best = pickPreferred(
          options.map((option) => ({ id: option.id, label: option.label, language: option.language ?? "" })),
          languages,
          false
        );
        if (best === null) return;
        isAudioChosen = true;
        if (String(audio.getCurrent()) !== String(best)) audio.select(best);
      } catch (error) {
        console.warn("Video2Player: could not pick the preferred audio", error);
      }
    };
    const audioTimers = AUDIO_PREFER_MS.map((delay) => setTimeout(preferAudio, delay));
    const audioForMenu = {
      ...audio,
      select: (id) => {
        isAudioChosen = true;
        onExpectSwitch?.();
        const isDone = audio.select(id);
        if (isDone) resumeAfterSwitch();
        return isDone;
      }
    };
    const playlist = createPlaylist(video, playerHost);
    const tracks = createTrackManager(
      video,
      (text) => {
        renderCueMarkup(cueText, text);
        cueBox.classList.toggle("is-visible", text !== "");
      },
      (id) => menuRef.setSubtitle(id),
      playerHost,
      { preferLanguages: () => settings.subtitleLanguages }
    );
    const seek = createSeeker(video, playerHost);
    const seekBar = createSeekBar(video, seek, () => {
      settings.isRemainingShown = !settings.isRemainingShown;
      seekBar.setRemaining(settings.isRemainingShown);
      onPersist({ isRemainingShown: settings.isRemainingShown });
      setChromeVisible(true);
    });
    seekBar.setRemaining(settings.isRemainingShown === true);
    const skipFeedback = createSkipFeedback();
    const introSkip = createIntroSkip(video, seek);
    const introWatch = createIntroWatch(video, {
      onFound: (span) => {
        introSkip.show(span);
        seekBar.setZones(span === null ? [] : [span]);
      }
    });
    let chromeTimer = null;
    let isLocked = false;
    let toastTimer = null;
    let pinchBase = 1;
    let skipTarget = null;
    let releaseHold = null;
    const showToast = (text, duration = TOAST_MS) => {
      toast.textContent = text;
      toast.classList.add("is-visible");
      if (toastTimer !== null) clearTimeout(toastTimer);
      toastTimer = null;
      if (duration === null) return;
      toastTimer = setTimeout(() => {
        toastTimer = null;
        toast.classList.remove("is-visible");
      }, duration);
    };
    const hideToast = () => {
      if (toastTimer !== null) clearTimeout(toastTimer);
      toastTimer = null;
      toast.classList.remove("is-visible");
    };
    const applyWarmth = (value) => {
      layers.warm.style.opacity = String(value);
    };
    const nativeCueStyle = document.createElement("style");
    const applySubtitleStyle = () => {
      const chosenFont = settings.subtitleFont;
      if (typeof chosenFont === "string" && SAVED_FONT_ID.test(chosenFont)) {
        installSavedFont(chosenFont.slice(SAVED_FONT_PREFIX.length));
      }
      const stack = fontStack(settings.subtitleFont);
      const scale = settings.subtitleScale;
      cueBox.style.fontFamily = stack;
      cueBox.style.fontSize = `${CUE_BASE_PX * scale}px`;
      cueBox.style.setProperty("--cue-lift", String(settings.subtitleLift));
      const size = scale === 1 ? "" : ` font-size: ${Math.round(scale * 100)}% !important;`;
      nativeCueStyle.textContent = `video::cue { font-family: ${stack} !important;${size} }`;
      if (!nativeCueStyle.isConnected) (document.head ?? document.documentElement).append(nativeCueStyle);
    };
    const colorPanel = createColorPanel((key, value) => {
      if (key === "warmth") applyWarmth(value);
      else visuals.setColour({ [key]: value });
      onPersist({ [key]: value });
    });
    const menu = createMenu({
      video,
      tracks,
      quality,
      audio: audioForMenu,
      onPickFile: () => filePicker.click(),
      onRate: () => {
      },
      onNotice: (text) => showToast(text, HINT_MS),
      isIntroSkipOn: settings.isIntroSkipOn,
      onIntroSkip: (isOn) => {
        onPersist({ isIntroSkipOn: isOn });
        introWatch.setEnabled(isOn);
        if (isOn) return;
        introSkip.show(null);
        seekBar.setZones([]);
      },
      subtitleStyle: settings,
      seekSettings: settings,
      onSeekSetting: (key, value) => {
        settings[key] = value;
        if (key === "doubleTapSeconds") paintSkipButtons();
        onPersist({ [key]: value });
      },
      onPickFont: () => fontPicker.click(),
      onFontListOpen: () => {
        loadFontLibrary().then(() => {
          for (const entry of readSavedFonts()) installSavedFont(entry.id);
        });
      },
      languageSettings: settings,
      onLanguages: (key, next) => {
        settings[key] = next;
        onPersist({ [key]: next });
        if (key === "subtitleLanguages") tracks.refreshPreference();
        if (key === "audioLanguages") {
          isAudioChosen = false;
          preferAudio();
        }
      },
      onSubtitleStyle: (key, value) => {
        settings[key] = value;
        applySubtitleStyle();
        onPersist({ [key]: value });
      }
    });
    menuRef.setSubtitle = menu.setSubtitle;
    const isPanelOpen = () => colorPanel.isOpen() || menu.isOpen() || playlistRef.isOpen();
    const setChromeVisible = (wanted) => {
      const isVisible = wanted && !isLocked;
      if (isVisible) playlistRef.refresh();
      chrome.toggleAttribute("data-sheet", colorPanel.isOpen() || menu.isOpen());
      chrome.toggleAttribute("hidden", !isVisible);
      if (chromeTimer !== null) clearTimeout(chromeTimer);
      chromeTimer = null;
      if (!isVisible || video.paused || isPanelOpen()) return;
      chromeTimer = setTimeout(() => {
        chromeTimer = null;
        if (isPanelOpen()) return;
        chrome.toggleAttribute("hidden", true);
      }, CHROME_IDLE_MS);
    };
    const closePanels = () => {
      playlistRef.close();
      colorPanel.close();
      menu.close();
      buttons.playlist?.setAttribute("aria-pressed", "false");
      buttons.colour?.setAttribute("aria-pressed", "false");
      buttons.menu?.setAttribute("aria-pressed", "false");
      buttons.audio?.setAttribute("aria-pressed", "false");
      buttons.subs?.setAttribute("aria-pressed", "false");
      setChromeVisible(true);
    };
    const playlistPanel = createPlaylistPanel({
      onSelect: (level, option, isEpisode2) => {
        if (isEpisode2) {
          playlistPanel.close();
          buttons.playlist.setAttribute("aria-pressed", "false");
        }
        onExpectSwitch?.();
        if (playlist.select(level, option)) resumeAfterSwitch();
        setChromeVisible(true);
        setTimeout(() => playlistRef.refresh(), PLAYLIST_SETTLE_MS);
      }
    });
    playlistRef.isOpen = playlistPanel.isOpen;
    playlistRef.close = playlistPanel.close;
    const ownPlayerjs = () => {
      try {
        const player = findEngines(video, playerHost).playerjs ?? null;
        if (player === null) return null;
        const id = call(player, "api", "id");
        const anchor = VIDEO_ANCHORS.get(video);
        const box = typeof id === "string" && id !== "" ? document.getElementById(id) : null;
        return box !== null && anchor !== void 0 && box.contains(anchor) ? player : null;
      } catch {
        return null;
      }
    };
    const findSiteControl = (selector) => {
      let scope = VIDEO_ANCHORS.get(video)?.parentElement ?? null;
      for (let depth = 0; scope !== null && scope !== document.documentElement && depth < SITE_PLAY_DEPTH; depth++) {
        const found = Array.from(scope.querySelectorAll(selector)).find((node) => !stage.contains(node));
        if (found !== void 0) return found;
        scope = scope.parentElement;
      }
      return null;
    };
    const isSiteAdPlaying = () => Array.from(document.querySelectorAll("video")).some((candidate) => candidate !== video && !stage.contains(candidate) && !candidate.paused && isLikelyAd(candidate));
    const hasSitePlay = () => findSiteControl(SITE_PLAY_SELECTOR) !== null;
    const playVideo = () => {
      const player = ownPlayerjs();
      if (player !== null) {
        call(player, "api", "play");
        return;
      }
      const adButton = findSiteControl(SITE_AD_PLAY_SELECTOR);
      if (adButton !== null && !isOffControl(adButton)) {
        adButton.click();
        return;
      }
      const button = findSiteControl(SITE_PLAY_SELECTOR);
      if (button === null) {
        video.play().catch(() => {
        });
        return;
      }
      button.click();
    };
    const pauseVideo = () => {
      const player = ownPlayerjs();
      if (player !== null) call(player, "api", "pause");
      else video.pause();
    };
    const resumeAfterSwitch = () => {
      if (ownPlayerjs() === null && !hasSitePlay()) return;
      setTimeout(() => {
        if (stage.contains(video) && video.paused && !isSiteAdPlaying()) playVideo();
      }, SWITCH_RESUME_MS);
    };
    const togglePlay = () => {
      if (video.paused) playVideo();
      else pauseVideo();
      setChromeVisible(true);
    };
    const skip = (seconds) => {
      const from = video.seeking && skipTarget !== null ? skipTarget : video.currentTime;
      skipTarget = seek(from + seconds);
    };
    const holdForward = () => {
      const previousRate = video.playbackRate;
      const wasPaused = video.paused;
      video.playbackRate = settings.holdSpeed;
      if (wasPaused) playVideo();
      return () => {
        video.playbackRate = previousRate;
        if (wasPaused) pauseVideo();
      };
    };
    const stopHold = () => {
      if (releaseHold === null) return;
      const release = releaseHold;
      releaseHold = null;
      release();
      speedHud.classList.remove("is-visible");
    };
    const dragTargets = { [ZONE.SEEK]: seekBar };
    const getSeekBand = () => {
      const bar = seekBar.track.getBoundingClientRect();
      if (bar.height === 0) return null;
      const centre = bar.top + bar.height / 2 - surface.getBoundingClientRect().top;
      return { top: centre - SEEK_REACH_PX, bottom: centre + SEEK_REACH_PX };
    };
    const canSwipe = () => !isPanelOpen() && isFeedShaped(
      window.innerWidth,
      window.innerHeight,
      video.videoWidth,
      video.videoHeight
    );
    const recognizer = createRecognizer(
      surface,
      {
        tap: () => {
          if (isPanelOpen()) {
            closePanels();
            return;
          }
          setChromeVisible(chrome.hasAttribute("hidden"));
        },
        multiTap: ({ zone, x, y }) => {
          if (isPanelOpen()) {
            closePanels();
            return;
          }
          const side = SIDE_SKIP_SECONDS[zone];
          const seconds = side === void 0 ? void 0 : Math.sign(side) * settings.doubleTapSeconds;
          if (seconds === void 0) {
            setChromeVisible(chrome.hasAttribute("hidden"));
            return;
          }
          skip(seconds);
          skipFeedback.show(seconds, x, y);
        },
        holdStart: () => {
          if (isPanelOpen()) return;
          stopHold();
          releaseHold = holdForward();
          speedText.textContent = formatSpeedLabel(settings.holdSpeed);
          speedHud.classList.add("is-visible");
        },
        holdEnd: () => stopHold(),
        dragStart: ({ zone, x }) => {
          setChromeVisible(true);
          const clientX = x + surface.getBoundingClientRect().left;
          dragTargets[zone]?.start(seekBar.isOverTrack(clientX, SEEK_TAP_REACH_PX) ? clientX : null);
        },
        dragMove: (detail) => dragTargets[detail.zone]?.move({
          ...detail,
          clientX: detail.x + surface.getBoundingClientRect().left
        }),
        seekTap: ({ x }) => {
          if (isPanelOpen()) {
            closePanels();
            return;
          }
          const clientX = x + surface.getBoundingClientRect().left;
          const isChromeHidden = chrome.hasAttribute("hidden");
          if (isChromeHidden || !seekBar.isOverTrack(clientX, SEEK_TAP_REACH_PX)) {
            setChromeVisible(isChromeHidden);
            return;
          }
          const time = seekBar.timeAtClientX(clientX);
          if (time !== null) seek(time);
          setChromeVisible(true);
        },
        dragEnd: ({ zone }) => dragTargets[zone]?.end(),
        pinchStart: () => {
          pinchBase = visuals.beginPinch();
        },
        pinchMove: ({ scale }) => visuals.pinchTo(pinchBase * scale),
        pinchEnd: () => visuals.endPinch(),
        swipe: ({ direction }) => onFeedStep(direction),
        scrubStart: () => startScrub(),
        scrubMove: ({ dx }) => moveScrub(dx),
        scrubEnd: ({ isCancelled }) => endScrub(isCancelled)
      },
      { canSwipe, getSeekBand, canScrub: () => !isPanelOpen() }
    );
    const scrubTime = el("div", { class: "scrub-time" });
    const scrubDelta = el("div", { class: "scrub-delta" });
    const scrubHud = el("div", { class: "scrub-hud" }, [scrubTime, scrubDelta]);
    let scrub = null;
    const cssPxPerCm = () => SCRUB_DPI / 2.54 / (window.devicePixelRatio || 1);
    const padClock = (seconds) => {
      const total = Math.max(0, Math.round(seconds));
      const hours = Math.floor(total / 3600);
      const minutes = String(Math.floor(total / 60) % 60).padStart(2, "0");
      const secs = String(total % 60).padStart(2, "0");
      return hours > 0 ? `${hours}:${minutes}:${secs}` : `${minutes}:${secs}`;
    };
    const paintScrub = () => {
      const delta = scrub.target - scrub.from;
      scrubTime.textContent = padClock(scrub.target);
      scrubDelta.textContent = `[${delta < 0 ? "-" : "+"}${padClock(Math.abs(delta))}]`;
    };
    const startScrub = () => {
      scrub = { from: video.currentTime, target: video.currentTime, seekedAt: 0, isShown: false };
      paintScrub();
    };
    const moveScrub = (dx) => {
      if (scrub === null) return;
      const perCm = cssPxPerCm();
      const travel = Math.abs(dx) - SCRUB_DEAD_CM * perCm;
      const steps = travel <= 0 ? 0 : Math.floor(travel / perCm * settings.scrubRate + 1e-9);
      const limit = Number.isFinite(video.duration) ? video.duration : Infinity;
      const target = Math.min(limit, Math.max(0, scrub.from + Math.sign(dx) * steps));
      if (travel > 0 && !scrub.isShown) {
        scrub.isShown = true;
        scrubHud.classList.add("is-visible");
      }
      if (target === scrub.target) return;
      scrub.target = target;
      paintScrub();
      const now = performance.now();
      if (now - scrub.seekedAt < SCRUB_PREVIEW_MS) return;
      scrub.seekedAt = now;
      seek(target, false);
    };
    const endScrub = (isCancelled) => {
      if (scrub === null) return;
      const done = scrub;
      scrub = null;
      scrubHud.classList.remove("is-visible");
      if (done.target === done.from) return;
      seek(isCancelled ? done.from : done.target, true);
    };
    let cueDrag = null;
    const syncCueToChrome = () => {
      cueBox.toggleAttribute("data-bare", chrome.hasAttribute("hidden"));
    };
    const chromeWatch = new MutationObserver(syncCueToChrome);
    chromeWatch.observe(chrome, { attributes: true, attributeFilter: ["hidden"] });
    syncCueToChrome();
    const stepCue = (direction) => {
      const { hasLines, cue } = tracks.findStep(direction);
      if (!hasLines) {
        showToast("Line jumping needs a subtitle track or file", HINT_MS);
        return;
      }
      if (cue === null) {
        showToast(direction > 0 ? "Last line" : "First line", HINT_MS);
        return;
      }
      seek(cue.start + 0.01);
    };
    const tapCue = () => {
      if (isPanelOpen()) {
        closePanels();
        return;
      }
      setChromeVisible(chrome.hasAttribute("hidden"));
    };
    const readTravel = () => shadow.host.getBoundingClientRect().height * CUE_TRAVEL;
    cueText.addEventListener("pointerdown", (event) => {
      if (isLocked || !cueBox.classList.contains("is-visible") || cueDrag !== null) return;
      event.stopPropagation();
      cueText.setPointerCapture(event.pointerId);
      cueDrag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        mode: null,
        lift: settings.subtitleLift
      };
    });
    cueText.addEventListener("pointermove", (event) => {
      if (cueDrag === null || event.pointerId !== cueDrag.id) return;
      event.stopPropagation();
      const dx = event.clientX - cueDrag.x;
      const dy = event.clientY - cueDrag.y;
      if (cueDrag.mode === null) {
        if (Math.hypot(dx, dy) < CUE_MOVE_PX) return;
        cueDrag.mode = Math.abs(dx) >= Math.abs(dy) ? "step" : "lift";
      }
      if (cueDrag.mode === "step") {
        cueText.classList.add("is-dragging");
        cueText.style.transform = `translateX(${dx}px)`;
        cueText.style.opacity = String(Math.max(0.35, 1 - Math.abs(dx) / 300));
        return;
      }
      const travel = readTravel();
      if (travel <= 0) return;
      cueBox.setAttribute("data-dragging", "");
      settings.subtitleLift = Math.min(1, Math.max(0, cueDrag.lift - dy / travel));
      applySubtitleStyle();
    });
    const finishCueDrag = (event, isCancelled) => {
      if (cueDrag === null || event.pointerId !== cueDrag.id) return;
      event.stopPropagation();
      const drag = cueDrag;
      cueDrag = null;
      cueText.classList.remove("is-dragging");
      cueBox.removeAttribute("data-dragging");
      cueText.style.transform = "";
      cueText.style.opacity = "";
      if (drag.mode === "lift") {
        settings.subtitleLift = Math.round(settings.subtitleLift * 100) / 100;
        applySubtitleStyle();
        menu.setLift(settings.subtitleLift);
        onPersist({ subtitleLift: settings.subtitleLift });
        return;
      }
      if (isCancelled) return;
      if (drag.mode === null) {
        tapCue();
        return;
      }
      const dx = event.clientX - drag.x;
      if (Math.abs(dx) < CUE_SWIPE_PX) return;
      stepCue(dx < 0 ? 1 : -1);
    };
    cueText.addEventListener("pointerup", (event) => finishCueDrag(event, false));
    cueText.addEventListener("pointercancel", (event) => finishCueDrag(event, true));
    cueText.addEventListener("contextmenu", (event) => event.preventDefault());
    buttons.play = buildButton(
      "Play or pause",
      video.paused ? ICON.play : ICON.pause,
      togglePlay,
      "play-button"
    );
    const playPath = buttons.play.querySelector("path");
    const skipButtons = [];
    const buildSkipButton = (direction) => {
      const button = el("button", { class: "round-button skip-button", type: "button" });
      button.addEventListener("click", () => {
        skip(direction * settings.doubleTapSeconds);
        setChromeVisible(true);
      });
      skipButtons.push({ button, direction });
      return button;
    };
    const paintSkipButtons = () => {
      for (const { button, direction } of skipButtons) {
        const step = settings.doubleTapSeconds;
        button.title = `${direction > 0 ? "Forward" : "Back"} ${step} seconds`;
        button.replaceChildren(buildSkipIcon(direction * step));
      }
    };
    const findStep = (direction) => {
      const node = findSiteStep(direction, stage, video);
      if (node !== null) return { kind: "site", node };
      if (playlist.canStep(direction)) return { kind: "playlist" };
      return parentCanStep(direction) ? { kind: "parent" } : null;
    };
    const stepVideo = (direction) => {
      playlist.refresh();
      const found = findStep(direction);
      const label = direction > 0 ? "Next video" : "Previous video";
      setChromeVisible(true);
      if (found === null) {
        showToast(direction > 0 ? "No next video here" : "No previous video here", HINT_MS);
        return;
      }
      onExpectSwitch?.();
      if (found.kind === "playlist") playlist.step(direction);
      else if (found.kind === "parent") askParent("press", direction);
      else found.node.click();
      showToast(label, HINT_MS);
      resumeAfterSwitch();
      setTimeout(() => playlistRef.refresh(), PLAYLIST_SETTLE_MS);
    };
    const buildStepButton = (direction) => buildButton(
      direction > 0 ? "Next video" : "Previous video",
      direction > 0 ? ICON.next : ICON.prev,
      () => stepVideo(direction),
      "round-button track-step"
    );
    buttons.prev = buildStepButton(-1);
    buttons.next = buildStepButton(1);
    const paintStepButtons = () => {
      askParent("query");
      try {
        playlist.refresh();
        buttons.prev.toggleAttribute("data-off", findStep(-1) === null);
        buttons.next.toggleAttribute("data-off", findStep(1) === null);
      } catch {
      }
    };
    const transportGroup = el("div", { class: "group" }, [
      buttons.prev,
      buildSkipButton(-1),
      buttons.play,
      buildSkipButton(1),
      buttons.next
    ]);
    paintSkipButtons();
    buttons.loop = buildButton(
      "Repeat",
      buildLoopIcon(),
      () => {
        video.loop = !video.loop;
        buttons.loop.setAttribute("aria-pressed", String(video.loop));
        showToast(video.loop ? "Repeat on" : "Repeat off");
        setChromeVisible(true);
      },
      "round-button"
    );
    buttons.loop.setAttribute("aria-pressed", String(initialLoop));
    buttons.colour = buildButton(
      "Picture",
      buildPaletteIcon(),
      () => {
        menu.close();
        playlistPanel.close();
        buttons.menu.setAttribute("aria-pressed", "false");
        buttons.playlist.setAttribute("aria-pressed", "false");
        buttons.audio?.setAttribute("aria-pressed", "false");
        buttons.subs?.setAttribute("aria-pressed", "false");
        colorPanel.toggle();
        buttons.colour.setAttribute("aria-pressed", String(colorPanel.isOpen()));
        setChromeVisible(true);
      }
    );
    const sheetButtons = () => [buttons.colour, buttons.playlist, buttons.menu, buttons.audio, buttons.subs];
    const openSheet = (view, button) => {
      colorPanel.close();
      playlistPanel.close();
      for (const other of sheetButtons()) other?.setAttribute("aria-pressed", "false");
      const isOpen = menu.showView(view);
      button.setAttribute("aria-pressed", String(isOpen));
      setChromeVisible(true);
    };
    buttons.menu = buildButton("Settings", ICON.more, () => openSheet("all", buttons.menu));
    buttons.menu.classList.add("is-filled");
    buttons.audio = buildButton("Audio and video", ICON.audio, () => openSheet("av", buttons.audio));
    buttons.subs = buildButton("Subtitles", ICON.subtitles, () => openSheet("subs", buttons.subs));
    const lockFloat = el("button", { class: "lock-float", type: "button", title: "Unlock controls" }, [buildLockIcon(true)]);
    let lockTimer = null;
    const showLockFloat = () => {
      lockFloat.classList.remove("is-faded");
      if (lockTimer !== null) clearTimeout(lockTimer);
      lockTimer = setTimeout(() => {
        lockTimer = null;
        if (isLocked) lockFloat.classList.add("is-faded");
      }, CHROME_IDLE_MS);
    };
    const setLocked = (value) => {
      if (value) closePanels();
      isLocked = value;
      chrome.toggleAttribute("data-locked", value);
      introSkip.root.toggleAttribute("data-locked", value);
      lockFloat.classList.toggle("is-visible", value);
      recognizer.setEnabled(!value);
      setChromeVisible(!value);
      if (value) {
        showLockFloat();
        return;
      }
      if (lockTimer !== null) clearTimeout(lockTimer);
      lockTimer = null;
      lockFloat.classList.remove("is-faded");
    };
    lockFloat.addEventListener("click", () => setLocked(false));
    surface.addEventListener("pointerdown", () => {
      if (!isLocked) return;
      if (!lockFloat.classList.contains("is-faded")) {
        if (lockTimer !== null) clearTimeout(lockTimer);
        lockTimer = null;
        lockFloat.classList.add("is-faded");
        return;
      }
      showLockFloat();
    }, true);
    buttons.lock = buildButton("Lock controls", buildLockIcon(false), () => setLocked(true), "round-button");
    const leftGroup = el("div", { class: "group side-group" }, [buttons.lock]);
    const optionsGroup = el("div", { class: "group side-group is-end" }, [buttons.loop]);
    const playlistLabel = el("span", { class: "playlist-current" });
    buttons.playlist = el(
      "button",
      { class: "playlist-button", type: "button", title: "Episodes" },
      [playlistLabel, buildIcon2(ICON.chevron)]
    );
    buttons.playlist.addEventListener("click", () => {
      colorPanel.close();
      menu.close();
      buttons.colour.setAttribute("aria-pressed", "false");
      buttons.menu.setAttribute("aria-pressed", "false");
      buttons.audio?.setAttribute("aria-pressed", "false");
      buttons.subs?.setAttribute("aria-pressed", "false");
      playlistPanel.toggle();
      const isOpen = playlistPanel.isOpen();
      buttons.playlist.setAttribute("aria-pressed", String(isOpen));
      setChromeVisible(true);
    });
    playlistRef.refresh = () => {
      playlist.refresh();
      const levels = playlist.getLevels();
      const path = levels.map((level) => level.current);
      playlistLabel.textContent = path.join(" · ");
      buttons.playlist.classList.toggle("is-empty", levels.length === 0);
      playlistPanel.setLevels(levels);
      if (levels.length === 0) {
        buttons.playlist.setAttribute("aria-pressed", "false");
      }
    };
    playlistRef.refresh();
    buttons.exit = buildButton("Exit player", ICON.back, () => onExit());
    buttons.fullscreen = buildButton("Fullscreen", ICON.fullscreen, () => {
      onFullscreen();
      setChromeVisible(false);
    });
    const fullOnly = [
      buttons.exit,
      buttons.playlist,
      buttons.loop,
      buttons.colour,
      buttons.menu,
      buttons.audio,
      buttons.subs
    ];
    for (const node of fullOnly) node.classList.add("is-full-only");
    buttons.fullscreen.classList.add("is-windowed-only");
    const titleLine = el("div", { class: "title" });
    const metaLine = el("div", { class: "meta" });
    const paintInfo = () => {
      titleLine.textContent = readTitle2(video);
      const tags = [];
      const resolution = readResolution(video.videoHeight);
      if (resolution !== "") tags.push(resolution);
      if (video.duration === Infinity) tags.push("LIVE");
      const parts = tags.map((tag) => el("span", { class: "tag", text: tag }));
      const site = readSite();
      if (site !== "") parts.push(el("span", { class: "meta-text", text: site }));
      metaLine.replaceChildren(...parts);
      metaLine.toggleAttribute("hidden", parts.length === 0);
    };
    paintInfo();
    const infoEvents = ["loadedmetadata", "durationchange", "resize"];
    for (const name of infoEvents) video.addEventListener(name, paintInfo);
    const topPanel = el("div", { class: "top-panel" }, [
      buttons.exit,
      el("div", { class: "title-block" }, [titleLine, metaLine]),
      buttons.playlist,
      buttons.colour,
      buttons.audio,
      buttons.subs,
      buttons.menu,
      buttons.fullscreen
    ]);
    const bottomPanel = el("div", { class: "bottom-panel" }, [
      seekBar.root,
      el("div", { class: "divider" }),
      el("div", { class: "control-row" }, [leftGroup, transportGroup, optionsGroup])
    ]);
    const bottomStack = el("div", { class: "bottom-stack" }, [
      colorPanel.root,
      menu.root,
      bottomPanel
    ]);
    const setScreen = ({ isFullscreen, isCompact }) => {
      cueBox.toggleAttribute("data-compact", isCompact);
      introSkip.root.toggleAttribute("data-compact", isCompact);
      chrome.toggleAttribute("data-windowed", !isFullscreen);
      if (chrome.hasAttribute("data-compact") === isCompact) return;
      chrome.toggleAttribute("data-compact", isCompact);
      if (isCompact && isPanelOpen()) closePanels();
    };
    chrome.append(topPanel, playlistPanel.root, bottomStack);
    const loadSubtitleFile = async () => {
      const file = filePicker.files?.[0];
      if (!file) return;
      const text = decodeSubtitleBytes(await file.arrayBuffer());
      filePicker.value = "";
      const id = tracks.addCues(file.name.replace(/\.(srt|vtt|ass|ssa|txt)$/i, ""), text);
      if (id === null) {
        showToast("No subtitle lines found (.srt, .vtt, .ass, .ssa)", HINT_MS);
        return;
      }
      tracks.choose(id);
      menu.refresh();
      showToast("Subtitles loaded", HINT_MS);
    };
    const loadFontFile = async () => {
      const file = fontPicker.files?.[0];
      fontPicker.value = "";
      if (!file) return;
      showToast("Loading font…", null);
      const result = await saveFontFile(file);
      try {
        settings.subtitleFont = `${SAVED_FONT_PREFIX}${result.id}`;
        applySubtitleStyle();
        onPersist({ subtitleFont: settings.subtitleFont });
        menu.refresh();
      } catch (error) {
        throw fontError(`Font failed at "apply": ${safeErrorText(error)}`);
      }
      showToast(describeFontResult(result), result.isReady && result.isStored ? HINT_MS : 6e3);
    };
    fontPicker.addEventListener("change", () => {
      loadFontFile().catch((error) => {
        console.error("Video2Player: could not load the font file", error);
        showToast(readUserMessage(error) ?? `Could not load that font (${safeErrorText(error)})`, 8e3);
      });
    });
    const releaseFontShadow = registerFontShadow(shadow);
    loadFontLibrary().then((list) => {
      if (settings.subtitleFont === CUSTOM_FONT_ID) {
        const latest = list[0];
        settings.subtitleFont = latest ? `${SAVED_FONT_PREFIX}${latest.id}` : "default";
        onPersist({ subtitleFont: settings.subtitleFont });
      }
      applySubtitleStyle();
      if (menu.isOpen()) menu.refresh();
    });
    filePicker.addEventListener("change", () => {
      loadSubtitleFile().catch((error) => {
        console.error("Video2Player: could not read the subtitle file", error);
        showToast("Could not read that file", HINT_MS);
      });
    });
    const handlePlaybackChange = () => {
      playPath.setAttribute("d", video.paused ? ICON.play : ICON.pause);
      if (releaseHold !== null) return;
      const isChromeHidden = chrome.hasAttribute("hidden");
      if (video.paused || !isChromeHidden) setChromeVisible(true);
    };
    video.addEventListener("pause", handlePlaybackChange);
    video.addEventListener("play", handlePlaybackChange);
    const restoreSettings = () => {
      visuals.setColour({
        brightness: settings.brightness,
        contrast: settings.contrast,
        saturate: settings.saturate
      });
      for (const key of ["brightness", "contrast", "saturate", "warmth"]) {
        colorPanel.setValue(key, settings[key]);
      }
      applyWarmth(settings.warmth);
      applySubtitleStyle();
    };
    const chapterTimers = CHAPTER_TRIES_MS.map(
      (delay) => setTimeout(() => {
        const chapters = readSiteChapters(playerHost);
        if (chapters.length > 0) seekBar.setChapters(chapters);
      }, delay)
    );
    restoreSettings();
    const roots = [
      surface,
      ...skipFeedback.roots,
      cueBox,
      chrome,
      introSkip.root,
      lockFloat,
      toast,
      speedHud,
      scrubHud,
      filePicker,
      fontPicker
    ];
    shadow.append(...roots);
    introWatch.setEnabled(true);
    let isAdNoticeShown = false;
    const paintAdNotice = () => {
      const ad = Array.from(document.querySelectorAll("video")).find((candidate) => candidate !== video && !stage.contains(candidate) && !candidate.paused && isLikelyAd(candidate));
      if (ad !== void 0 && video.paused) {
        const left = Number.isFinite(ad.duration) ? Math.max(0, Math.ceil(ad.duration - ad.currentTime)) : null;
        showToast(left === null ? "The site is playing an ad" : `The site is playing an ad · ${left} s`, null);
        isAdNoticeShown = true;
        return;
      }
      if (!isAdNoticeShown) return;
      isAdNoticeShown = false;
      hideToast();
    };
    const siteSkipTimer = setInterval(() => {
      paintAdNotice();
      if (!chrome.hasAttribute("hidden")) paintStepButtons();
      try {
        introSkip.setSite(findSiteSkip(stage, video));
      } catch (error) {
        console.warn("Video2Player: could not look for the site's skip button", error);
      }
    }, SITE_SKIP_POLL_MS);
    const KEY_VOLUME_STEP = 0.05;
    const KEY_LONG_SKIP_S = 10;
    let subtitleBeforeOff = null;
    const isTypingTarget = (event) => {
      const target = event.composedPath?.()[0] ?? event.target;
      if (!(target instanceof Element)) return false;
      if (target.isContentEditable) return true;
      const tag = target.tagName;
      if (tag === "TEXTAREA" || tag === "SELECT") return true;
      if (tag !== "INPUT") return false;
      return !["range", "checkbox", "radio", "button", "submit"].includes(String(target.type).toLowerCase());
    };
    const keySkip = (seconds) => {
      skip(seconds);
      const box = surface.getBoundingClientRect();
      skipFeedback.show(seconds, box.width * (seconds < 0 ? 0.25 : 0.75), box.height / 2);
      setChromeVisible(true);
    };
    const keyVolume = (delta) => {
      video.muted = false;
      video.volume = Math.min(1, Math.max(0, Math.round((video.volume + delta) * 100) / 100));
      showToast(`Volume ${Math.round(video.volume * 100)}%`, HINT_MS);
    };
    const keySpeed = (delta) => {
      const next = Math.min(SPEED_RANGE.max, Math.max(SPEED_RANGE.min, Math.round((video.playbackRate + delta) * 100) / 100));
      video.playbackRate = next;
      showToast(`Speed ${formatRate(next)}`, HINT_MS);
    };
    const keySubtitles = () => {
      const current = tracks.getSelected();
      if (current !== -1) {
        subtitleBeforeOff = current;
        tracks.choose(-1);
        showToast("Subtitles off", HINT_MS);
        return;
      }
      const options = tracks.list();
      const target = options.find((option) => option.id === subtitleBeforeOff) ?? options[0];
      if (target === void 0) {
        showToast("No subtitles here", HINT_MS);
        return;
      }
      tracks.choose(target.id);
      showToast(`Subtitles: ${target.label}`, HINT_MS);
    };
    const KEY_ACTIONS = {
      " ": () => togglePlay(),
      k: () => togglePlay(),
      arrowleft: () => keySkip(-settings.doubleTapSeconds),
      arrowright: () => keySkip(settings.doubleTapSeconds),
      j: () => keySkip(-KEY_LONG_SKIP_S),
      l: () => keySkip(KEY_LONG_SKIP_S),
      arrowup: () => keyVolume(KEY_VOLUME_STEP),
      arrowdown: () => keyVolume(-KEY_VOLUME_STEP),
      m: () => {
        video.muted = !video.muted;
        showToast(video.muted ? "Muted" : `Volume ${Math.round(video.volume * 100)}%`, HINT_MS);
      },
      f: () => {
        if (document.fullscreenElement !== null) document.exitFullscreen().catch(() => {
        });
        else onFullscreen();
      },
      c: () => keySubtitles(),
      n: () => stepVideo(1),
      p: () => stepVideo(-1),
      "[": () => keySpeed(-SPEED_RANGE.step),
      "]": () => keySpeed(SPEED_RANGE.step),
      escape: () => {
        if (isPanelOpen()) closePanels();
        else onExit();
      }
    };
    const KEY_CODES = { KeyK: "k", KeyJ: "j", KeyL: "l", KeyM: "m", KeyF: "f", KeyC: "c", KeyN: "n", KeyP: "p", BracketLeft: "[", BracketRight: "]" };
    const handleKey = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event)) return;
      if (isLocked && event.key !== "Escape") return;
      let name = KEY_CODES[event.code] ?? String(event.key).toLowerCase();
      if (/^[0-9]$/.test(event.key)) {
        if (!Number.isFinite(video.duration)) return;
        name = "digit";
      }
      if (name === "digit") {
        seek(video.duration * Number(event.key) / 10);
        setChromeVisible(true);
      } else {
        const action = KEY_ACTIONS[name];
        if (action === void 0) return;
        action();
      }
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", handleKey, true);
    setChromeVisible(isChromeShown);
    return {
      relayout: () => visuals.relayout(),
      repin: () => visuals.repin(),
      notify: (text) => showToast(text, HINT_MS),
      setScreen,
      showControls: () => setChromeVisible(true),
      destroy: () => {
        window.removeEventListener("keydown", handleKey, true);
        for (const timer of audioTimers) clearTimeout(timer);
        releaseFontShadow();
        clearInterval(siteSkipTimer);
        chromeWatch.disconnect();
        nativeCueStyle.remove();
        for (const node of roots) node.remove();
        recognizer.destroy();
        seekBar.destroy();
        skipFeedback.destroy();
        introWatch.destroy();
        introSkip.destroy();
        tracks.destroy();
        stopHold();
        if (chromeTimer !== null) clearTimeout(chromeTimer);
        if (toastTimer !== null) clearTimeout(toastTimer);
        for (const timer of chapterTimers) clearTimeout(timer);
        for (const name of infoEvents) video.removeEventListener(name, paintInfo);
        video.loop = initialLoop;
        video.removeEventListener("pause", handlePlaybackChange);
        video.removeEventListener("play", handlePlaybackChange);
      }
    };
  };

  // src/content/video/feed.js
  var POLL_MS = 120;
  var SETTLE_MS = 1200;
  var GIVE_UP_MS = 4e3;
  var SCROLLING = /* @__PURE__ */ new Set(["auto", "scroll"]);
  var ARROW_KEY_CODES = { ArrowDown: 40, ArrowUp: 38 };
  var isScroller = (element) => {
    if (element.scrollHeight <= element.clientHeight) return false;
    return SCROLLING.has(getComputedStyle(element).overflowY);
  };
  var parentOf = (node) => node.parentElement ?? node.getRootNode().host;
  var findFeedScroller = (video) => {
    for (let node = parentOf(video); node; node = parentOf(node)) {
      if (isScroller(node)) return node;
    }
    return document.scrollingElement;
  };
  var pressArrow = (key) => {
    const init = {
      key,
      code: key,
      keyCode: ARROW_KEY_CODES[key],
      bubbles: true,
      cancelable: true
    };
    const target = document.activeElement ?? document.body;
    target.dispatchEvent(new KeyboardEvent("keydown", init));
    target.dispatchEvent(new KeyboardEvent("keyup", init));
  };
  var stepFeed = (scroller, direction) => {
    if (scroller) {
      const before = scroller.scrollTop;
      const top = direction * scroller.clientHeight;
      scroller.scrollBy({ top, behavior: "instant" });
      if (scroller.scrollTop !== before) return;
    }
    pressArrow(direction > 0 ? "ArrowDown" : "ArrowUp");
  };
  var waitForNextVideo = (previous, previousSource) => new Promise((resolve) => {
    const startedAt = performance.now();
    const poll = () => {
      const elapsed = performance.now() - startedAt;
      const candidate = findPrimaryVideo();
      const isNew = candidate !== null && (candidate !== previous || candidate.currentSrc !== previousSource);
      if (isNew && (!candidate.paused || elapsed >= SETTLE_MS)) {
        resolve(candidate);
        return;
      }
      if (elapsed >= GIVE_UP_MS) {
        resolve(null);
        return;
      }
      setTimeout(poll, POLL_MS);
    };
    setTimeout(poll, POLL_MS);
  });

  // src/content/fullscreenlock.js
  var LOCKED = [
    { owner: "Element", names: ["requestFullscreen", "mozRequestFullScreen"] },
    { owner: "Document", names: ["exitFullscreen", "mozCancelFullScreen"] }
  ];
  var lockPageFullscreen = () => {
    const page = pageWindow();
    if (page === null || typeof exportFunction !== "function") return () => {
    };
    const restores = [];
    for (const { owner, names } of LOCKED) {
      let proto = null;
      try {
        proto = page[owner].prototype;
      } catch {
        continue;
      }
      for (const name of names) {
        try {
          const original = proto[name];
          if (typeof original !== "function") continue;
          exportFunction(() => page.Promise.resolve(), proto, {
            defineAs: name
          });
          restores.push(() => {
            proto[name] = original;
          });
        } catch (error) {
          console.warn(`Video2Player: could not hold ${name} for the player`, error);
        }
      }
    }
    return () => {
      for (const restore of restores) {
        try {
          restore();
        } catch (error) {
          console.warn("Video2Player: could not give fullscreen back", error);
        }
      }
      restores.length = 0;
    };
  };

  // src/content/player.css
  var player_default = ":host {\n  all: initial;\n  position: fixed;\n  inset: 0;\n  display: block;\n  pointer-events: none;\n  font:\n    500 15px/1.3 system-ui,\n    sans-serif;\n  color: #f4f1ff;\n  -webkit-tap-highlight-color: transparent;\n  -webkit-touch-callout: none;\n  user-select: none;\n\n  /* One curve for everything that moves: slow to leave, quick to arrive, the\n     way a sheet slides on a phone. */\n  --ease: cubic-bezier(0.32, 0.72, 0, 1);\n  --chrome-fade: 280ms;\n  --glass: rgba(20, 19, 26, 0.62);\n  --shadow-soft: 0 10px 34px rgba(0, 0, 0, 0.42);\n  --shadow-deep: 0 18px 52px rgba(0, 0, 0, 0.55);\n  --icon-shadow: drop-shadow(0 2px 5px rgba(0, 0, 0, 0.65));\n\n  /* What the bottom panel is built from. Its height is worked out from these,\n     so the things that ride above it (subtitles, the skip button) can stand\n     clear of it without measuring anything. The lift keeps it off the strip\n     along the bottom where the Android home swipe lives. */\n  --panel-lift: 28px;\n  --bp-pad: 10px;\n  --row1: 36px;\n  --btn: clamp(36px, 11vw, 46px);\n  --play: clamp(48px, 14vw, 62px);\n  --bp-h: calc(var(--bp-pad) * 2 + var(--row1) + 17px + var(--play));\n  --top-h: 64px;\n  --top-stack: calc(max(10px, env(safe-area-inset-top)) + var(--top-h) + 10px);\n}\n\n/* A phone held sideways has little height to spare, so everything draws a\n   size smaller. */\n@media (max-height: 440px) {\n  :host {\n    --panel-lift: 18px;\n    --bp-pad: 8px;\n    --row1: 28px;\n    --btn: 38px;\n    --play: 46px;\n    --top-h: 56px;\n  }\n}\n\n.layer {\n  position: absolute;\n  inset: 0;\n}\n\n/* Night light: multiply keeps the warm tint off the controls above it. */\n.warm {\n  background: #ff8a1e;\n  mix-blend-mode: multiply;\n  opacity: 0;\n  transition: opacity 300ms ease;\n}\n\n.dim {\n  background: #000;\n  opacity: 0;\n  transition: opacity 200ms ease;\n}\n\n.chrome {\n  opacity: 1;\n  transition: opacity var(--chrome-fade) var(--ease);\n}\n\n.chrome[hidden] {\n  display: block;\n  opacity: 0;\n  pointer-events: none;\n}\n\n/* Each panel leaves in the direction it came from, so bringing the controls\n   back reads as one movement instead of a flash. */\n.top-panel,\n.bottom-stack {\n  transition:\n    transform 340ms var(--ease),\n    opacity 240ms var(--ease);\n}\n\n.chrome[hidden] .top-panel {\n  transform: translateY(-14px);\n}\n\n.chrome[hidden] .bottom-stack {\n  transform: translateY(18px);\n}\n\n/* Hidden controls must not swallow a tap meant for the picture underneath. */\n.chrome[hidden] * {\n  pointer-events: none !important;\n}\n\n/* The top panel says what is playing: the way out, the name, the facts. */\n.top-panel {\n  position: absolute;\n  top: max(10px, env(safe-area-inset-top));\n  left: max(10px, env(safe-area-inset-left));\n  right: max(10px, env(safe-area-inset-right));\n  box-sizing: border-box;\n  min-height: var(--top-h);\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  padding: 8px 14px 8px 8px;\n  border-radius: 16px;\n  background: rgba(58, 60, 68, 0.62);\n  box-shadow:\n    inset 0 0 0 0.5px rgba(255, 255, 255, 0.16),\n    var(--shadow-soft);\n  backdrop-filter: blur(24px) saturate(160%);\n  pointer-events: auto;\n}\n\n.title-block {\n  flex: 1;\n  min-width: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 5px;\n  padding-left: 4px;\n}\n\n.title {\n  overflow: hidden;\n  white-space: nowrap;\n  text-overflow: ellipsis;\n  font-size: 17px;\n  font-weight: 500;\n  line-height: 1.25;\n}\n\n.meta {\n  display: flex;\n  align-items: center;\n  gap: 7px;\n  min-width: 0;\n  font-size: 13px;\n  font-weight: 600;\n  color: rgba(244, 241, 255, 0.9);\n}\n\n.meta[hidden] {\n  display: none;\n}\n\n.tag {\n  flex: none;\n  padding: 2px 6px;\n  border-radius: 4px;\n  background: rgba(255, 255, 255, 0.82);\n  color: rgba(24, 24, 30, 0.78);\n  font-size: 11px;\n  font-weight: 700;\n  letter-spacing: 0.03em;\n  line-height: 1.3;\n}\n\n.meta-text {\n  overflow: hidden;\n  white-space: nowrap;\n  text-overflow: ellipsis;\n}\n\n/* The playlist sits next to the way out, where a thumb reaches it with the\n   phone held sideways: one quiet button that names where in the series the\n   film is, the way the site itself reads it — the season, then the episode. */\n.playlist-button {\n  display: flex;\n  align-items: center;\n  gap: 4px;\n  min-width: 0;\n  max-width: 38vw;\n  height: 32px;\n  padding: 0 8px 0 12px;\n  border: 0;\n  border-radius: 9px;\n  background: rgba(118, 118, 128, 0.32);\n  color: #fff;\n  font: inherit;\n  font-size: 13px;\n  font-weight: 500;\n  cursor: pointer;\n  transition:\n    background 200ms var(--ease),\n    transform 200ms var(--ease);\n}\n\n.playlist-button.is-empty {\n  display: none;\n}\n\n.playlist-button:active {\n  transform: scale(0.95);\n}\n\n.playlist-button[aria-pressed='true'] {\n  background: #636366;\n}\n\n.playlist-button svg {\n  width: 16px;\n  height: 16px;\n  flex: none;\n  fill: none;\n  stroke: rgba(235, 235, 245, 0.6);\n  stroke-width: 2.2;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n  transition: transform 260ms var(--ease);\n}\n\n.playlist-button[aria-pressed='true'] svg {\n  transform: rotate(180deg);\n}\n\n.playlist-current {\n  overflow: hidden;\n  white-space: nowrap;\n  text-overflow: ellipsis;\n}\n\n.button {\n  flex: none;\n  width: 40px;\n  height: 40px;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  padding: 0;\n  border: 0;\n  border-radius: 50%;\n  background: rgba(255, 255, 255, 0.1);\n  color: #fff;\n  cursor: pointer;\n  transition:\n    transform 220ms var(--ease),\n    background 200ms var(--ease);\n}\n\n.button:active {\n  transform: scale(0.9);\n}\n\n.button svg {\n  width: 22px;\n  height: 22px;\n  display: block;\n  fill: none;\n  stroke: currentColor;\n  stroke-width: 1.9;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n}\n\n/* Out of fullscreen there is a way back to it; in the small box the site gave\n   the video, the sheets and the way out step aside to make room. */\n.chrome:not([data-windowed]) .is-windowed-only,\n.chrome[data-compact] .is-full-only {\n  display: none;\n}\n\n/* In the small box only the transport stays: no name, no sheets, and the\n   panels shrink to fit the room that is left. */\n.chrome[data-compact] {\n  --bp-pad: 6px;\n  --row1: 22px;\n  --btn: 32px;\n  --play: 40px;\n}\n\n.chrome[data-compact] .top-panel {\n  min-height: 0;\n  justify-content: flex-end;\n  padding: 4px 6px;\n  background: none;\n  box-shadow: none;\n  backdrop-filter: none;\n}\n\n.chrome[data-compact] .title-block {\n  display: none;\n}\n\n.chrome[data-compact] .bottom-stack {\n  left: 6px;\n  right: 6px;\n  bottom: 6px;\n}\n\n.chrome[data-compact] .control-row {\n  justify-content: center;\n}\n\n.surface {\n  position: absolute;\n  inset: 0;\n  pointer-events: auto;\n  touch-action: none;\n}\n\n.seekbar {\n  pointer-events: none;\n}\n\n.seek-row {\n  display: flex;\n  align-items: center;\n  gap: 12px;\n  height: var(--row1);\n}\n\n.time {\n  flex: none;\n  min-width: 56px;\n  font-size: 14px;\n  font-weight: 500;\n  font-variant-numeric: tabular-nums;\n}\n\n.time:last-child {\n  text-align: right;\n}\n\n.seek-track {\n  position: relative;\n  flex: 1;\n  height: 8px;\n  border-radius: 999px;\n  background: rgba(255, 255, 255, 0.22);\n  overflow: hidden;\n}\n\n/* The opening, once recognised, in a colour of its own: where it is and how\n   long it runs, at a glance, before deciding whether to sit through it. */\n.seek-zones {\n  position: absolute;\n  inset: 0;\n  pointer-events: none;\n}\n\n.seek-zone {\n  position: absolute;\n  top: 0;\n  bottom: 0;\n  background: rgb(255 190 92 / 78%);\n}\n\n/* Chapter dividers sit inside the track, so the fill runs under them. */\n.seek-marks {\n  position: absolute;\n  inset: 0;\n  pointer-events: none;\n}\n\n.seek-mark {\n  position: absolute;\n  top: 0;\n  bottom: 0;\n  width: 3px;\n  margin-left: -1.5px;\n  background: rgba(10, 9, 14, 0.75);\n}\n\n/* The name of the section being played, above the bar and out of the way. */\n.chapter {\n  margin: 0 0 2px 68px;\n  font-size: 13px;\n  font-weight: 600;\n  letter-spacing: 0.01em;\n  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.9);\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  display: none;\n  opacity: 0.92;\n}\n\n.chapter.is-visible {\n  display: block;\n}\n\n.seek-fill {\n  position: absolute;\n  inset: 0;\n  background: #fff;\n  transform-origin: left center;\n  transform: scaleX(0);\n}\n\n/* The handle rides the tip of the fill and grows while it is held. */\n.seek-thumb {\n  position: absolute;\n  top: 50%;\n  left: var(--progress);\n  width: 16px;\n  height: 16px;\n  margin: -8px 0 0 -8px;\n  border-radius: 50%;\n  background: #fff;\n  box-shadow: 0 1px 6px rgba(0, 0, 0, 0.55);\n  pointer-events: none;\n  transition: transform 160ms var(--ease);\n}\n\n.seekbar.is-scrubbing .seek-thumb {\n  transform: scale(1.4);\n}\n\n.toast {\n  position: absolute;\n  top: 50%;\n  left: 50%;\n  transform: translate(-50%, -50%) scale(0.92);\n  padding: 10px 18px;\n  border-radius: 16px;\n  background: var(--glass);\n  box-shadow: var(--shadow-soft);\n  backdrop-filter: blur(18px);\n  font-size: 16px;\n  font-variant-numeric: tabular-nums;\n  opacity: 0;\n  pointer-events: none;\n  transition:\n    opacity 200ms var(--ease),\n    transform 260ms var(--ease);\n}\n\n.toast.is-visible {\n  opacity: 1;\n  transform: translate(-50%, -50%) scale(1);\n}\n\n/* Shown while a feed moves on to its next video. The picture has gone back to\n   the page by then, so without it the screen would be a black gap that looks\n   like the player has stalled. */\n.feed-loader {\n  position: absolute;\n  top: 50%;\n  left: 50%;\n  width: 36px;\n  height: 36px;\n  margin: -18px 0 0 -18px;\n  border: 3px solid rgba(244, 241, 255, 0.22);\n  border-top-color: #f4f1ff;\n  border-radius: 50%;\n  pointer-events: none;\n  animation: feed-spin 800ms linear infinite;\n}\n\n.feed-loader[hidden] {\n  display: none;\n}\n\n@keyframes feed-spin {\n  to {\n    transform: rotate(1turn);\n  }\n}\n\n/* The side that was double-tapped lights up as a half-moon reaching in from\n   its edge. It sits under the controls and never takes a touch: the taps that\n   keep a run going have to reach the surface beneath it. */\n.skip-feedback {\n  position: absolute;\n  top: 0;\n  bottom: 0;\n  width: 40%;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  overflow: hidden;\n  background: rgb(255 255 255 / 10%);\n  opacity: 0;\n  pointer-events: none;\n  transition: opacity 320ms var(--ease);\n}\n\n.skip-feedback.is-back {\n  left: 0;\n  border-radius: 0 50% 50% 0 / 0 50% 50% 0;\n}\n\n.skip-feedback.is-forward {\n  right: 0;\n  border-radius: 50% 0 0 50% / 50% 0 0 50%;\n}\n\n.skip-feedback.is-visible {\n  opacity: 1;\n  transition-duration: 120ms;\n}\n\n/* Fills the half-moon outwards from the finger, once per tap. */\n.skip-ripple {\n  position: absolute;\n  width: 80px;\n  height: 80px;\n  margin: -40px 0 0 -40px;\n  border-radius: 50%;\n  background: rgb(255 255 255 / 22%);\n  opacity: 0;\n  transform: scale(0);\n}\n\n.skip-ripple.is-rippling {\n  animation: skip-ripple 600ms var(--ease);\n}\n\n@keyframes skip-ripple {\n  from {\n    opacity: 1;\n    transform: scale(0);\n  }\n  to {\n    opacity: 0;\n    transform: scale(9);\n  }\n}\n\n.skip-content {\n  position: relative;\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  gap: 6px;\n  text-shadow: 0 1px 4px rgb(0 0 0 / 70%);\n}\n\n.skip-arrows {\n  display: flex;\n}\n\n/* Back runs right to left: the same arrows, turned round and lit in the\n   opposite order. */\n.is-back .skip-arrows {\n  flex-direction: row-reverse;\n}\n\n.is-back .skip-arrow {\n  transform: scaleX(-1);\n}\n\n.skip-arrow {\n  width: 18px;\n  height: 18px;\n  fill: #fff;\n  opacity: 0.3;\n  filter: var(--icon-shadow);\n}\n\n.is-visible .skip-arrow {\n  animation: skip-arrow 750ms linear infinite;\n}\n\n.is-visible .skip-arrow:nth-child(2) {\n  animation-delay: 150ms;\n}\n\n.is-visible .skip-arrow:nth-child(3) {\n  animation-delay: 300ms;\n}\n\n@keyframes skip-arrow {\n  0%,\n  60%,\n  100% {\n    opacity: 0.3;\n  }\n  25% {\n    opacity: 1;\n  }\n}\n\n.skip-label {\n  font-size: 13px;\n  font-weight: 600;\n  font-variant-numeric: tabular-nums;\n}\n\n/* Sits above the right end of the seek bar, where a thumb already is with\n   the phone on its side, and stays up with or without the controls. */\n.intro-skip {\n  position: absolute;\n  right: max(10px, env(safe-area-inset-right));\n  bottom: calc(var(--panel-lift) + var(--bp-h) + 12px);\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  padding: 11px 14px 11px 18px;\n  border: 0;\n  border-radius: 14px;\n  background: rgb(20 19 26 / 72%);\n  box-shadow: var(--shadow-soft);\n  backdrop-filter: blur(18px);\n  color: #fff;\n  font: inherit;\n  font-size: 15px;\n  font-weight: 600;\n  opacity: 0;\n  pointer-events: none;\n  transform: translateX(10px);\n  transition:\n    opacity 220ms var(--ease),\n    transform 280ms var(--ease);\n}\n\n.intro-skip[data-compact] {\n  bottom: 92px;\n}\n\n.intro-skip.is-visible {\n  opacity: 1;\n  pointer-events: auto;\n  transform: none;\n}\n\n.intro-skip:active {\n  transform: scale(0.95);\n}\n\n.intro-skip svg {\n  width: 18px;\n  height: 18px;\n  fill: none;\n  stroke: currentColor;\n  stroke-width: 2.2;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n}\n\n/* Kept clear of the volume strip that runs down the right edge. */\n/* The dark material of the iOS sheets before Liquid Glass: a deep, slightly\n   see-through grey with a heavy blur and the colour behind pushed up through\n   it, a hairline rim to lift it off a dark scene, and a soft shadow. */\n.panel {\n  position: absolute;\n  top: var(--top-stack);\n  right: max(10px, env(safe-area-inset-right));\n  width: min(330px, 50vw);\n  padding: 10px 12px;\n  border-radius: 14px;\n  background: rgba(30, 30, 32, 0.72);\n  box-shadow:\n    inset 0 0 0 0.5px rgba(255, 255, 255, 0.12),\n    0 16px 48px rgba(0, 0, 0, 0.5);\n  backdrop-filter: blur(30px) saturate(180%);\n  display: none;\n  flex-direction: column;\n  gap: 6px;\n  pointer-events: auto;\n  transform-origin: top right;\n}\n\n.panel.is-open {\n  display: flex;\n  animation: panel-in 260ms var(--ease);\n}\n\n@keyframes panel-in {\n  from {\n    opacity: 0;\n    transform: translateY(-6px) scale(0.96);\n  }\n  to {\n    opacity: 1;\n    transform: none;\n  }\n}\n\n.step-row {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n\n.step-label {\n  flex: 1;\n  font-size: 13px;\n}\n\n.step-value {\n  flex: none;\n  width: 52px;\n  text-align: center;\n  font-size: 13px;\n  font-variant-numeric: tabular-nums;\n}\n\n.step-button {\n  flex: none;\n  width: 40px;\n  height: 40px;\n  padding: 0;\n  border: 0;\n  border-radius: 12px;\n  background: rgba(255, 255, 255, 0.12);\n  color: inherit;\n  font: inherit;\n  font-size: 20px;\n  line-height: 1;\n  cursor: pointer;\n  transition:\n    background 160ms var(--ease),\n    transform 200ms var(--ease);\n}\n\n.step-button:active {\n  background: rgba(236, 236, 242, 0.9);\n  color: #16151c;\n  transform: scale(0.94);\n}\n\n.step-button:disabled {\n  opacity: 0.3;\n}\n\n.step-reset {\n  align-self: flex-end;\n  margin-top: 2px;\n  padding: 8px 14px;\n  border: 0;\n  border-radius: 10px;\n  background: rgba(255, 255, 255, 0.14);\n  color: inherit;\n  font: inherit;\n  font-size: 13px;\n}\n\n/* Anchored under the button that opens it, not stretched across the film —\n   and narrow, a column of sections rather than a sheet of labels and chips. */\n.menu {\n  right: max(10px, env(safe-area-inset-right));\n  left: auto;\n  width: min(340px, 54vw);\n  padding: 12px 12px 14px;\n  /* The episode list hangs from the top panel and ends above the bottom one.\n   * Viewport units rather than percentages: the sheet's parent is a stretched\n   * box with no height of its own, against which a percentage means nothing. */\n  max-height: calc(\n    100vh - var(--top-stack) - var(--panel-lift) - var(--bp-h) - 24px\n  );\n  overflow-y: auto;\n  overscroll-behavior: contain;\n  scrollbar-width: none;\n  gap: 14px;\n}\n\n/* A section is as tall as its segments, however many lines they take: the\n * quality ladder runs to nine rungs and wraps. */\n.menu-row {\n  display: flex;\n  flex-direction: column;\n  gap: 7px;\n}\n\n.menu-row.is-empty {\n  display: none;\n}\n\n/* The grouped-list heading: small, spaced capitals in the secondary grey. */\n.menu-label {\n  padding-left: 4px;\n  font-size: 12px;\n  font-weight: 500;\n  letter-spacing: 0.04em;\n  text-transform: uppercase;\n  color: rgba(235, 235, 245, 0.6);\n}\n\n.menu-note {\n  padding: 6px 8px;\n  font-size: 13px;\n  color: rgba(235, 235, 245, 0.6);\n}\n\n/* A segmented control: one sunken track, the chosen segment raised out of it.\n   Segments share a line and grow to fill it, so a short ladder reads as one\n   control and a long one wraps without leaving a ragged edge. */\n.chips {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 2px;\n  padding: 2px;\n  border-radius: 9px;\n  background: rgba(118, 118, 128, 0.24);\n}\n\n.chip {\n  flex: 1 0 auto;\n  min-width: 48px;\n  height: 32px;\n  padding: 0 10px;\n  border: 0;\n  border-radius: 7px;\n  background: transparent;\n  color: #fff;\n  font: inherit;\n  font-size: 13px;\n  font-weight: 500;\n  white-space: nowrap;\n  cursor: pointer;\n  transition:\n    background 200ms var(--ease),\n    box-shadow 200ms var(--ease),\n    transform 200ms var(--ease);\n}\n\n.chip:active {\n  transform: scale(0.95);\n}\n\n.chip[aria-pressed='true'] {\n  background: #636366;\n  font-weight: 600;\n  box-shadow:\n    0 3px 8px rgba(0, 0, 0, 0.18),\n    0 3px 1px rgba(0, 0, 0, 0.06);\n}\n\n/* Inset grouped cells for the things that are actions or switches rather than\n   one choice out of many. */\n.menu-cells {\n  margin-top: 3px;\n  border-radius: 10px;\n  background: rgba(118, 118, 128, 0.18);\n  overflow: hidden;\n}\n\n.menu-cell {\n  position: relative;\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  width: 100%;\n  min-height: 44px;\n  padding: 0 12px 0 14px;\n  border: 0;\n  background: transparent;\n  color: #fff;\n  font: inherit;\n  font-size: 14px;\n  text-align: left;\n  cursor: pointer;\n  transition: background 160ms var(--ease);\n}\n\n/* The separator starts where the text does, as it does in an iOS list. */\n.menu-cell + .menu-cell::before {\n  content: '';\n  position: absolute;\n  top: 0;\n  left: 14px;\n  right: 0;\n  height: 0.5px;\n  background: rgba(84, 84, 88, 0.65);\n}\n\n.menu-cell:active {\n  background: rgba(255, 255, 255, 0.08);\n}\n\n.menu-cell-label {\n  flex: 1;\n  min-width: 0;\n}\n\n.menu-cell-icon {\n  flex: none;\n  width: 16px;\n  height: 16px;\n  fill: none;\n  stroke: rgba(235, 235, 245, 0.3);\n  stroke-width: 2.4;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n}\n\n/* The sheet hangs under the button that opens it, on the side of the way\n   out, rather than under the settings gear across the screen. */\n.playlist-panel {\n  left: max(10px, env(safe-area-inset-left));\n  right: auto;\n  transform-origin: top left;\n}\n\n.menu-cell.is-current {\n  font-weight: 600;\n}\n\n/* The tick of an iOS list, in the same green as the switch. */\n.menu-cell-check {\n  flex: none;\n  width: 18px;\n  height: 18px;\n  fill: none;\n  stroke: #34c759;\n  stroke-width: 2.6;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n}\n\n/* The iOS switch: a pill that turns green, a white knob that slides across. */\n.switch {\n  position: relative;\n  flex: none;\n  width: 51px;\n  height: 31px;\n  border-radius: 999px;\n  background: rgba(120, 120, 128, 0.32);\n  transition: background 220ms var(--ease);\n}\n\n.switch::after {\n  content: '';\n  position: absolute;\n  top: 2px;\n  left: 2px;\n  width: 27px;\n  height: 27px;\n  border-radius: 50%;\n  background: #fff;\n  box-shadow:\n    0 3px 8px rgba(0, 0, 0, 0.15),\n    0 3px 1px rgba(0, 0, 0, 0.06);\n  transition: transform 260ms var(--ease);\n}\n\n.menu-cell[aria-checked='true'] .switch {\n  background: #34c759;\n}\n\n.menu-cell[aria-checked='true'] .switch::after {\n  transform: translateX(20px);\n}\n\n.file-picker {\n  position: absolute;\n  width: 1px;\n  height: 1px;\n  opacity: 0;\n  pointer-events: none;\n}\n\n/* Cues sit above the seek bar and are set with textContent, never parsed. */\n.cue {\n  position: absolute;\n  left: 8%;\n  right: 8%;\n  bottom: calc(var(--panel-lift) + var(--bp-h) + 14px + var(--cue-lift, 0) * 55%);\n  text-align: center;\n  font-size: 20px;\n  line-height: 1.35;\n  white-space: pre-line;\n  text-shadow:\n    0 2px 6px rgba(0, 0, 0, 0.95),\n    0 0 2px rgba(0, 0, 0, 0.9);\n  opacity: 0;\n  pointer-events: none;\n  transition:\n    opacity 180ms var(--ease),\n    bottom 220ms var(--ease);\n}\n\n.cue[data-dragging] {\n  transition: opacity 180ms var(--ease);\n}\n\n@media (orientation: landscape) {\n  .cue[data-bare]:not([data-compact]) {\n    bottom: calc(max(14px, env(safe-area-inset-bottom)) + var(--cue-lift, 0) * 55%);\n  }\n}\n\n.cue[data-compact] {\n  bottom: calc(12px + var(--cue-lift, 0) * 55%);\n}\n\n.cue-text {\n  display: inline-block;\n  max-width: 100%;\n  padding: 6px 14px;\n  pointer-events: none;\n  touch-action: none;\n  user-select: none;\n  -webkit-user-select: none;\n  -webkit-tap-highlight-color: transparent;\n  transition: transform 160ms var(--ease), opacity 160ms var(--ease);\n}\n\n.cue.is-visible .cue-text {\n  pointer-events: auto;\n}\n\n.cue-text.is-dragging {\n  transition: none;\n}\n\n.cue-text i,\n.cue-text em {\n  font-style: italic;\n}\n\n.cue-text b,\n.cue-text strong {\n  font-weight: 700;\n}\n\n.cue-text u {\n  text-decoration: underline;\n}\n\n.cue-text s {\n  text-decoration: line-through;\n}\n\n.cue.is-visible {\n  opacity: 1;\n}\n\n/* The bottom stack is one column: the sheets that the buttons open, then the\n   panel itself, so a sheet grows upwards from the button that opened it and\n   can never cover it. It shrinks the sheets, never the panel, when room runs\n   short. */\n.bottom-stack {\n  position: absolute;\n  left: max(10px, env(safe-area-inset-left));\n  right: max(10px, env(safe-area-inset-right));\n  bottom: max(var(--panel-lift), env(safe-area-inset-bottom));\n  max-height: calc(100% - var(--panel-lift) - 12px);\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  pointer-events: none;\n}\n\n.bottom-stack .panel {\n  position: relative;\n  top: auto;\n  right: auto;\n  flex: 0 1 auto;\n  min-height: 0;\n  align-self: flex-end;\n  width: min(340px, 100%);\n  transform-origin: bottom right;\n  /* A sheet that has been squeezed by a short screen scrolls instead of\n     letting its last row hang out over the panel below. */\n  overflow-y: auto;\n  overscroll-behavior: contain;\n  scrollbar-width: none;\n}\n\n/* With a sheet open the name is not wanted and, on a short screen, would sit\n   underneath it. */\n.chrome[data-sheet] .top-panel {\n  opacity: 0;\n  transform: translateY(-14px);\n  pointer-events: none !important;\n}\n\n/* The same sheets, a size smaller, so that on a phone held sideways the\n   colour panel fits without scrolling. */\n@media (max-height: 440px) {\n  .bottom-stack .panel:not(.menu) {\n    padding: 8px 10px;\n    gap: 4px;\n  }\n\n  .bottom-stack .step-button {\n    width: 34px;\n    height: 34px;\n    font-size: 18px;\n  }\n\n  .bottom-stack .step-reset {\n    padding: 6px 12px;\n  }\n}\n\n.bottom-stack .menu {\n  max-height: none;\n}\n\n.bottom-stack .panel.is-open {\n  animation-name: panel-in-up;\n}\n\n@keyframes panel-in-up {\n  from {\n    opacity: 0;\n    transform: translateY(8px) scale(0.96);\n  }\n  to {\n    opacity: 1;\n    transform: none;\n  }\n}\n\n/* Only its buttons take a touch. The bar and the clock are the film's to drag\n   through, so a finger that lands on them falls through to the picture's own\n   gesture surface, where the seek zone is. */\n.bottom-panel {\n  flex: none;\n  box-sizing: border-box;\n  padding: var(--bp-pad) 14px;\n  border-radius: 16px;\n  background: rgba(14, 14, 17, 0.9);\n  box-shadow:\n    inset 0 0 0 0.5px rgba(255, 255, 255, 0.1),\n    var(--shadow-deep);\n  backdrop-filter: blur(24px);\n  pointer-events: none;\n}\n\n.bottom-panel button {\n  pointer-events: auto;\n}\n\n/* Edge to edge, as the reference draws it, across the panel's padding. */\n.divider {\n  height: 1px;\n  margin: 8px -14px;\n  background: rgba(255, 255, 255, 0.12);\n}\n\n.control-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n}\n\n.group {\n  display: flex;\n  align-items: center;\n  gap: clamp(6px, 1.8vw, 12px);\n}\n\n/* Dark discs with a hairline rim. A button that is switched on fills with the\n   colours of the pill that brought the player up. */\n.round-button {\n  flex: none;\n  box-sizing: border-box;\n  width: var(--btn);\n  height: var(--btn);\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  padding: 0;\n  border: 0;\n  border-radius: 50%;\n  background: rgba(0, 0, 0, 0.55);\n  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.1);\n  color: #fff;\n  cursor: pointer;\n  transition:\n    transform 220ms var(--ease),\n    background 200ms var(--ease),\n    box-shadow 200ms var(--ease);\n}\n\n.round-button:active {\n  transform: scale(0.9);\n}\n\n.round-button svg {\n  width: 56%;\n  height: 56%;\n  display: block;\n  fill: none;\n  stroke: currentColor;\n  stroke-width: 1.8;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n}\n\n.round-button[aria-pressed='true'] {\n  background: linear-gradient(135deg, #592acb 0%, #0060df 100%);\n  box-shadow: 0 2px 10px rgba(89, 42, 203, 0.5);\n}\n\n.skip-button svg {\n  width: 66%;\n  height: 66%;\n  stroke-width: 1.7;\n}\n\n.skip-button text {\n  font-family: inherit;\n}\n\n/* The one light disc in the row. Pausing is this button and nothing else:\n   tapping the picture only brings the controls up or puts them away. */\n.play-button {\n  flex: none;\n  width: var(--play);\n  height: var(--play);\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  padding: 0;\n  border: 0;\n  border-radius: 50%;\n  background: #ececf0;\n  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);\n  color: #17171c;\n  cursor: pointer;\n  transition: transform 220ms var(--ease);\n}\n\n.play-button:active {\n  transform: scale(0.92);\n}\n\n.play-button svg {\n  width: 46%;\n  height: 46%;\n  display: block;\n  fill: currentColor;\n  stroke: currentColor;\n  stroke-width: 2.4;\n  stroke-linejoin: round;\n  stroke-linecap: round;\n}\n\n.seek-area {\n  --progress: 0%;\n  position: relative;\n  flex: 1;\n  min-width: 0;\n  display: flex;\n  align-items: center;\n}\n\n/* The scrub time rides the tip of the line rather than sitting in the middle. */\n.seek-time {\n  position: absolute;\n  bottom: calc(100% + 12px);\n  left: var(--progress);\n  transform: translateX(-50%) scale(0.94);\n  padding: 4px 10px;\n  border-radius: 10px;\n  background: rgba(20, 19, 26, 0.82);\n  box-shadow: var(--shadow-soft);\n  font-size: 14px;\n  font-variant-numeric: tabular-nums;\n  white-space: nowrap;\n  opacity: 0;\n  transition:\n    opacity 160ms var(--ease),\n    transform 220ms var(--ease);\n  pointer-events: none;\n}\n\n.seekbar.is-scrubbing .seek-time {\n  opacity: 1;\n  transform: translateX(-50%) scale(1);\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .chrome,\n  .top-panel,\n  .bottom-stack,\n  .toast,\n  .cue,\n  .button,\n  .round-button,\n  .chip,\n  .playlist-button,\n  .step-button,\n  .play-button,\n  .seek-time,\n  .seek-thumb {\n    transition-duration: 1ms;\n  }\n\n  .skip-feedback,\n  .intro-skip {\n    transition-duration: 1ms;\n  }\n\n  .panel.is-open,\n  .feed-loader,\n  .skip-ripple.is-rippling,\n  .is-visible .skip-arrow {\n    animation: none;\n  }\n\n  .is-visible .skip-arrow {\n    opacity: 1;\n  }\n}\n";
  player_default += "\n:host {\n  --accent: #ff1a7a;\n  --accent-soft: #ff6ad5;\n  --sheet-bg: rgba(0, 0, 0, 0.92);\n  --panel-lift: 0px;\n  --bp-h: calc(26px + var(--row1) + 8px + var(--play) + 14px);\n  font-family: Roboto, system-ui, sans-serif;\n}\n\n.top-panel {\n  top: 0;\n  left: 0;\n  right: 0;\n  padding: max(8px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) 22px max(8px, env(safe-area-inset-left));\n  border-radius: 0;\n  background: linear-gradient(to bottom, rgba(0, 0, 0, 0.8), rgba(0, 0, 0, 0));\n  box-shadow: none;\n  backdrop-filter: none;\n  gap: 4px;\n}\n\n.title {\n  font-size: 17px;\n  font-weight: 500;\n}\n\n.meta {\n  display: none !important;\n}\n\n.button {\n  width: 46px;\n  height: 46px;\n  background: transparent;\n}\n\n.button svg {\n  width: 26px;\n  height: 26px;\n  stroke-width: 2;\n}\n\n.button[aria-pressed='true'] {\n  color: var(--accent);\n}\n\n.button.is-filled svg {\n  fill: currentColor;\n  stroke: none;\n}\n\n.bottom-stack {\n  left: 0;\n  right: 0;\n  bottom: 0;\n  max-height: 100%;\n  gap: 0;\n}\n\n.bottom-panel {\n  padding: 26px max(14px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));\n  border-radius: 0;\n  background: linear-gradient(to top, rgba(0, 0, 0, 0.85), rgba(0, 0, 0, 0));\n  box-shadow: none;\n  backdrop-filter: none;\n}\n\n.divider {\n  display: none;\n}\n\n.control-row {\n  margin-top: 8px;\n}\n\n.control-row .side-group {\n  flex: 1 1 0;\n}\n\n.control-row .side-group.is-end {\n  justify-content: flex-end;\n}\n\n.time {\n  min-width: 64px;\n  font-size: 15px;\n}\n\n.seek-track {\n  height: 3px;\n  border-radius: 2px;\n  background: rgba(255, 255, 255, 0.35);\n  overflow: visible;\n}\n\n.seek-fill {\n  background: var(--accent);\n}\n\n.seek-thumb {\n  width: 22px;\n  height: 22px;\n  margin: -11px 0 0 -11px;\n  background: var(--accent-soft);\n  box-shadow: none;\n}\n\n.round-button,\n.round-button[aria-pressed='true'] {\n  background: transparent;\n  box-shadow: none;\n}\n\n.round-button svg {\n  width: 64%;\n  height: 64%;\n  stroke-width: 2;\n}\n\n.round-button[aria-pressed='true'] {\n  color: var(--accent);\n}\n\n.play-button {\n  background: transparent;\n  box-shadow: none;\n  color: #fff;\n}\n\n.play-button svg {\n  width: 60%;\n  height: 60%;\n}\n\n.panel {\n  border-radius: 0;\n  background: var(--sheet-bg);\n  box-shadow: none;\n  backdrop-filter: none;\n}\n\n.bottom-stack .panel {\n  align-self: stretch;\n  width: 100%;\n  max-height: 72vh;\n  box-sizing: border-box;\n  border-radius: 18px 18px 0 0;\n  padding: 18px max(20px, env(safe-area-inset-right)) max(18px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));\n}\n\n@media (orientation: landscape) {\n  .bottom-stack .panel,\n  .bottom-stack .menu {\n    position: fixed;\n    top: 0;\n    right: 0;\n    bottom: 0;\n    left: auto;\n    width: min(46vw, 560px);\n    max-height: none;\n    border-radius: 0;\n    padding: max(20px, env(safe-area-inset-top)) max(24px, env(safe-area-inset-right)) 24px 28px;\n    transform-origin: right center;\n  }\n\n  .bottom-stack .panel.is-open {\n    animation-name: sheet-in-right;\n  }\n\n  .chrome[data-sheet] .bottom-panel {\n    opacity: 0;\n    pointer-events: none !important;\n  }\n\n  .chrome[data-sheet] .bottom-panel button {\n    pointer-events: none !important;\n  }\n}\n\n@keyframes sheet-in-right {\n  from {\n    opacity: 0;\n    transform: translateX(28px);\n  }\n  to {\n    opacity: 1;\n    transform: none;\n  }\n}\n\n.menu {\n  gap: 22px;\n}\n\n.menu[data-view='av'] .menu-row:not([data-section='av']),\n.menu[data-view='subs'] .menu-row:not([data-section='subs']) {\n  display: none;\n}\n\n.menu-label {\n  padding-left: 0;\n  font-size: 21px;\n  font-weight: 700;\n  letter-spacing: 0;\n  text-transform: none;\n  color: #fff;\n}\n\n.menu-note {\n  padding: 4px 0;\n  font-size: 14px;\n}\n\n.chips {\n  gap: 8px;\n  padding: 0;\n  background: transparent;\n}\n\n.chip {\n  height: 38px;\n  border-radius: 19px;\n  background: rgba(255, 255, 255, 0.08);\n  font-size: 15px;\n}\n\n.chip[aria-pressed='true'] {\n  background: var(--accent);\n  box-shadow: none;\n}\n\n.menu-row[data-list] .chips {\n  flex-direction: column;\n  flex-wrap: nowrap;\n  gap: 0;\n}\n\n.menu-row[data-list] .chip {\n  display: flex;\n  align-items: center;\n  gap: 18px;\n  height: auto;\n  min-height: 50px;\n  padding: 6px 2px;\n  border-radius: 0;\n  background: transparent;\n  font-size: 17px;\n  font-weight: 400;\n  text-align: left;\n  white-space: normal;\n}\n\n.menu-row[data-list] .chip::before {\n  content: '';\n  flex: none;\n  box-sizing: border-box;\n  width: 22px;\n  height: 22px;\n  border-radius: 50%;\n  border: 2.5px solid #7d7f93;\n}\n\n.menu-row[data-list] .chip[aria-pressed='true'] {\n  background: transparent;\n  font-weight: 400;\n}\n\n.menu-row[data-list] .chip[aria-pressed='true']::before {\n  border-color: var(--accent);\n  background: radial-gradient(circle, var(--accent) 0 42%, transparent 47%);\n}\n\n.menu-cells {\n  margin-top: 6px;\n  border-top: 1px solid rgba(255, 255, 255, 0.14);\n  border-radius: 0;\n  background: transparent;\n}\n\n.menu-cell {\n  min-height: 52px;\n  padding: 0 2px;\n  font-size: 17px;\n}\n\n.menu-cell + .menu-cell::before {\n  display: none;\n}\n\n.switch {\n  box-sizing: border-box;\n  width: 22px;\n  height: 22px;\n  border-radius: 4px;\n  border: 2.5px solid #7d7f93;\n  background: transparent;\n}\n\n.switch::after {\n  top: 1px;\n  left: 5px;\n  width: 6px;\n  height: 11px;\n  border-radius: 0;\n  border: solid #fff;\n  border-width: 0 2.5px 2.5px 0;\n  background: none;\n  box-shadow: none;\n  opacity: 0;\n  transform: rotate(45deg);\n}\n\n.menu-cell[aria-checked='true'] .switch {\n  border-color: var(--accent);\n  background: var(--accent);\n}\n\n.menu-cell[aria-checked='true'] .switch::after {\n  opacity: 1;\n  transform: rotate(45deg);\n}\n\n.step-button {\n  border-radius: 50%;\n  background: rgba(255, 255, 255, 0.1);\n}\n\n.step-reset {\n  background: var(--accent);\n}\n\n.toast {\n  border-radius: 6px;\n  background: rgba(0, 0, 0, 0.75);\n  backdrop-filter: none;\n}\n\n.scrub-hud {\n  position: absolute;\n  top: 50%;\n  left: 50%;\n  transform: translate(-50%, -50%);\n  text-align: center;\n  font-variant-numeric: tabular-nums;\n  font-weight: 700;\n  line-height: 1.1;\n  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.9);\n  opacity: 0;\n  pointer-events: none;\n  transition: opacity 120ms var(--ease);\n}\n\n.scrub-hud.is-visible {\n  opacity: 1;\n}\n\n.scrub-time {\n  font-size: clamp(44px, 9vmin, 84px);\n}\n\n.scrub-delta {\n  font-size: clamp(30px, 6vmin, 56px);\n}\n";
  player_default += "\n.time-total {\n  padding: 8px 0 8px 8px;\n  border: 0;\n  background: transparent;\n  color: inherit;\n  font: inherit;\n  font-size: 15px;\n  text-align: right;\n  cursor: pointer;\n  pointer-events: auto;\n}\n\n.slider-line {\n  display: flex;\n  align-items: center;\n  gap: 14px;\n}\n\n.slider {\n  flex: 1;\n  min-width: 0;\n  height: 34px;\n  margin: 0;\n  background: transparent;\n  accent-color: var(--accent);\n  touch-action: none;\n  -webkit-appearance: none;\n  appearance: none;\n}\n\n.slider::-moz-range-track {\n  height: 3px;\n  border-radius: 2px;\n  background: rgba(255, 255, 255, 0.3);\n}\n\n.slider::-moz-range-progress {\n  height: 3px;\n  border-radius: 2px;\n  background: var(--accent);\n}\n\n.slider::-moz-range-thumb {\n  width: 22px;\n  height: 22px;\n  border: 0;\n  border-radius: 50%;\n  background: var(--accent);\n}\n\n.slider::-webkit-slider-runnable-track {\n  height: 3px;\n  border-radius: 2px;\n  background: rgba(255, 255, 255, 0.3);\n}\n\n.slider::-webkit-slider-thumb {\n  width: 22px;\n  height: 22px;\n  margin-top: -9.5px;\n  border-radius: 50%;\n  background: var(--accent);\n  -webkit-appearance: none;\n}\n\n.slider-value {\n  flex: none;\n  min-width: 70px;\n  text-align: right;\n  font-size: 17px;\n  font-variant-numeric: tabular-nums;\n}\n";
  player_default += "\n.chrome[data-locked] {\n  display: none !important;\n}\n\n.intro-skip[data-locked] {\n  display: none !important;\n}\n\n.lock-float {\n  position: absolute;\n  left: max(14px, env(safe-area-inset-left));\n  bottom: max(12px, env(safe-area-inset-bottom));\n  width: var(--btn);\n  height: var(--btn);\n  display: none;\n  align-items: center;\n  justify-content: center;\n  padding: 0;\n  border: 0;\n  border-radius: 50%;\n  background: transparent;\n  filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.8));\n  transition: opacity 0.3s ease;\n  color: #fff;\n  cursor: pointer;\n  pointer-events: auto;\n}\n\n.lock-float.is-visible {\n  display: flex;\n}\n.lock-float.is-faded {\n  opacity: 0;\n  pointer-events: none;\n}\n.track-step svg {\n  width: 54%;\n  height: 54%;\n  fill: currentColor;\n}\n.track-step[data-off] {\n  opacity: 0.35;\n}\n.speed-hud {\n  position: absolute;\n  top: calc(max(10px, env(safe-area-inset-top)) + 72px);\n  left: 50%;\n  transform: translateX(-50%);\n  display: flex;\n  align-items: center;\n  gap: 14px;\n  white-space: nowrap;\n  color: #fff;\n  font-size: 24px;\n  font-weight: 500;\n  letter-spacing: 0.01em;\n  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.8);\n  opacity: 0;\n  pointer-events: none;\n  transition: opacity 160ms ease;\n}\n.speed-hud.is-visible {\n  opacity: 1;\n}\n.speed-hud svg {\n  width: 24px;\n  height: 24px;\n  flex: none;\n  fill: rgba(255, 255, 255, 0.55);\n  filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.7));\n}\n@media (max-height: 440px) {\n  .speed-hud {\n    top: calc(max(8px, env(safe-area-inset-top)) + 60px);\n    font-size: 20px;\n  }\n}\n.playlist-button,\n.playlist-button[aria-pressed='true'] {\n  background: transparent;\n  padding: 0 4px;\n  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.8);\n}\n.playlist-button[aria-pressed='true'] {\n  color: var(--accent);\n}\n.picture-icon {\n  width: 22px;\n  height: 22px;\n  display: block;\n  border-radius: 50%;\n  background: conic-gradient(from 0deg, #bdbdbd 0deg, #ffffff 58deg, #ffffff 60deg, #e2e2e2 60deg, #a8a8a8 150deg, #6e6e6e 240deg, #9a9a9a 240deg, #7c7c7c 300deg, #909090 330deg, #bdbdbd 360deg);\n  -webkit-mask: radial-gradient(closest-side, transparent 47%, #000 49%, #000 98%, transparent 100%);\n  mask: radial-gradient(closest-side, transparent 47%, #000 49%, #000 98%, transparent 100%);\n}\n\n.lock-float svg {\n  width: 62%;\n  height: 62%;\n  display: block;\n  fill: none;\n  stroke: currentColor;\n  stroke-width: 2;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n}\n";
  player_default += "\n.font-select {\n  display: flex;\n  align-items: center;\n  gap: 12px;\n  width: 100%;\n  min-height: 50px;\n  padding: 0 4px;\n  border: 0;\n  border-bottom: 1px solid rgba(255, 255, 255, 0.2);\n  background: transparent;\n  color: #fff;\n  font-size: 19px;\n  text-align: left;\n  cursor: pointer;\n}\n\n.font-select-name {\n  flex: 1;\n  min-width: 0;\n  overflow: hidden;\n  white-space: nowrap;\n  text-overflow: ellipsis;\n}\n\n.font-select-chevron {\n  flex: none;\n  width: 0;\n  height: 0;\n  border-left: 6px solid transparent;\n  border-right: 6px solid transparent;\n  border-top: 7px solid #fff;\n  transition: transform 160ms var(--ease);\n}\n\n.font-select[aria-expanded='true'] .font-select-chevron {\n  transform: rotate(180deg);\n}\n\n.font-options {\n  display: none;\n  flex-direction: column;\n  margin-top: 6px;\n  border-radius: 10px;\n  background: rgba(255, 255, 255, 0.06);\n  overflow: hidden;\n}\n\n.font-options.is-open {\n  display: flex;\n}\n\n.font-option {\n  display: flex;\n  align-items: center;\n  gap: 12px;\n  min-height: 48px;\n  padding: 0 14px;\n  border: 0;\n  background: transparent;\n  color: #fff;\n  font-size: 18px;\n  text-align: left;\n  cursor: pointer;\n}\n\n.font-option + .font-option {\n  border-top: 1px solid rgba(255, 255, 255, 0.08);\n}\n\n.font-option[aria-pressed='true'] {\n  color: var(--accent);\n}\n\n.font-option-name {\n  flex: 1;\n  min-width: 0;\n  overflow: hidden;\n  white-space: nowrap;\n  text-overflow: ellipsis;\n}\n\n.font-option-tag {\n  flex: none;\n  font-family: Roboto, system-ui, sans-serif;\n  font-size: 12px;\n  color: rgba(235, 235, 245, 0.5);\n}\n\n.font-option-load {\n  color: rgba(235, 235, 245, 0.85);\n  font-family: Roboto, system-ui, sans-serif;\n  font-size: 16px;\n}\n";
  player_default += "\n.lang-summary {\n  flex: 1;\n  min-width: 0;\n  overflow: hidden;\n  white-space: nowrap;\n  text-overflow: ellipsis;\n  font-size: 17px;\n  text-decoration: underline;\n  text-underline-offset: 3px;\n}\n\n.lang-list {\n  display: flex;\n  flex-direction: column;\n  max-height: 50vh;\n  overflow-y: auto;\n  overscroll-behavior: contain;\n}\n\n.lang-item {\n  display: flex;\n  align-items: center;\n  gap: 16px;\n  min-height: 48px;\n  padding: 0 14px;\n  border: 0;\n  background: transparent;\n  color: #fff;\n  font: inherit;\n  font-size: 17px;\n  text-align: left;\n  cursor: pointer;\n}\n\n.lang-item + .lang-item {\n  border-top: 1px solid rgba(255, 255, 255, 0.06);\n}\n\n.lang-check {\n  position: relative;\n  flex: none;\n  box-sizing: border-box;\n  width: 22px;\n  height: 22px;\n  border-radius: 4px;\n  border: 2.5px solid #7d7f93;\n}\n\n.lang-item[aria-pressed='true'] .lang-check {\n  border-color: var(--accent);\n  background: var(--accent);\n}\n\n.lang-item[aria-pressed='true'] .lang-check::after {\n  content: '';\n  position: absolute;\n  left: 5px;\n  top: 1px;\n  width: 6px;\n  height: 11px;\n  border: solid #fff;\n  border-width: 0 2.5px 2.5px 0;\n  transform: rotate(45deg);\n}\n\n.lang-name {\n  flex: 1;\n  min-width: 0;\n}\n\n.lang-rank {\n  flex: none;\n  min-width: 22px;\n  height: 22px;\n  border-radius: 11px;\n  background: var(--accent);\n  color: #fff;\n  font-size: 13px;\n  font-weight: 700;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n}\n\n.lang-rank:empty {\n  display: none;\n}\n\n.lang-actions {\n  display: flex;\n  padding: 8px 14px 12px;\n  border-top: 1px solid rgba(255, 255, 255, 0.08);\n}\n\n.lang-clear {\n  padding: 6px 0;\n  border: 0;\n  background: transparent;\n  color: var(--accent);\n  font: inherit;\n  font-size: 15px;\n  font-weight: 600;\n  letter-spacing: 0.04em;\n  text-transform: uppercase;\n  cursor: pointer;\n}\n";
  player_default += "\n.chrome[data-sheet] ~ .intro-skip {\n  display: none !important;\n}\n";

  // src/content/session.js
  var PLAYER_API_MARKERS = [
    "getAvailableQualityLevels",
    "setPlaybackQualityRange",
    "getOption",
    "levels"
  ];
  var STALL_GRACE_MS = 400;
  var EMPTIED_GRACE_MS = 6e3;
  var NETWORK_EMPTY = 0;
  var RECOVER_DELAY_MS = 250;
  var MAX_REPINS = 240;
  var COMPACT_SCREEN_SHARE = 0.6;
  var TURN_GRACE_MS = 1500;
  var STAGE_STYLE = {
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100vh",
    margin: "0",
    padding: "0",
    border: "0",
    display: "flex",
    "align-items": "center",
    "justify-content": "center",
    overflow: "hidden",
    background: "#000",
    "z-index": "2147483646"
  };
  var VIDEO_STYLE = {
    position: "relative",
    left: "0",
    top: "0",
    right: "auto",
    bottom: "auto",
    float: "none",
    width: "100%",
    height: "100%",
    "max-width": "none",
    "max-height": "none",
    "min-width": "0",
    "min-height": "0",
    margin: "0",
    padding: "0",
    border: "0",
    display: "block",
    "object-fit": "contain",
    "object-position": "50% 50%",
    background: "#000",
    "transform-origin": "center center"
  };
  var VIDEO_STYLE_KEYS = Object.keys(VIDEO_STYLE).concat([
    "transform",
    "filter"
  ]);
  var captureVideoState = (video) => ({
    cssText: video.style.cssText,
    hasControlsAttribute: video.hasAttribute("controls"),
    playbackRate: video.playbackRate,
    volume: video.volume,
    isMuted: video.muted,
    parent: video.parentNode,
    nextSibling: video.nextSibling
  });
  var restoreVideoState = (video, state) => {
    video.style.cssText = state.cssText;
    if (state.hasControlsAttribute) video.setAttribute("controls", "");
    else video.removeAttribute("controls");
    video.playbackRate = state.playbackRate;
    video.volume = state.volume;
    video.muted = state.isMuted;
  };
  var auditRestore = (video, state) => {
    const isSameParent = video.parentNode === state.parent;
    const isSameSibling = video.nextSibling === state.nextSibling;
    if (isSameParent && isSameSibling) return true;
    console.warn("Video2Player: video was not restored to its original position", {
      isSameParent,
      isSameSibling
    });
    return false;
  };
  var readStyle = (video) => {
    const seen = {};
    for (const name of VIDEO_STYLE_KEYS) {
      seen[name] = video.style.getPropertyValue(name);
    }
    return seen;
  };
  var isSameStyle = (first, second) => {
    if (first === null) return false;
    return VIDEO_STYLE_KEYS.every((name) => first[name] === second[name]);
  };
  var requestFullscreen = async (element) => {
    if (!document.fullscreenEnabled) return false;
    try {
      await element.requestFullscreen();
      return true;
    } catch (error) {
      console.warn("Video2Player: fullscreen refused", error);
      return false;
    }
  };
  var isBackgrounded = () => document.hidden || !document.hasFocus();
  var readOrientation = () => {
    const type = window.screen.orientation?.type;
    if (type) return type.split("-")[0];
    return window.innerWidth > window.innerHeight ? "landscape" : "portrait";
  };
  var isSmallerThanScreen = () => {
    const screenArea = window.screen.width * window.screen.height;
    if (screenArea === 0) return false;
    const viewArea = window.innerWidth * window.innerHeight;
    return viewArea < screenArea * COMPACT_SCREEN_SHARE;
  };
  var createScope = () => {
    const undos = [];
    const timers = /* @__PURE__ */ new Set();
    const listen = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      undos.push(() => target.removeEventListener(type, handler, options));
    };
    const later = (handler, delay) => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        handler();
      }, delay);
      timers.add(timer);
      return timer;
    };
    const cancel = (timer) => {
      clearTimeout(timer);
      timers.delete(timer);
    };
    const dispose = () => {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      for (const undo of undos) undo();
      undos.length = 0;
    };
    return { listen, later, cancel, dispose };
  };
  var SWITCH_WINDOW_MS = 2e4;
  var SWITCH_POLL_MS = 500;
  var REOPEN_KEY = "iris-reopen";
  var REOPEN_WINDOW_MS = 3e4;
  var markReopen = () => {
    try {
      sessionStorage.setItem(REOPEN_KEY, String(Date.now()));
    } catch {
    }
  };
  var clearReopen = () => {
    try {
      sessionStorage.removeItem(REOPEN_KEY);
    } catch {
    }
  };
  var takeReopen = () => {
    try {
      const at = Number(sessionStorage.getItem(REOPEN_KEY));
      sessionStorage.removeItem(REOPEN_KEY);
      return Number.isFinite(at) && at > 0 && Date.now() - at < REOPEN_WINDOW_MS;
    } catch {
      return false;
    }
  };
  var isLiveVideo = (video) => video.readyState > 0 || video.currentSrc !== "" || video.srcObject !== null;
  var watchForTeardown = (video, scope, onTornDown) => {
    let pending2 = null;
    const revive = () => {
      if (pending2 === null) return;
      scope.cancel(pending2);
      pending2 = null;
    };
    const LIFE_SIGNS = [
      "loadstart",
      "loadedmetadata",
      "progress",
      "seeked",
      "canplay",
      "playing"
    ];
    for (const name of LIFE_SIGNS) {
      scope.listen(video, name, revive);
    }
    scope.listen(video, "emptied", () => {
      revive();
      pending2 = scope.later(() => {
        pending2 = null;
        const isEmpty = video.networkState === NETWORK_EMPTY;
        if (video.readyState > 0 || !isEmpty) return;
        console.warn("Video2Player: the video was torn down, backing out");
        onTornDown();
      }, EMPTIED_GRACE_MS);
    });
  };
  var createSession = (firstVideo, { onExit, settings, onPersist }) => {
    const stage = document.createElement("div");
    const ui = createShadowHost(player_default);
    const scope = createScope();
    const layers = {
      warm: el("div", { class: "layer warm" }),
      dim: el("div", { class: "layer dim" })
    };
    const loader = el("div", { class: "feed-loader", hidden: "" });
    let isActive = false;
    let isStepping = false;
    let shown = null;
    let lastVideo = firstVideo;
    let relayoutFrame = 0;
    let unlockPageFullscreen = () => {
    };
    let lastTurnAt = -Infinity;
    let heldOrientation = readOrientation();
    const readScreen = () => {
      const isFullscreen = document.fullscreenElement === stage;
      return {
        isFullscreen,
        isCompact: !isFullscreen && isSmallerThanScreen()
      };
    };
    const isTurning = () => performance.now() - lastTurnAt < TURN_GRACE_MS || readOrientation() !== heldOrientation;
    const relayout = () => {
      relayoutFrame = 0;
      if (shown) shown.relayout();
    };
    const scheduleRelayout = () => {
      if (relayoutFrame !== 0) return;
      relayoutFrame = requestAnimationFrame(relayout);
    };
    const actions = { exit: () => {
    }, step: () => {
    }, fullscreen: () => {
    } };
    let expectingUntil = 0;
    const retired = /* @__PURE__ */ new WeakSet();
    const isOutside = (node) => !stage.contains(node);
    const isWorthAdopting = (candidate, current) => !hasAdAncestor(candidate) && !(isShortClip(candidate) && !isShortClip(current));
    const pageVideos = () => Array.from(document.querySelectorAll("video")).filter((candidate) => isOutside(candidate) && !retired.has(candidate));
    const replaceVideo = (next) => {
      if (!isActive || isStepping || shown === null || shown.video === next || !next.isConnected || retired.has(next)) return;
      retired.add(shown.video);
      shown.release();
      shown = show(next, { shouldPlay: true, isChromeShown: false });
      expectingUntil = 0;
      clearReopen();
      scheduleRelayout();
    };
    const expectSwitch = () => {
      expectingUntil = performance.now() + SWITCH_WINDOW_MS;
      markReopen();
      const known = new Set(pageVideos().filter(isLiveVideo));
      const poll = () => {
        if (!isActive || shown === null || performance.now() > expectingUntil) return;
        const fresh = pageVideos().find((candidate) => candidate !== shown.video && isLiveVideo(candidate) && !known.has(candidate) && candidate.readyState > 0 && isWorthAdopting(candidate, shown.video));
        if (fresh !== void 0) {
          replaceVideo(fresh);
          return;
        }
        scope.later(poll, SWITCH_POLL_MS);
      };
      scope.later(poll, SWITCH_POLL_MS);
    };
    const show = (video, { shouldPlay, isChromeShown }) => {
      const state = captureVideoState(video);
      const playerHost = findApiAncestor(video, PLAYER_API_MARKERS);
      const anchor = document.createComment("video2player");
      VIDEO_ANCHORS.set(video, anchor);
      const own = createScope();
      let styleGuard = null;
      let pinnedStyle = null;
      let repinCount = 0;
      let overlay = null;
      const pin = () => {
        if (isSameStyle(pinnedStyle, readStyle(video))) return;
        repinCount += 1;
        if (repinCount > MAX_REPINS) {
          if (styleGuard) styleGuard.disconnect();
          styleGuard = null;
          console.warn(
            "Video2Player: the site keeps rewriting the video, leaving it"
          );
          return;
        }
        pinStyle(video, VIDEO_STYLE);
        if (overlay) overlay.repin();
        pinnedStyle = readStyle(video);
      };
      video.replaceWith(anchor);
      video.removeAttribute("controls");
      pin();
      styleGuard = new MutationObserver(pin);
      styleGuard.observe(video, {
        attributes: true,
        attributeFilter: ["style", "width", "height"]
      });
      stage.prepend(video);
      watchForTeardown(video, own, () => {
        const other = pageVideos().find((candidate) => candidate !== video && isLiveVideo(candidate) && isWorthAdopting(candidate, video));
        if (other !== void 0) replaceVideo(other);
        else actions.exit();
      });
      own.listen(video, "ended", expectSwitch);
      const shouldAdopt = () => performance.now() < expectingUntil || !isLiveVideo(video);
      const watchCandidate = (candidate) => {
        if (candidate === video || !isOutside(candidate) || retired.has(candidate)) return;
        const consider = () => {
          if (shown === null || shown.video !== video || !shouldAdopt()) return;
          if (candidate.readyState === 0 || !isWorthAdopting(candidate, video)) return;
          replaceVideo(candidate);
        };
        own.listen(candidate, "loadedmetadata", consider);
        own.listen(candidate, "playing", consider);
        if (isLiveVideo(candidate)) consider();
      };
      const adoptions = new MutationObserver((records) => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (node.nodeType !== 1) continue;
            if (node.tagName === "VIDEO") watchCandidate(node);
            else for (const inner of node.querySelectorAll("video")) watchCandidate(inner);
          }
        }
      });
      adoptions.observe(document.documentElement, { childList: true, subtree: true });
      own.listen(video, "loadedmetadata", scheduleRelayout);
      own.listen(video, "resize", scheduleRelayout);
      overlay = createOverlay({
        video,
        stage,
        shadow: ui.shadow,
        layers,
        onExit: () => {
          clearReopen();
          actions.exit();
        },
        onExpectSwitch: () => expectSwitch(),
        settings,
        onPersist,
        playerHost,
        onFeedStep: (direction) => actions.step(direction),
        onFullscreen: () => actions.fullscreen(),
        isChromeShown
      });
      overlay.setScreen(readScreen());
      own.later(() => {
        if (shouldPlay && video.paused) video.play().catch(() => {
        });
      }, STALL_GRACE_MS);
      const release = () => {
        adoptions.disconnect();
        own.dispose();
        if (styleGuard) styleGuard.disconnect();
        styleGuard = null;
        overlay.destroy();
        restoreVideoState(video, state);
        if (anchor.isConnected) anchor.replaceWith(video);
        else video.remove();
        auditRestore(video, state);
      };
      lastVideo = video;
      return {
        video,
        release,
        notify: (text) => overlay.notify(text),
        showControls: () => overlay.showControls(),
        relayout: () => {
          pin();
          overlay.setScreen(readScreen());
          overlay.relayout();
        }
      };
    };
    const exit = () => {
      if (!isActive) return;
      isActive = false;
      if (relayoutFrame !== 0) cancelAnimationFrame(relayoutFrame);
      relayoutFrame = 0;
      scope.dispose();
      unlockPageFullscreen();
      if (document.fullscreenElement === stage) {
        document.exitFullscreen().catch(() => {
        });
      }
      if (shown) shown.release();
      shown = null;
      stage.remove();
      onExit(lastVideo);
    };
    const step = async (direction) => {
      if (isStepping || shown === null) return;
      isStepping = true;
      const previous = shown.video;
      const previousSource = previous.currentSrc;
      shown.release();
      shown = null;
      loader.hidden = false;
      stepFeed(findFeedScroller(previous), direction);
      const next = await waitForNextVideo(previous, previousSource);
      loader.hidden = true;
      isStepping = false;
      if (!isActive) return;
      const target = next ?? (previous.isConnected ? previous : null);
      if (target === null) {
        exit();
        return;
      }
      shown = show(target, { shouldPlay: true, isChromeShown: false });
      if (next === null) shown.notify("No more videos this way");
      scheduleRelayout();
    };
    actions.exit = exit;
    actions.step = step;
    actions.fullscreen = () => {
      requestFullscreen(stage).then(scheduleRelayout);
    };
    const openStage = () => {
      stage.dataset.video2playerStage = "";
      pinStyle(stage, STAGE_STYLE);
      stage.append(ui.host);
      ui.shadow.append(layers.warm, layers.dim, loader);
      document.body.append(stage);
    };
    const restoreFullscreen = () => {
      if (document.fullscreenElement === stage) return;
      requestFullscreen(stage).then(scheduleRelayout);
    };
    const watchForReturn = () => {
      const noteTurn = () => {
        lastTurnAt = performance.now();
        scheduleRelayout();
      };
      scope.listen(document, "fullscreenchange", () => {
        scheduleRelayout();
        if (document.fullscreenElement === stage) {
          heldOrientation = readOrientation();
          return;
        }
        scope.later(() => {
          if (!isActive) return;
          if (isBackgrounded()) return;
          if (isTurning()) {
            heldOrientation = readOrientation();
            if (shown) shown.showControls();
            return;
          }
          exit();
        }, RECOVER_DELAY_MS);
      });
      scope.listen(document, "visibilitychange", () => {
        if (document.hidden) return;
        scope.later(() => {
          if (!isActive) return;
          restoreFullscreen();
          scheduleRelayout();
        }, RECOVER_DELAY_MS);
      });
      scope.listen(window, "resize", scheduleRelayout);
      scope.listen(window, "orientationchange", noteTurn);
      if (window.screen.orientation) {
        scope.listen(window.screen.orientation, "change", noteTurn);
      }
    };
    const enter = async () => {
      if (isActive) return false;
      isActive = true;
      unlockPageFullscreen = lockPageFullscreen();
      openStage();
      shown = show(firstVideo, {
        shouldPlay: !firstVideo.paused,
        isChromeShown: firstVideo.paused
      });
      watchForReturn();
      await requestFullscreen(stage);
      scheduleRelayout();
      return true;
    };
    return {
      enter,
      exit,
      stage,
      shadow: ui.shadow,
      layers,
      isActive: () => isActive,
      notify: (text) => shown?.notify(text)
    };
  };

  // src/content/index.js
  var PERSIST_DELAY_MS = 400;
  var resolveHosts = () => {
    const hosts = [location.host];
    if (window.top === window) return hosts;
    try {
      hosts.push(window.top.location.host);
    } catch {
      if (document.referrer !== "") {
        try {
          hosts.push(new URL(document.referrer).host);
        } catch (error) {
          console.error("Video2Player: unreadable referrer", error);
        }
      }
    }
    return hosts;
  };
  var isDocumentSupported = () => document.contentType === "text/html" && location.protocol !== "about:" && location.protocol !== "moz-extension:";
  var start = async () => {
    if (!isDocumentSupported()) return;
    listenStepBridge();
    try {
      hookHlsPrototype();
    } catch (error) {
      console.warn("Video2Player: could not watch hls.js", error);
    }
    const hosts = resolveHosts();
    let session = null;
    let current = await readSettings();
    let persistTimer = null;
    const badge = createBadge();
    let pendingPatch = {};
    const persist = (patch) => {
      current = { ...current, ...patch };
      pendingPatch = { ...pendingPatch, ...patch };
      if (persistTimer !== null) clearTimeout(persistTimer);
      persistTimer = setTimeout(() => {
        persistTimer = null;
        const toWrite = pendingPatch;
        pendingPatch = {};
        writeSettings(toWrite);
      }, PERSIST_DELAY_MS);
    };
    badge.onActivate = async (video) => {
      if (session) return;
      badge.hide();
      session = createSession(video, {
        settings: current,
        onPersist: persist,
        // A feed may have moved on while the player was open, so the badge goes
        // back on whichever video the player was showing last.
        onExit: (lastVideo) => {
          session = null;
          if (lastVideo?.isConnected) badge.show(lastVideo);
          else badge.hide();
          watcher.reset();
        }
      });
      await session.enter();
    };
    const watcher = createVideoWatcher((primary) => {
      if (session) return;
      if (primary && takeReopen()) {
        askParent("query");
        badge.onActivate(primary).then(() => {
          if (session && document.fullscreenElement === null) session.notify("Tap ⛶ for full screen");
        });
        return;
      }
      if (primary) badge.show(primary);
      else badge.hide();
    });
    const apply = (settings) => {
      const isEnabled = hosts.every((host) => isHostEnabled(settings, host));
      if (isEnabled) {
        watcher.start();
      } else {
        watcher.stop();
        badge.hide();
      }
    };
    apply(current);
    onSettingsChanged((next) => {
      current = next;
      apply(next);
    });
    browser.runtime.onMessage.addListener((message) => {
      if (message?.type !== "query-state") return false;
      return countWithFrames(FRAME_COUNT_WAIT_MS).then((videoCount) => ({ videoCount }));
    });
  };
  start().catch((error) => {
    console.error("Video2Player: failed to start", error);
  });
})();
