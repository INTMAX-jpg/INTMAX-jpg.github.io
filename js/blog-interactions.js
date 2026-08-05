const interactionConfig = {
  repo: "INTMAX-jpg/INTMAX-jpg.github.io",
  likeStorageKey: "ZIXI_BLOG_LOCAL_LIKES",
  siteLikeStorageKey: "ZIXI_SITE_LIKE_COUNT",
  siteLikeClientKey: "ZIXI_SITE_LIKE_CLIENT_ID",
  siteLikesTable: "site_likes",
  commentsTable: "post_comments",
  siteCommentsTable: "site_comments",
  siteCommentLikesTable: "site_comment_likes",
};

const authorEditorConfig = {
  owner: "INTMAX-jpg",
  repo: "INTMAX-jpg.github.io",
  branch: "main",
  manifestPath: "data/zixi-posts/manifest.json",
  sourceDir: "data/zixi-posts",
  imageDir: "images/post-assets",
};

const authConfig = {
  supabaseUrl: "https://lfjmmzvabkpneglaevvi.supabase.co",
  supabaseKey: "sb_publishable_H5yhsQ854nw7VJuQXS1EJg_PYdGaMyC",
};

const analyticsConfig = {
  endpoint: `${authConfig.supabaseUrl}/functions/v1/track-visit`,
  visitorStorageKey: "ZIXI_VISITOR_ID",
  sessionStorageKey: "ZIXI_VISIT_SESSION_ID",
};

const githubIconMarkup = `
  <svg class="github-inline-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path fill="currentColor" d="M12 2C6.48 2 2 6.58 2 12.25c0 4.52 2.86 8.35 6.84 9.7.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.38-3.37-1.38-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.86.09-.67.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.72 0 0 .84-.28 2.75 1.05A9.37 9.37 0 0 1 12 6.91c.85 0 1.7.12 2.5.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.08.36.32.68.95.68 1.92 0 1.38-.01 2.49-.01 2.83 0 .27.18.59.69.49A10.17 10.17 0 0 0 22 12.25C22 6.58 17.52 2 12 2Z" />
  </svg>
`;

let supabaseClientPromise = null;
let currentSession = null;
let authInitialized = false;
let authListenerInitialized = false;
let activePostContext = null;
let authorSessionState = { allowed: false, token: "", login: "", checkedToken: "" };
let activeAuthorPost = null;
let authorEditorClipboardHandlersInstalled = false;
let authorPreviewResourceVersion = "";
let galleryPreloadScheduleStarted = false;
let analyticsListenerInstalled = false;
let lastTrackedPageKey = "";
let lastTrackedPageAt = 0;
const dwellTimeState = {
  pageKey: "",
  pagePath: "",
  pageUrl: "",
  pageType: null,
  startedAt: 0,
  activeMs: 0,
};
const galleryNoteIntroStorageKey = "ZIXI_GALLERY_NOTE_INTRO_SEEN";
const homeNoteIntroStorageKey = "ZIXI_HOME_NOTE_INTRO_SEEN";
const analyticsEasterEggStorageKey = "ZIXI_ANALYTICS_EASTER_EGG_SEEN";
const onboardingLoginPromptStorageKey = "ZIXI_ONBOARDING_LOGIN_PROMPT_DISMISSED";
const onboardingUserStoragePrefix = "ZIXI_ONBOARDING_DONE";
const onboardingVisitStoragePrefix = "ZIXI_ONBOARDING_VISIT_SHOWN";
const onboardingPendingStepStorageKey = "ZIXI_ONBOARDING_PENDING_STEP";
const onboardingReturnHomeStorageKey = "ZIXI_ONBOARDING_RETURN_HOME";
const authorGithubProviderTokenStorageKey = "ZIXI_AUTHOR_GITHUB_PROVIDER_TOKEN";
const onboardingAlwaysShowForTesting = false;
let galleryNoteIntroTimer = null;
let galleryNoteIntroCleanupTimer = null;
let galleryNoteScrollLocked = false;
let homeNoteIntroTimer = null;
let homeNoteIntroCleanupTimer = null;
let analyticsEasterEggTimer = null;
let analyticsEasterEggCleanupTimer = null;
let onboardingRetryTimer = null;
let onboardingPositionHandler = null;
let onboardingPositionTimers = [];
let onboardingScrollLocked = false;
let onboardingLoginPromptShownThisPage = false;
let onboardingUserTourShownThisPage = false;
let onboardingPagePath = "";
let onboardingState = {
  active: false,
  mode: "",
  stepIndex: 0,
  steps: [],
  target: null,
};
let homeNoteScrollY = 0;
let homeNoteInteractionLocked = false;
let authForgotNoteTimer = null;

const handwrittenNoteConfig = {
  charDelay: 150,
  strokeDuration: 220,
  afterCompleteDelay: 1800,
};

function prefersReducedNoteMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
}

function wrapHandwrittenNoteText(root) {
  let order = 0;

  const wrapNode = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent || "";
      if (!text) return;

      const fragment = document.createDocumentFragment();
      Array.from(text).forEach((char) => {
        const span = document.createElement("span");
        span.className = "zixi-handwriting-char";
        if (char === " ") {
          span.classList.add("zixi-handwriting-space");
          span.textContent = "\u00a0";
        } else {
          span.textContent = char;
        }
        span.style.setProperty("--zixi-handwriting-delay", `${Math.round(order * handwrittenNoteConfig.charDelay)}ms`);
        fragment.appendChild(span);
        order += char.trim() ? 1 : 0.45;
      });

      node.replaceWith(fragment);
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const tagName = node.tagName?.toLowerCase();
    if (tagName === "script" || tagName === "style") return;
    Array.from(node.childNodes).forEach(wrapNode);
  };

  Array.from(root.childNodes).forEach(wrapNode);
  return Math.ceil(order * handwrittenNoteConfig.charDelay + handwrittenNoteConfig.strokeDuration);
}

function startHandwrittenNote(root) {
  if (!root) return 0;

  root.classList.add("zixi-handwriting-text");
  if (prefersReducedNoteMotion()) {
    root.classList.add("is-handwriting-complete");
    return 0;
  }

  const duration = wrapHandwrittenNoteText(root);
  window.setTimeout(() => {
    root.classList.add("is-handwriting-complete");
  }, duration);
  return duration;
}

function getHandwrittenNoteLeaveDelay(root) {
  return startHandwrittenNote(root) + handwrittenNoteConfig.afterCompleteDelay;
}

function isGalleryPage() {
  return window.location.pathname.startsWith("/masonry");
}

function getDwellPageType(pathname = window.location.pathname) {
  if (pathname === "/" || pathname === "/index.html") return "home";
  if (pathname.startsWith("/masonry")) return "gallery";
  if (/^\/\d{4}\/\d{2}\/\d{2}\//.test(pathname)) return "post";
  return null;
}

function createAnalyticsId(prefix) {
  if (window.crypto?.randomUUID) return `${prefix}_${window.crypto.randomUUID()}`;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}

function getStoredAnalyticsId(storage, key, prefix) {
  try {
    let value = storage.getItem(key);
    if (!value) {
      value = createAnalyticsId(prefix);
      storage.setItem(key, value);
    }
    return value;
  } catch (error) {
    return createAnalyticsId(prefix);
  }
}

function getVisitorId() {
  return getStoredAnalyticsId(localStorage, analyticsConfig.visitorStorageKey, "visitor");
}

function getVisitSessionId() {
  return getStoredAnalyticsId(sessionStorage, analyticsConfig.sessionStorageKey, "session");
}

function detectDeviceType(userAgent) {
  const ua = userAgent.toLowerCase();
  const maxTouchPoints = navigator.maxTouchPoints || 0;
  const minScreen = Math.min(window.screen?.width || 0, window.screen?.height || 0);
  if (/ipad|tablet|playbook|silk/.test(ua) || (maxTouchPoints > 1 && minScreen >= 700)) return "tablet";
  if (/mobi|iphone|ipod|android.*mobile|windows phone/.test(ua)) return "mobile";
  return "desktop";
}

function detectOS(userAgent) {
  const ua = userAgent;
  const rules = [
    { name: "Windows", regex: /Windows NT ([\d.]+)/ },
    { name: "iOS", regex: /(?:iPhone|iPad|iPod).*OS ([\d_]+)/ },
    { name: "macOS", regex: /Mac OS X ([\d_]+)/ },
    { name: "Android", regex: /Android ([\d.]+)/ },
    { name: "Linux", regex: /Linux/ },
  ];
  for (const rule of rules) {
    const match = ua.match(rule.regex);
    if (match) return { name: rule.name, version: (match[1] || "").replace(/_/g, ".") };
  }
  return { name: "Unknown", version: "" };
}

function detectBrowser(userAgent) {
  const ua = userAgent || "";
  const referrer = document.referrer || "";
  const isWeChatRedirect = referrer.replace(/\/+$/, "") === "https://weixin110.qq.com";
  if (isWeChatRedirect) {
    const match = ua.match(/MicroMessenger\/([\w.]+)/i);
    return { name: "\u5fae\u4fe1\u5185\u7f6e\u6d4f\u89c8\u5668", version: match?.[1] || "" };
  }
  if (!ua.trim()) return { name: "not claim", version: "" };

  const rules = [
    { name: "\u5fae\u4fe1\u5185\u7f6e\u6d4f\u89c8\u5668", regex: /MicroMessenger\/([\w.]+)/i },
    { name: "Quark", regex: /(?:Quark|QuarkPC|QuarkBrowser)\/([\w.]+)/i },
    { name: "Edge", regex: /Edg(?:e|A|iOS)?\/([\d.]+)/i },
    { name: "Opera", regex: /(?:OPR|Opera)\/([\d.]+)/i },
    { name: "Firefox", regex: /(?:Firefox|FxiOS)\/([\d.]+)/i },
    { name: "Chrome", regex: /(?:Chrome|CriOS)\/([\d.]+)/i },
    { name: "Safari", regex: /Version\/([\d.]+).*Safari/i },
  ];
  for (const rule of rules) {
    const match = ua.match(rule.regex);
    if (match) return { name: rule.name, version: match[1] || "" };
  }

  const productMatches = Array.from(ua.matchAll(/\b([A-Za-z][A-Za-z0-9._-]*)\/([^\s;,)]+)/g));
  if (!productMatches.length) return { name: "not claim", version: "" };

  const genericNames = new Set(["Mozilla", "AppleWebKit", "KHTML", "Gecko", "Version", "Mobile", "Safari"]);
  const preferred = [...productMatches].reverse().find((match) => !genericNames.has(match[1])) || productMatches[productMatches.length - 1];
  return { name: preferred[1], version: preferred[2] || "" };
}

function buildAnalyticsPayload(eventType, extra = {}) {
  const userAgent = navigator.userAgent || "";
  const os = detectOS(userAgent);
  const browser = detectBrowser(userAgent);
  return {
    event_type: eventType,
    visitor_id: getVisitorId(),
    session_id: getVisitSessionId(),
    page_path: window.location.pathname + window.location.search + window.location.hash,
    page_url: window.location.href,
    referrer: document.referrer || "",
    device_type: detectDeviceType(userAgent),
    os_name: os.name,
    os_version: os.version,
    browser_name: browser.name,
    browser_version: browser.version,
    user_agent: userAgent,
    language: navigator.language || "",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
    screen_width: window.screen?.width || null,
    screen_height: window.screen?.height || null,
    viewport_width: window.innerWidth || null,
    viewport_height: window.innerHeight || null,
    pixel_ratio: window.devicePixelRatio || 1,
    ...extra,
  };
}

async function postVisitAnalytics(eventType, extra = {}) {
  const payload = buildAnalyticsPayload(eventType, extra);
  const response = await fetch(analyticsConfig.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: authConfig.supabaseKey,
      Authorization: `Bearer ${authConfig.supabaseKey}`,
    },
    body: JSON.stringify(payload),
    keepalive: true,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || "visit analytics request failed");
  return data;
}

function sendVisitAnalytics(eventType, extra = {}) {
  try {
    postVisitAnalytics(eventType, extra).catch(() => {});
  } catch (error) {}
}

function resetDwellTimeState() {
  dwellTimeState.pageKey = "";
  dwellTimeState.pagePath = "";
  dwellTimeState.pageUrl = "";
  dwellTimeState.pageType = null;
  dwellTimeState.startedAt = 0;
  dwellTimeState.activeMs = 0;
}

function accumulateDwellTime(now = Date.now()) {
  if (!dwellTimeState.pageType || !dwellTimeState.startedAt) return;
  dwellTimeState.activeMs += Math.max(0, now - dwellTimeState.startedAt);
  dwellTimeState.startedAt = 0;
}

function sendDwellTime(reason = "page_change") {
  if (!dwellTimeState.pageType) return;
  accumulateDwellTime();

  const dwellMs = Math.round(dwellTimeState.activeMs);
  const payload = {
    page_path: dwellTimeState.pagePath,
    page_url: dwellTimeState.pageUrl,
    dwell_page_type: dwellTimeState.pageType,
    dwell_time_ms: dwellMs,
    metadata: { reason },
  };

  resetDwellTimeState();
  if (dwellMs < 1000) return;
  sendVisitAnalytics("dwell_time", payload);
}

function startDwellTimeForCurrentPage() {
  const pageKey = window.location.pathname + window.location.search + window.location.hash;
  const pageType = getDwellPageType(window.location.pathname);

  if (dwellTimeState.pageKey && dwellTimeState.pageKey !== pageKey) {
    sendDwellTime("page_change");
  }

  if (!pageType) {
    resetDwellTimeState();
    return;
  }

  if (dwellTimeState.pageKey === pageKey && dwellTimeState.pageType === pageType) {
    if (!dwellTimeState.startedAt && document.visibilityState !== "hidden") {
      dwellTimeState.startedAt = Date.now();
    }
    return;
  }

  dwellTimeState.pageKey = pageKey;
  dwellTimeState.pagePath = pageKey;
  dwellTimeState.pageUrl = window.location.href;
  dwellTimeState.pageType = pageType;
  dwellTimeState.activeMs = 0;
  dwellTimeState.startedAt = document.visibilityState === "hidden" ? 0 : Date.now();
}

function installDwellTimeListeners() {
  if (document.documentElement.dataset.dwellTimeBound === "true") return;
  document.documentElement.dataset.dwellTimeBound = "true";

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      sendDwellTime("hidden");
      return;
    }
    startDwellTimeForCurrentPage();
  });

  window.addEventListener("pagehide", () => sendDwellTime("pagehide"));
  window.addEventListener("beforeunload", () => sendDwellTime("beforeunload"));
}

async function registerEasterEggDiscovery() {
  const data = await postVisitAnalytics("easter_egg_discovery", {
    metadata: { source: "visitor_analytics_page" },
  });
  return data?.discovery || {};
}
function trackPageView() {
  const pageKey = window.location.pathname + window.location.search + window.location.hash;
  const now = Date.now();
  if (lastTrackedPageKey === pageKey && now - lastTrackedPageAt < 1200) return;
  lastTrackedPageKey = pageKey;
  lastTrackedPageAt = now;
  sendVisitAnalytics("page_view");
}

function installAnalyticsListeners() {
  if (analyticsListenerInstalled) return;
  analyticsListenerInstalled = true;
  window.addEventListener("zixi:gallery-load-complete", (event) => {
    const detail = event.detail || {};
    sendVisitAnalytics("gallery_load", {
      gallery_load_ms: detail.load_ms,
      gallery_image_total: detail.total,
      gallery_image_loaded: detail.loaded,
      gallery_image_failed: detail.failed,
      metadata: {
        completed_bytes: detail.completed_bytes || 0,
        known_total_bytes: detail.known_total_bytes || 0,
      },
    });
  });
}

function hasSeenGalleryNoteIntro() {
  try {
    return sessionStorage.getItem(galleryNoteIntroStorageKey) === "true";
  } catch (error) {
    return false;
  }
}

function markGalleryNoteIntroSeen() {
  try {
    sessionStorage.setItem(galleryNoteIntroStorageKey, "true");
  } catch (error) {}
}

const galleryNoteText = "\u6444\u5f71<br>\u5c31\u50cf\u662f\u4ece\u8fd9\u4e16\u754c\u88c1\u4e0b\u4e86\u4e00\u5e27<br>\u5e26\u7ed9\u90a3\u5239\u90a3\u7a7f\u8d8a\u65f6\u7a7a\u7684\u529b\u91cf~<br><span class=\"gallery-note-signature\">--Zixi</span>";

function removeGalleryNoteButton() {
  document.querySelectorAll(".gallery-note-reopen").forEach((element) => element.remove());
  document.querySelectorAll(".gallery-note-title-anchor").forEach((element) => {
    element.classList.remove("gallery-note-title-anchor");
  });
}

function getGalleryNoteButtonHost() {
  const headings = Array.from(document.querySelectorAll(".page-template-content h1, .page-template-content h2"));
  return headings.find((heading) => heading.textContent.includes("于平凡中记录闪光")) || null;
}

function ensureGalleryNoteButton() {
  if (!isGalleryPage() || document.querySelector(".gallery-note-reopen")) return;

  const host = getGalleryNoteButtonHost();
  const button = document.createElement("button");
  button.className = "gallery-note-reopen";
  button.type = "button";
  button.setAttribute("aria-label", "重新查看相册便签");
  button.innerHTML = `
    <svg class="gallery-note-camera-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M4.5 8.2h3.1l1.15-1.85h6.5L16.4 8.2h3.1c.9 0 1.65.75 1.65 1.65v7.3c0 .9-.75 1.65-1.65 1.65h-15c-.9 0-1.65-.75-1.65-1.65v-7.3c0-.9.75-1.65 1.65-1.65Z" />
      <circle cx="12" cy="13.5" r="3.25" />
      <path d="M17.65 10.55h.05" />
    </svg>
  `;
  button.addEventListener("click", () => {
    removeGalleryNoteButton();
    showGalleryNoteIntro({ replay: true });
  });

  if (host) {
    host.classList.add("gallery-note-title-anchor");
    host.appendChild(button);
  } else {
    document.body.appendChild(button);
  }
}

function preventGalleryNoteScroll(event) {
  event.preventDefault();
}

function preventGalleryNoteKeyboardScroll(event) {
  const target = event.target;
  if (target?.closest?.("input, textarea, select, [contenteditable='true']")) return;
  const blockedKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End", " "];
  if (blockedKeys.includes(event.key)) event.preventDefault();
}

function lockGalleryNoteScroll() {
  if (galleryNoteScrollLocked) return;
  galleryNoteScrollLocked = true;
  document.documentElement.classList.add("zixi-gallery-note-active");
  window.addEventListener("wheel", preventGalleryNoteScroll, { passive: false });
  window.addEventListener("touchmove", preventGalleryNoteScroll, { passive: false });
  window.addEventListener("keydown", preventGalleryNoteKeyboardScroll, true);
}

function unlockGalleryNoteScroll() {
  if (!galleryNoteScrollLocked) return;
  galleryNoteScrollLocked = false;
  window.removeEventListener("wheel", preventGalleryNoteScroll, { passive: false });
  window.removeEventListener("touchmove", preventGalleryNoteScroll, { passive: false });
  window.removeEventListener("keydown", preventGalleryNoteKeyboardScroll, true);
  document.documentElement.classList.remove("zixi-gallery-note-active");
}

function clearGalleryNoteIntro() {
  window.clearTimeout(galleryNoteIntroTimer);
  window.clearTimeout(galleryNoteIntroCleanupTimer);
  galleryNoteIntroTimer = null;
  galleryNoteIntroCleanupTimer = null;
  document.querySelectorAll(".gallery-note-intro").forEach((element) => element.remove());
  document.body.classList.remove("gallery-note-intro-active");
  unlockGalleryNoteScroll();
  removeGalleryNoteButton();
}

function createGalleryNoteIntroOverlay() {
  const overlay = document.createElement("div");
  overlay.className = "gallery-note-intro";
  overlay.setAttribute("aria-live", "polite");

  const paper = document.createElement("div");
  paper.className = "gallery-note-paper";
  paper.setAttribute("role", "status");

  const copy = document.createElement("p");
  copy.innerHTML = galleryNoteText;

  paper.appendChild(copy);
  overlay.appendChild(paper);
  return overlay;
}

function getGalleryNoteExitTargetRect() {
  const button = document.querySelector(".gallery-note-reopen");
  if (button) return button.getBoundingClientRect();

  const host = getGalleryNoteButtonHost();
  if (!host) return null;

  const rect = host.getBoundingClientRect();
  const buttonSize = 38;
  const gap = 12;
  const targetLeft = Math.min(rect.right + gap, window.innerWidth - buttonSize - 16);
  return {
    left: targetLeft,
    right: targetLeft + buttonSize,
    top: rect.top + (rect.height - buttonSize) / 2,
    bottom: rect.top + (rect.height + buttonSize) / 2,
    width: buttonSize,
    height: buttonSize,
  };
}

function setGalleryNoteExitTarget(overlay) {
  const paper = overlay?.querySelector(".gallery-note-paper");
  const targetRect = getGalleryNoteExitTargetRect();
  if (!paper || !targetRect) return;

  const paperRect = paper.getBoundingClientRect();
  const paperCenterX = paperRect.left + paperRect.width / 2;
  const paperCenterY = paperRect.top + paperRect.height / 2;
  const targetCenterX = targetRect.left + targetRect.width / 2;
  const targetCenterY = targetRect.top + targetRect.height / 2;

  overlay.style.setProperty("--gallery-note-exit-x", `${Math.round(targetCenterX - paperCenterX)}px`);
  overlay.style.setProperty("--gallery-note-exit-y", `${Math.round(targetCenterY - paperCenterY)}px`);
}

function showGalleryNoteIntro(options = {}) {
  if (!isGalleryPage()) {
    clearGalleryNoteIntro();
    return;
  }

  if (document.querySelector(".gallery-note-intro")) return;
  if (!options.replay && hasSeenGalleryNoteIntro()) {
    ensureGalleryNoteButton();
    return;
  }

  markGalleryNoteIntroSeen();
  removeGalleryNoteButton();

  const overlay = createGalleryNoteIntroOverlay();
  document.body.appendChild(overlay);
  document.body.classList.add("gallery-note-intro-active");
  lockGalleryNoteScroll();

  const leaveDelay = getHandwrittenNoteLeaveDelay(overlay.querySelector(".gallery-note-paper p"));
  galleryNoteIntroTimer = window.setTimeout(() => {
    ensureGalleryNoteButton();
    setGalleryNoteExitTarget(overlay);
    overlay.classList.add("is-leaving");
  }, leaveDelay);

  galleryNoteIntroCleanupTimer = window.setTimeout(() => {
    overlay.remove();
    document.body.classList.remove("gallery-note-intro-active");
    unlockGalleryNoteScroll();
    ensureGalleryNoteButton();
  }, leaveDelay + 850);
}
function hasSeenHomeNoteIntro() {
  try {
    return sessionStorage.getItem(homeNoteIntroStorageKey) === "true";
  } catch (error) {
    return false;
  }
}

function markHomeNoteIntroSeen() {
  try {
    sessionStorage.setItem(homeNoteIntroStorageKey, "true");
  } catch (error) {}
}

function getHomeNoteLines() {
  const hour = new Date().getHours();
  if (hour < 4) return ["\u591c\u6df1\u4e86\uff0c\u770b\u4e9b\u6587\u5b57\u52a9\u7720\uff0c\u65e9\u4e9b\u4f11\u606f"];
  if (hour < 12) return ["\u65e9\u4e0a\u597d\uff01", "\u6b22\u8fce\u5230\u8bbf Zixi \u7684\u81ea\u7559\u5730"];
  if (hour < 18) return ["\u4e0b\u5348\u597d\uff01", "\u6b22\u8fce\u5230\u8bbf Zixi \u7684\u81ea\u7559\u5730"];
  return ["\u665a\u4e0a\u597d\uff01", "\u6b22\u8fce\u5230\u8bbf Zixi \u7684\u81ea\u7559\u5730"];
}

function preventHomeNoteScroll(event) {
  event.preventDefault();
}

function preventHomeNoteKeyboardScroll(event) {
  const blockedKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End", " "];
  if (blockedKeys.includes(event.key)) event.preventDefault();
}

function lockHomeNoteInteraction() {
  if (homeNoteInteractionLocked) return;
  homeNoteInteractionLocked = true;
  homeNoteScrollY = window.scrollY || document.documentElement.scrollTop || 0;
  document.documentElement.classList.add("home-note-interaction-lock");
  document.body.style.position = "fixed";
  document.body.style.top = `-${homeNoteScrollY}px`;
  document.body.style.left = "0";
  document.body.style.right = "0";
  document.body.style.width = "100%";
  window.addEventListener("wheel", preventHomeNoteScroll, { passive: false });
  window.addEventListener("touchmove", preventHomeNoteScroll, { passive: false });
  window.addEventListener("keydown", preventHomeNoteKeyboardScroll, true);
}

function unlockHomeNoteInteraction() {
  if (!homeNoteInteractionLocked) return;
  homeNoteInteractionLocked = false;
  window.removeEventListener("wheel", preventHomeNoteScroll, { passive: false });
  window.removeEventListener("touchmove", preventHomeNoteScroll, { passive: false });
  window.removeEventListener("keydown", preventHomeNoteKeyboardScroll, true);
  document.documentElement.classList.remove("home-note-interaction-lock");
  document.body.style.position = "";
  document.body.style.top = "";
  document.body.style.left = "";
  document.body.style.right = "";
  document.body.style.width = "";
  window.scrollTo(0, homeNoteScrollY);
}

function enterHomeNotePreroll() {
  document.documentElement.classList.add("home-note-preroll");
  lockHomeNoteInteraction();
}

function exitHomeNotePreroll() {
  document.documentElement.classList.remove("home-note-preroll");
  unlockHomeNoteInteraction();
}

function clearHomeNoteIntro() {
  window.clearTimeout(homeNoteIntroTimer);
  window.clearTimeout(homeNoteIntroCleanupTimer);
  homeNoteIntroTimer = null;
  homeNoteIntroCleanupTimer = null;
  document.querySelectorAll(".home-note-intro").forEach((element) => element.remove());
  document.body.classList.remove("home-note-intro-active");
  exitHomeNotePreroll();
}

function createHomeNoteIntroOverlay() {
  const overlay = document.createElement("div");
  overlay.className = "home-note-intro";
  overlay.setAttribute("aria-live", "polite");

  const paper = document.createElement("div");
  paper.className = "home-note-paper";
  paper.setAttribute("role", "status");

  const copy = document.createElement("p");
  getHomeNoteLines().forEach((line) => {
    const span = document.createElement("span");
    span.textContent = line;
    copy.appendChild(span);
  });

  paper.appendChild(copy);
  overlay.appendChild(paper);
  return overlay;
}

function showHomeNoteIntro() {
  if (!isHomePage()) {
    clearHomeNoteIntro();
    return;
  }

  if (hasSeenHomeNoteIntro() || document.querySelector(".home-note-intro")) {
    exitHomeNotePreroll();
    return;
  }
  enterHomeNotePreroll();
  markHomeNoteIntroSeen();

  const overlay = createHomeNoteIntroOverlay();
  document.body.appendChild(overlay);
  document.body.classList.add("home-note-intro-active");

  const leaveDelay = getHandwrittenNoteLeaveDelay(overlay.querySelector(".home-note-paper p"));
  homeNoteIntroTimer = window.setTimeout(() => {
    overlay.classList.add("is-leaving");
  }, leaveDelay);

  homeNoteIntroCleanupTimer = window.setTimeout(() => {
    overlay.remove();
    document.body.classList.remove("home-note-intro-active");
    exitHomeNotePreroll();
  }, leaveDelay + 850);
}

function getAnalyticsEasterEggSeenKey() {
  return `${analyticsEasterEggStorageKey}:${getVisitorId()}`;
}

function hasSeenAnalyticsEasterEgg() {
  try {
    const storageKey = getAnalyticsEasterEggSeenKey();
    if (localStorage.getItem(storageKey) === "true") return true;

    if (sessionStorage.getItem(analyticsEasterEggStorageKey) === "true") {
      localStorage.setItem(storageKey, "true");
      return true;
    }
  } catch (error) {
    try {
      return sessionStorage.getItem(analyticsEasterEggStorageKey) === "true";
    } catch (_innerError) {}
  }

  return false;
}

function markAnalyticsEasterEggSeen() {
  try {
    localStorage.setItem(getAnalyticsEasterEggSeenKey(), "true");
    sessionStorage.setItem(analyticsEasterEggStorageKey, "true");
  } catch (error) {
    try {
      sessionStorage.setItem(analyticsEasterEggStorageKey, "true");
    } catch (_innerError) {}
  }
}

function clearAnalyticsEasterEggNote() {
  window.clearTimeout(analyticsEasterEggTimer);
  window.clearTimeout(analyticsEasterEggCleanupTimer);
  analyticsEasterEggTimer = null;
  analyticsEasterEggCleanupTimer = null;
  document.querySelectorAll(".analytics-easter-egg-intro").forEach((element) => element.remove());
}

function createAnalyticsEasterEggOverlay() {
  const overlay = document.createElement("div");
  overlay.className = "gallery-note-intro analytics-easter-egg-intro";
  overlay.setAttribute("aria-live", "polite");

  const paper = document.createElement("div");
  paper.className = "gallery-note-paper analytics-easter-egg-paper";
  paper.setAttribute("role", "status");

  const copy = document.createElement("p");
  copy.textContent = "\u606d\u559c\u4f60\u53d1\u73b0\u4e86\u5f69\u86cb\uff01";

  paper.appendChild(copy);
  overlay.appendChild(paper);
  return overlay;
}

function showAnalyticsEasterEggNote() {
  if (!isAnalyticsPage()) {
    clearAnalyticsEasterEggNote();
    return;
  }

  if (hasSeenAnalyticsEasterEgg() || document.querySelector(".analytics-easter-egg-intro")) return;

  markAnalyticsEasterEggSeen();
  const overlay = createAnalyticsEasterEggOverlay();
  document.body.appendChild(overlay);

  const leaveDelay = getHandwrittenNoteLeaveDelay(overlay.querySelector(".analytics-easter-egg-paper p"));
  analyticsEasterEggTimer = window.setTimeout(() => {
    overlay.classList.add("is-leaving");
  }, leaveDelay);

  analyticsEasterEggCleanupTimer = window.setTimeout(() => {
    overlay.remove();
  }, leaveDelay + 850);
}

function canPreloadGallery() {
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (!connection) return true;
  return !connection.saveData && !String(connection.effectiveType || "").endsWith("2g");
}

async function getGalleryRuntimeApi() {
  if (window.__ZIXI_GALLERY__) return window.__ZIXI_GALLERY__;

  try {
    const module = await import("/js/build/plugins/masonry.js");
    return window.__ZIXI_GALLERY__ || module;
  } catch (error) {
    return null;
  }
}

async function startGalleryPreload() {
  if (isGalleryPage() || !canPreloadGallery()) return;

  const galleryApi = await getGalleryRuntimeApi();
  if (!galleryApi) return;

  try {
    galleryApi.preloadMasonryPage?.();
    await galleryApi.preloadGalleryData?.({ limit: 8, concurrency: 2 });
    await galleryApi.preloadAllGalleryImages?.({ concurrency: 2 });
  } catch (error) {}
}

function scheduleGalleryPreload() {
  if (galleryPreloadScheduleStarted || isGalleryPage() || !canPreloadGallery()) return;
  galleryPreloadScheduleStarted = true;

  const begin = () => {
    if ("requestIdleCallback" in window) {
      window.requestIdleCallback(startGalleryPreload, { timeout: 2500 });
    } else {
      window.setTimeout(startGalleryPreload, 1200);
    }
  };

  if (document.readyState === "complete") {
    begin();
  } else {
    window.addEventListener("load", begin, { once: true });
  }
}

function getOnboardingUserKey(user = currentSession?.user) {
  return `${onboardingUserStoragePrefix}:${user?.id || "anonymous"}`;
}

function getOnboardingVisitKey(user = currentSession?.user) {
  return `${onboardingVisitStoragePrefix}:${user?.id || "anonymous"}`;
}

function hasStartedUserOnboardingThisVisit(user = currentSession?.user) {
  if (!user?.id) return false;
  try {
    return sessionStorage.getItem(getOnboardingVisitKey(user)) === "true";
  } catch (error) {
    return false;
  }
}

function markUserOnboardingStartedThisVisit(user = currentSession?.user) {
  if (!user?.id) return;
  try {
    sessionStorage.setItem(getOnboardingVisitKey(user), "true");
  } catch (error) {}
}

function hasCompletedUserOnboarding(user = currentSession?.user) {
  if (!user?.id) return true;
  try {
    return localStorage.getItem(getOnboardingUserKey(user)) === "true";
  } catch (error) {
    return false;
  }
}

function markUserOnboardingComplete(user = currentSession?.user) {
  if (!user?.id) return;
  try {
    localStorage.setItem(getOnboardingUserKey(user), "true");
    sessionStorage.removeItem(onboardingPendingStepStorageKey);
    sessionStorage.removeItem(onboardingReturnHomeStorageKey);
  } catch (error) {}
}

function hasDismissedLoginOnboarding() {
  try {
    return localStorage.getItem(onboardingLoginPromptStorageKey) === "true";
  } catch (error) {
    return true;
  }
}

function dismissLoginOnboarding() {
  try {
    localStorage.setItem(onboardingLoginPromptStorageKey, "true");
  } catch (error) {}
}

function getPendingOnboardingStep() {
  try {
    const raw = sessionStorage.getItem(onboardingPendingStepStorageKey);
    const value = Number(raw);
    return Number.isFinite(value) ? value : 0;
  } catch (error) {
    return 0;
  }
}

function setPendingOnboardingStep(index) {
  try {
    sessionStorage.setItem(onboardingPendingStepStorageKey, String(index));
  } catch (error) {}
}

function clearPendingOnboardingStep() {
  try {
    sessionStorage.removeItem(onboardingPendingStepStorageKey);
  } catch (error) {}
}

function hasPendingOnboardingReturnHome() {
  try {
    return sessionStorage.getItem(onboardingReturnHomeStorageKey) === "true";
  } catch (error) {
    return false;
  }
}

function setPendingOnboardingReturnHome() {
  try {
    sessionStorage.setItem(onboardingReturnHomeStorageKey, "true");
  } catch (error) {}
}

function clearPendingOnboardingReturnHome() {
  try {
    sessionStorage.removeItem(onboardingReturnHomeStorageKey);
  } catch (error) {}
}

function preventOnboardingScroll(event) {
  if (onboardingState.active) event.preventDefault();
}

function preventOnboardingKeyboardScroll(event) {
  const target = event.target;
  if (target?.closest?.("input, textarea, select, [contenteditable='true']")) return;
  const blockedKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End", " "];
  if (blockedKeys.includes(event.key)) event.preventDefault();
}

function lockOnboardingScroll() {
  if (onboardingScrollLocked) return;
  onboardingScrollLocked = true;
  document.documentElement.classList.add("zixi-onboarding-active");
  window.addEventListener("wheel", preventOnboardingScroll, { passive: false });
  window.addEventListener("touchmove", preventOnboardingScroll, { passive: false });
  window.addEventListener("keydown", preventOnboardingKeyboardScroll, true);
}

function unlockOnboardingScroll() {
  if (!onboardingScrollLocked) return;
  onboardingScrollLocked = false;
  window.removeEventListener("wheel", preventOnboardingScroll, { passive: false });
  window.removeEventListener("touchmove", preventOnboardingScroll, { passive: false });
  window.removeEventListener("keydown", preventOnboardingKeyboardScroll, true);
  document.documentElement.classList.remove("zixi-onboarding-active");
}

function isElementVisible(element) {
  if (!element) return false;
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 0;
  return rect.width > 0
    && rect.height > 0
    && rect.right > 0
    && rect.left < viewportWidth
    && style.display !== "none"
    && style.visibility !== "hidden";
}

function findVisibleElement(selectors) {
  for (const selector of selectors) {
    const elements = Array.from(document.querySelectorAll(selector));
    const visible = elements.find(isElementVisible);
    if (visible) return visible;
  }
  return null;
}

function isIntroOverlayActive() {
  return Boolean(document.querySelector(".home-note-intro, .gallery-note-intro, .birthday-cake-intro, .blog-auth-modal:not([hidden]), .guestbook-modal:not([hidden])"));
}

function getDesktopGalleryNavSelector() {
  return [
    '.navbar-list .navbar-item a[href="/masonry/"]',
    '.navbar-list .navbar-item a[href="/masonry"]',
    '.drawer-navbar-list a[href="/masonry/"]',
  ];
}

function getHomeNavSelectors() {
  return [
    '.navbar-list .navbar-item a[href="/"]',
    '.drawer-navbar-list a[href="/"]',
    '.logo-title[href="/"]',
  ];
}

function getLoginOnboardingSteps() {
  return [{
    title: "先登录或注册",
    body: "登录后可以评论、留言和记录你的互动状态。点击这里开始。",
    selectors: [".blog-auth-nav .blog-auth-button", ".blog-auth-drawer .blog-auth-button"],
    nextLabel: "登录 / 注册",
    progressLabel: "1 / 1",
    action: "open-login",
  }];
}

function getUserOnboardingSteps() {
  return [
    {
      title: "浏览博文卡片",
      body: "点击高亮的博文卡片进入正文，体验后会引导你返回并继续介绍。",
      selectors: [".home-article-list .home-article-item"],
      interactive: true,
      returnHomeAfterClick: true,
    },
    {
      title: "给博客点赞",
      body: "点击高亮的点赞数字，马上体验爱心反馈，给 Zixi 一个鼓励。",
      selectors: [".home-likes-stat [data-home-likes-count]", ".home-likes-stat"],
      interactive: true,
    },
    {
      title: "查看历史留言",
      body: "点击高亮按钮进入历史留言页，可以查看回复，也可以亲自写一条留言。",
      selectors: ['.statistics a.site-comments-stat[href="/comments/"]'],
      interactive: true,
      returnHomeAfterClick: true,
    },
    {
      title: "进入相册",
      body: "相册里放着照片墙。下一步会带你跳转到相册页。",
      selectors: getDesktopGalleryNavSelector(),
      nextLabel: "去相册",
      action: "go-gallery",
    },
    {
      title: "给照片点赞",
      body: "点击高亮的爱心按钮，立即体验照片点赞效果。",
      selectors: [".gallery-photo-like"],
      path: "/masonry/",
      interactive: true,
    },
  ];
}

function getReturnHomeOnboardingSteps() {
  const homeStep = {
    title: "返回主界面",
    body: "点击高亮的 HOME 返回主界面，介绍会从下一个组件继续。手机端可点击高亮的站点标题。",
    selectors: getHomeNavSelectors(),
    nextLabel: "返回 Home",
    progressLabel: "继续介绍",
    action: "return-home",
    interactive: true,
  };

  if (!isCommentsPage()) return [homeStep];

  return [
    {
      title: "写下你的留言",
      body: "点击高亮的“写留言”打开留言框；体验完成后关闭留言框，会继续引导你返回 HOME。",
      selectors: [".guestbook-history-new"],
      nextLabel: "稍后再写",
      progressLabel: "互动体验",
      interactive: true,
      advanceAfterInteraction: true,
    },
    homeStep,
  ];
}

function clearOnboardingOverlay() {
  window.clearTimeout(onboardingRetryTimer);
  onboardingRetryTimer = null;
  clearOnboardingPositionTimers();
  if (onboardingPositionHandler) {
    window.removeEventListener("resize", onboardingPositionHandler);
    window.removeEventListener("scroll", onboardingPositionHandler, true);
    onboardingPositionHandler = null;
  }
  document.querySelectorAll(".zixi-onboarding-overlay").forEach((element) => element.remove());
  document.querySelectorAll(".zixi-onboarding-target").forEach((element) => element.classList.remove("zixi-onboarding-target"));
  document.documentElement.classList.remove("zixi-onboarding-active");
  document.body.classList.remove("zixi-onboarding-active");
  unlockOnboardingScroll();
  onboardingState.target = null;
}

function finishOnboarding(markComplete = true) {
  if (onboardingState.mode === "login") {
    dismissLoginOnboarding();
  } else if (markComplete) {
    markUserOnboardingComplete();
  }
  clearPendingOnboardingStep();
  clearPendingOnboardingReturnHome();
  onboardingState = { active: false, mode: "", stepIndex: 0, steps: [], target: null };
  clearOnboardingOverlay();
}

function resetOnboardingForNavigation() {
  onboardingState = { active: false, mode: "", stepIndex: 0, steps: [], target: null };
  clearOnboardingOverlay();
}

function syncOnboardingPageState() {
  const pagePath = window.location.pathname.replace(/\/index\.html$/, "/");
  if (pagePath === onboardingPagePath) return;
  onboardingPagePath = pagePath;
  onboardingLoginPromptShownThisPage = false;
  onboardingUserTourShownThisPage = false;
  if (onboardingState.active) resetOnboardingForNavigation();
}

function clearOnboardingPositionTimers() {
  onboardingPositionTimers.forEach((timer) => window.clearTimeout(timer));
  onboardingPositionTimers = [];
}

function positionOnboardingOverlay(target, card, highlight, arrow) {
  const rect = target.getBoundingClientRect();
  const gap = 18;
  const margin = 16;
  const highlightPadding = 4;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  highlight.style.left = `${Math.max(8, rect.left - highlightPadding)}px`;
  highlight.style.top = `${Math.max(8, rect.top - highlightPadding)}px`;
  highlight.style.width = `${Math.min(viewportWidth - 16, rect.width + highlightPadding * 2)}px`;
  highlight.style.height = `${Math.min(viewportHeight - 16, rect.height + highlightPadding * 2)}px`;

  const cardRect = card.getBoundingClientRect();
  let top = rect.bottom + gap;
  let placement = "top";
  if (top + cardRect.height + margin > viewportHeight && rect.top - cardRect.height - gap > margin) {
    top = rect.top - cardRect.height - gap;
    placement = "bottom";
  }
  let left = rect.left + rect.width / 2 - cardRect.width / 2;
  left = Math.max(margin, Math.min(left, viewportWidth - cardRect.width - margin));

  card.style.left = `${left}px`;
  card.style.top = `${Math.max(margin, top)}px`;
  card.dataset.placement = placement;

  const arrowLeft = rect.left + rect.width / 2 - left;
  arrow.style.left = `${Math.max(22, Math.min(cardRect.width - 22, arrowLeft))}px`;
}

function scheduleOnboardingReveal(target, card, highlight, arrow, overlay) {
  clearOnboardingPositionTimers();
  const update = () => {
    if (!onboardingState.active || onboardingState.target !== target || !document.body.contains(card)) return;
    positionOnboardingOverlay(target, card, highlight, arrow);
  };
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (!onboardingState.active || onboardingState.target !== target || !document.body.contains(overlay)) return;
      update();
      onboardingPositionTimers.push(window.setTimeout(() => {
        if (!onboardingState.active || onboardingState.target !== target || !document.body.contains(overlay)) return;
        update();
        overlay.classList.add("is-positioned");
      }, 180));
    });
  });
}

function scrollOnboardingTargetIntoView(target) {
  unlockOnboardingScroll();
  document.documentElement.classList.remove("zixi-onboarding-active");
  document.body.classList.remove("zixi-onboarding-active");

  const rect = target.getBoundingClientRect();
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
  const documentHeight = Math.max(
    document.body.scrollHeight,
    document.documentElement.scrollHeight,
  );
  const topMargin = Math.min(120, Math.max(72, viewportHeight * 0.12));
  const absoluteTop = window.scrollY + rect.top;
  const maxScrollTop = Math.max(0, documentHeight - viewportHeight);
  const targetTooTall = rect.height > viewportHeight * 0.64;
  const desiredTop = targetTooTall
    ? absoluteTop - topMargin
    : absoluteTop + rect.height / 2 - viewportHeight / 2;

  window.scrollTo({
    top: Math.max(0, Math.min(maxScrollTop, desiredTop)),
    left: window.scrollX,
    behavior: "auto",
  });
}

function activateOnboardingTarget(step, target) {
  if (!step?.interactive || !target) return;

  if (step.action === "return-home") {
    clearPendingOnboardingReturnHome();
    resetOnboardingForNavigation();
    target.click();
    return;
  }

  if (step.returnHomeAfterClick) {
    setPendingOnboardingStep(onboardingState.stepIndex + 1);
    setPendingOnboardingReturnHome();
    resetOnboardingForNavigation();
    target.click();
    return;
  }

  if (step.advanceAfterInteraction) {
    clearOnboardingOverlay();
    target.click();
    onboardingState.stepIndex += 1;
    onboardingRetryTimer = window.setTimeout(showOnboardingStep, 240);
    return;
  }

  target.click();
}

function renderOnboardingStep(target) {
  clearOnboardingOverlay();
  const step = onboardingState.steps[onboardingState.stepIndex];
  if (!step || !target) return;
  const nextLabel = step.nextLabel || (onboardingState.stepIndex === onboardingState.steps.length - 1 ? "Done" : "Next");
  const nextLabelClass = nextLabel.length > 7 ? " is-tight" : nextLabel.length > 4 ? " is-compact" : "";

  onboardingState.target = target;
  target.classList.add("zixi-onboarding-target");
  scrollOnboardingTargetIntoView(target);
  lockOnboardingScroll();

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (!onboardingState.active || onboardingState.target !== target) return;

      const overlay = document.createElement("div");
      overlay.className = `zixi-onboarding-overlay${step.interactive ? " is-target-interactive" : ""}`;
      overlay.innerHTML = `
        <div class="zixi-onboarding-scrim"></div>
        <div class="zixi-onboarding-highlight" aria-hidden="true"></div>
        <section class="zixi-onboarding-card" role="dialog" aria-live="polite" aria-label="Site introduction">
          <span class="zixi-onboarding-arrow" aria-hidden="true"></span>
          <div class="zixi-onboarding-kicker">Quick Tour</div>
          <h2>${escapeHTML(step.title)}</h2>
          <p>${escapeHTML(step.body)}</p>
          <div class="zixi-onboarding-actions">
            <button class="zixi-onboarding-skip" type="button">Skip</button>
            <span class="zixi-onboarding-progress">${escapeHTML(step.progressLabel || `${onboardingState.stepIndex + 1} / ${onboardingState.steps.length}`)}</span>
            <button class="zixi-onboarding-next${nextLabelClass}" type="button">${escapeHTML(nextLabel)}</button>
          </div>
        </section>
      `;
      document.body.appendChild(overlay);
      document.body.classList.add("zixi-onboarding-active");

      const card = overlay.querySelector(".zixi-onboarding-card");
      const highlight = overlay.querySelector(".zixi-onboarding-highlight");
      const arrow = overlay.querySelector(".zixi-onboarding-arrow");
      if (step.interactive) {
        highlight.removeAttribute("aria-hidden");
        highlight.setAttribute("role", "button");
        highlight.setAttribute("tabindex", "0");
        highlight.setAttribute("aria-label", `体验：${step.title}`);
        highlight.addEventListener("click", () => activateOnboardingTarget(step, target));
        highlight.addEventListener("keydown", (event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          activateOnboardingTarget(step, target);
        });
      }
      scheduleOnboardingReveal(target, card, highlight, arrow, overlay);
      onboardingPositionHandler = () => positionOnboardingOverlay(target, card, highlight, arrow);
      window.addEventListener("resize", onboardingPositionHandler);
      window.addEventListener("scroll", onboardingPositionHandler, true);

      overlay.querySelector(".zixi-onboarding-skip")?.addEventListener("click", () => finishOnboarding(true));
      overlay.querySelector(".zixi-onboarding-next")?.addEventListener("click", advanceOnboarding);
    });
  });
}

function showOnboardingStep(attempt = 0) {
  if (!onboardingState.active) return;
  if (isIntroOverlayActive()) {
    onboardingRetryTimer = window.setTimeout(() => showOnboardingStep(attempt + 1), 600);
    return;
  }

  const step = onboardingState.steps[onboardingState.stepIndex];
  if (!step) {
    finishOnboarding(true);
    return;
  }

  const normalizedPath = window.location.pathname.replace(/\/index\.html$/, "/");
  if (step.path && normalizedPath !== step.path) {
    setPendingOnboardingStep(onboardingState.stepIndex);
    window.location.href = step.path;
    return;
  }

  const target = findVisibleElement(step.selectors);
  if (!target) {
    if (attempt < 25) {
      onboardingRetryTimer = window.setTimeout(() => showOnboardingStep(attempt + 1), 400);
      return;
    }
    advanceOnboarding();
    return;
  }

  onboardingState.target = target;
  renderOnboardingStep(target);
}

function startOnboarding(mode, steps, startIndex = 0) {
  if (!steps.length) return;
  clearOnboardingOverlay();
  onboardingState = {
    active: true,
    mode,
    stepIndex: Math.max(0, Math.min(startIndex, steps.length - 1)),
    steps,
    target: null,
  };
  showOnboardingStep();
}

function advanceOnboarding() {
  const step = onboardingState.steps[onboardingState.stepIndex];
  if (!step) {
    finishOnboarding(true);
    return;
  }

  if (step.action === "open-login") {
    dismissLoginOnboarding();
    finishOnboarding(false);
    openAuthModal("signup");
    return;
  }

  if (step.action === "return-home") {
    clearPendingOnboardingReturnHome();
    resetOnboardingForNavigation();
    window.location.href = "/";
    return;
  }

  if (step.action === "go-gallery") {
    onboardingState.stepIndex += 1;
    setPendingOnboardingStep(onboardingState.stepIndex);
    clearOnboardingOverlay();
    window.location.href = "/masonry/";
    return;
  }

  if (onboardingState.stepIndex >= onboardingState.steps.length - 1) {
    finishOnboarding(true);
    return;
  }

  onboardingState.stepIndex += 1;
  if (onboardingState.mode === "user") setPendingOnboardingStep(onboardingState.stepIndex);
  showOnboardingStep();
}

function maybeShowLoginOnboarding() {
  if (currentSession?.user) return;
  if (onboardingAlwaysShowForTesting && onboardingLoginPromptShownThisPage) return;
  if (!onboardingAlwaysShowForTesting && hasDismissedLoginOnboarding()) return;
  if (!isHomePage()) return;
  onboardingLoginPromptShownThisPage = true;
  window.setTimeout(() => {
    if (!currentSession?.user && (onboardingAlwaysShowForTesting || !hasDismissedLoginOnboarding())) {
      startOnboarding("login", getLoginOnboardingSteps(), 0);
    }
  }, 900);
}

function maybeStartUserOnboarding(session = currentSession) {
  const user = session?.user;
  if (!user) return;

  const pendingStep = getPendingOnboardingStep();
  const shouldReturnHome = hasPendingOnboardingReturnHome();
  const shouldStartOnGallery = pendingStep > 0 && isGalleryPage();
  const shouldResumeOnHome = pendingStep > 0 && isHomePage();
  const shouldResumeCurrentTour = shouldStartOnGallery || shouldResumeOnHome;
  if (shouldReturnHome && !isHomePage()) {
    if (onboardingUserTourShownThisPage) return;
    onboardingUserTourShownThisPage = true;
    window.setTimeout(() => {
      if (currentSession?.user?.id === user.id && hasPendingOnboardingReturnHome() && !isHomePage()) {
        startOnboarding("return-home", getReturnHomeOnboardingSteps(), 0);
      }
    }, 700);
    return;
  }

  if (shouldReturnHome && isHomePage()) clearPendingOnboardingReturnHome();
  if (onboardingUserTourShownThisPage) return;
  if (hasStartedUserOnboardingThisVisit(user) && !shouldResumeCurrentTour) return;
  if (!isHomePage() && !shouldStartOnGallery) {
    clearPendingOnboardingStep();
    clearPendingOnboardingReturnHome();
    return;
  }

  onboardingUserTourShownThisPage = true;
  if (!shouldResumeCurrentTour) markUserOnboardingStartedThisVisit(user);
  const expectedPath = window.location.pathname.replace(/\/index\.html$/, "/");
  window.setTimeout(() => {
    const currentPath = window.location.pathname.replace(/\/index\.html$/, "/");
    if (currentSession?.user?.id === user.id && currentPath === expectedPath) {
      const startIndex = shouldStartOnGallery || shouldResumeOnHome ? pendingStep : 0;
      startOnboarding("user", getUserOnboardingSteps(), startIndex);
    }
  }, 900);
}
function getSupabaseClient() {
  if (!supabaseClientPromise) {
    supabaseClientPromise = import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm")
      .then(({ createClient }) => createClient(authConfig.supabaseUrl, authConfig.supabaseKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: "pkce",
        },
      }));
  }

  return supabaseClientPromise;
}

function getUserDisplayName(user) {
  if (!user) return "";
  return user.user_metadata?.user_name || user.user_metadata?.preferred_username || user.user_metadata?.name || user.user_metadata?.account_name || user.email || "Blog User";
}

function getUserAvatar(user) {
  return user?.user_metadata?.avatar_url || user?.user_metadata?.picture || "";
}

function createAuthControlItem(className) {
  const item = document.createElement("li");
  item.className = className;
  item.innerHTML = `
    <button class="blog-auth-button" type="button" data-auth-action="sign-in">
      <i class="fa-regular fa-user fa-fw"></i>
      <span data-auth-label>LOGIN</span>
    </button>
    <div class="blog-auth-menu" hidden>
      <div class="blog-auth-profile">
        <span class="blog-auth-avatar" aria-hidden="true"></span>
        <span class="blog-auth-name">未登录</span>
      </div>
      <button class="blog-auth-signout" type="button">退出登录</button>
    </div>
  `;

  item.querySelector(".blog-auth-button").addEventListener("click", handleAuthButtonClick);
  item.querySelector(".blog-auth-signout").addEventListener("click", signOut);

  return item;
}

function createAuthorControlItem(className) {
  const item = document.createElement("li");
  item.className = className;
  item.hidden = true;
  item.innerHTML = `
    <button class="blog-author-tool-button" type="button" data-author-action="new-post" aria-label="Write a new post" title="Write a new post">
      <i class="fa-regular fa-pen-to-square" aria-hidden="true"></i>
    </button>
    <button class="blog-author-tool-button" type="button" data-author-action="invisible-posts" aria-label="Invisible posts" title="Invisible posts">
      <i class="fa-regular fa-folder-open" aria-hidden="true"></i>
    </button>
  `;

  item.querySelector('[data-author-action="new-post"]')?.addEventListener("click", () => openAuthorEditor());
  item.querySelector('[data-author-action="invisible-posts"]')?.addEventListener("click", openInvisiblePostDirectory);
  return item;
}

function injectAuthControls() {
  injectAuthModal();
  injectAuthorEditorModal();

  const navbarList = document.querySelector(".navbar-list");
  if (navbarList && !document.querySelector(".blog-auth-nav")) {
    navbarList.appendChild(createAuthControlItem("navbar-item blog-auth-nav"));
  }
  if (navbarList && !document.querySelector(".blog-author-tools-nav")) {
    navbarList.appendChild(createAuthorControlItem("navbar-item blog-author-tools blog-author-tools-nav"));
  }

  const drawerList = document.querySelector(".drawer-navbar-list");
  if (drawerList && !document.querySelector(".blog-auth-drawer")) {
    drawerList.appendChild(createAuthControlItem("drawer-navbar-item text-base my-1.5 flex flex-col w-full blog-auth-drawer"));
  }
  if (drawerList && !document.querySelector(".blog-author-tools-drawer")) {
    drawerList.appendChild(createAuthorControlItem("drawer-navbar-item text-base my-1.5 flex flex-row gap-2 w-full blog-author-tools blog-author-tools-drawer"));
  }
  updateAuthorToolVisibility();
}

async function handleAuthButtonClick(event) {
  if (currentSession?.user) {
    const authItem = event.currentTarget.closest(".blog-auth-nav, .blog-auth-drawer");
    const menu = authItem?.querySelector(".blog-auth-menu");
    if (menu) menu.hidden = !menu.hidden;
    return;
  }

  openAuthModal();
}

function getAuthRedirectUrl() {
  return window.location.href.split("#")[0];
}

function injectAuthModal() {
  if (document.querySelector(".blog-auth-modal")) return;

  const modal = document.createElement("div");
  modal.className = "blog-auth-modal";
  modal.hidden = true;
  modal.innerHTML = `
    <div class="blog-auth-modal-backdrop" data-auth-close></div>
    <section class="blog-auth-panel" role="dialog" aria-modal="true" aria-labelledby="blog-auth-title">
      <button class="blog-auth-close" type="button" data-auth-close aria-label="\u5173\u95ed\u767b\u5f55\u7a97\u53e3">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
      <div class="blog-auth-panel-header">
        <span class="blog-auth-panel-icon" aria-hidden="true"><i class="fa-regular fa-user"></i></span>
        <div>
          <h2 id="blog-auth-title">\u767b\u5f55/\u6ce8\u518c</h2>
        </div>
      </div>
      <button class="blog-auth-github" type="button">
        ${githubIconMarkup}
        <span>\u4f7f\u7528 GitHub \u767b\u5f55</span>
      </button>
      <div class="blog-auth-divider"><span>\u6216\u4f7f\u7528\u81ea\u5b9a\u4e49\u8d26\u53f7</span></div>
      <div class="blog-auth-tabs" role="tablist" aria-label="\u767b\u5f55\u6216\u6ce8\u518c">
        <button class="blog-auth-tab is-active" type="button" data-auth-mode="login" role="tab" aria-selected="true">\u767b\u5f55</button>
        <button class="blog-auth-tab" type="button" data-auth-mode="signup" role="tab" aria-selected="false">\u6ce8\u518c</button>
      </div>
      <form class="blog-auth-account-form" data-mode="login">
        <label>
          <span class="blog-auth-account-label">\u8d26\u53f7</span>
          <input class="blog-auth-account" type="text" autocomplete="username" maxlength="80" placeholder="\u4e4b\u524d\u6ce8\u518c\u7684\u8d26\u53f7" required>
          <small class="blog-auth-account-hint" hidden>\u81ea\u5b9a\u4e49\u8d26\u53f7\u5373\u53ef\u4f7f\u7528\u3002\u8d26\u53f7\u53ef\u4ee5\u53c2\u8003\u90ae\u7bb1\u3001\u624b\u673a\u53f7\uff0c\u53ea\u8981\u548c\u522b\u4eba\u4e0d\u4e00\u6837\u5c31\u884c\u3002</small>
        </label>
        <label>
          <span>\u5bc6\u7801</span>
          <input class="blog-auth-password" type="password" autocomplete="current-password" minlength="6" placeholder="\u4e4b\u524d\u8bbe\u7f6e\u7684\u5bc6\u7801" required>
        </label>
        <label class="blog-auth-nickname-field" hidden>
          <span>\u6635\u79f0</span>
          <input class="blog-auth-display-name" type="text" autocomplete="nickname" maxlength="40" placeholder="\u663e\u793a\u5728\u8bc4\u8bba\u91cc\u7684\u540d\u5b57">
        </label>
        <button class="blog-auth-account-submit" type="submit">\u767b\u5f55</button>
        <button class="blog-auth-forgot" type="button">\u5fd8\u8bb0\u5bc6\u7801\uff1f</button>
        <div class="blog-auth-forgot-note" hidden>\u90a3\u5c31\u8054\u7cfb Zixi \u6216\u8005\u91cd\u65b0\u6ce8\u518c\u4e00\u4e2a\u8d26\u53f7\u53ed</div>
        <p class="blog-auth-email-status" role="status"></p>
      </form>
    </section>
  `;

  document.body.appendChild(modal);
  modal.querySelectorAll("[data-auth-close]").forEach((node) => {
    node.addEventListener("click", closeAuthModal);
  });
  modal.querySelector(".blog-auth-github")?.addEventListener("click", signInWithGitHub);
  modal.querySelectorAll(".blog-auth-tab").forEach((tab) => {
    tab.addEventListener("click", () => setAuthMode(tab.dataset.authMode || "login"));
  });
  modal.querySelector(".blog-auth-forgot")?.addEventListener("click", showAuthForgotNote);
  modal.querySelector(".blog-auth-account-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const mode = event.currentTarget.dataset.mode || "login";
    if (mode === "signup") {
      signUpWithAccount();
    } else {
      signInWithAccount();
    }
  });
}

function openAuthModal(mode = "login") {
  injectAuthModal();
  setAuthMode(mode);
  const modal = document.querySelector(".blog-auth-modal");
  if (!modal) return;

  modal.hidden = false;
  document.body.classList.add("blog-auth-modal-open");
  modal.querySelector(".blog-auth-account")?.focus();
}

function closeAuthModal() {
  const modal = document.querySelector(".blog-auth-modal");
  if (!modal) return;

  modal.hidden = true;
  document.body.classList.remove("blog-auth-modal-open");
}

function setAuthMode(mode) {
  const form = document.querySelector(".blog-auth-account-form");
  const submit = document.querySelector(".blog-auth-account-submit");
  const nicknameField = document.querySelector(".blog-auth-nickname-field");
  const password = document.querySelector(".blog-auth-password");
  const account = document.querySelector(".blog-auth-account");
  const accountLabel = document.querySelector(".blog-auth-account-label");
  const accountHint = document.querySelector(".blog-auth-account-hint");
  const forgot = document.querySelector(".blog-auth-forgot");
  const forgotNote = document.querySelector(".blog-auth-forgot-note");
  const normalizedMode = mode === "signup" ? "signup" : "login";
  const isSignup = normalizedMode === "signup";

  if (form) form.dataset.mode = normalizedMode;
  if (submit) submit.textContent = isSignup ? "\u5b8c\u6210\u6ce8\u518c" : "\u767b\u5f55";
  if (nicknameField) nicknameField.hidden = !isSignup;
  if (password) {
    password.autocomplete = isSignup ? "new-password" : "current-password";
    password.placeholder = isSignup ? "\u81f3\u5c11 6 \u4f4d" : "\u4e4b\u524d\u8bbe\u7f6e\u7684\u5bc6\u7801";
  }
  if (account) account.placeholder = isSignup ? "\u90ae\u7bb1 / \u624b\u673a\u53f7 / \u81ea\u5b9a\u4e49\u8d26\u53f7" : "\u4e4b\u524d\u6ce8\u518c\u7684\u8d26\u53f7";
  if (accountLabel) accountLabel.textContent = isSignup ? "\u81ea\u5b9a\u4e49\u8d26\u53f7" : "\u8d26\u53f7";
  if (accountHint) accountHint.hidden = !isSignup;
  if (forgot) forgot.hidden = isSignup;
  if (forgotNote) forgotNote.hidden = true;
  document.querySelectorAll(".blog-auth-tab").forEach((tab) => {
    const isActive = tab.dataset.authMode === normalizedMode;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-selected", isActive ? "true" : "false");
  });
  setAuthEmailStatus("");
}

function showAuthForgotNote() {
  const note = document.querySelector(".blog-auth-forgot-note");
  if (!note) return;

  window.clearTimeout(authForgotNoteTimer);
  if (!note.dataset.handwritingSource) note.dataset.handwritingSource = note.textContent || "";
  note.textContent = note.dataset.handwritingSource;
  note.hidden = false;
  note.classList.remove("is-leaving", "is-visible");
  void note.offsetWidth;
  note.classList.add("is-visible");

  const leaveDelay = getHandwrittenNoteLeaveDelay(note);
  authForgotNoteTimer = window.setTimeout(() => {
    note.classList.add("is-leaving");
    window.setTimeout(() => {
      note.hidden = true;
      note.classList.remove("is-visible", "is-leaving");
      note.textContent = note.dataset.handwritingSource || "";
    }, 820);
  }, leaveDelay);
}

function setAuthEmailStatus(message, isError = false) {
  const status = document.querySelector(".blog-auth-email-status");
  if (!status) return;

  status.textContent = message;
  status.classList.toggle("is-error", isError);
}

function normalizeCustomAccount(account) {
  return account.trim().replace(/\s+/g, " ").toLowerCase();
}

function accountToInternalEmail(account) {
  const bytes = new TextEncoder().encode(account);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  const encoded = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  return `u_${encoded}@zixi.local`;
}

function getAuthAccountFormValues(requireNickname = false) {
  const rawAccount = document.querySelector(".blog-auth-account")?.value || "";
  const account = normalizeCustomAccount(rawAccount);
  const password = document.querySelector(".blog-auth-password")?.value || "";
  const displayName = document.querySelector(".blog-auth-display-name")?.value.trim() || "";

  if (!account || !password) {
    setAuthEmailStatus("\u8bf7\u586b\u5199\u8d26\u53f7\u548c\u5bc6\u7801\u3002", true);
    return null;
  }

  if (account.length < 3 || account.length > 80) {
    setAuthEmailStatus("\u8d26\u53f7\u957f\u5ea6\u9700\u8981\u5728 3 \u5230 80 \u4e2a\u5b57\u7b26\u4e4b\u95f4\u3002", true);
    return null;
  }

  if (!/^[\p{L}\p{N}@._+\-\s]+$/u.test(account)) {
    setAuthEmailStatus("\u8d26\u53f7\u53ea\u80fd\u5305\u542b\u6587\u5b57\u3001\u6570\u5b57\u3001\u7a7a\u683c\u3001@\u3001\u70b9\u3001\u4e0b\u5212\u7ebf\u3001\u52a0\u53f7\u6216\u77ed\u6a2a\u7ebf\u3002", true);
    return null;
  }

  if (password.length < 6) {
    setAuthEmailStatus("\u5bc6\u7801\u81f3\u5c11\u9700\u8981 6 \u4f4d\u3002", true);
    return null;
  }

  if (requireNickname && !displayName) {
    setAuthEmailStatus("\u6ce8\u518c\u65f6\u8bf7\u8bbe\u7f6e\u4e00\u4e2a\u6635\u79f0\u3002", true);
    return null;
  }

  return {
    account,
    password,
    displayName: displayName || account,
    internalEmail: accountToInternalEmail(account),
  };
}

async function signInWithAccount() {
  const values = getAuthAccountFormValues(false);
  if (!values) return;

  setAuthEmailStatus("\u6b63\u5728\u767b\u5f55...");

  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: values.internalEmail,
      password: values.password,
    });

    if (error) throw error;

    currentSession = data.session;
    updateAuthUI(currentSession);
    setAuthEmailStatus("\u767b\u5f55\u6210\u529f\u3002");
    setTimeout(closeAuthModal, 450);
  } catch (error) {
    console.warn("Custom account sign-in failed", error);
    setAuthEmailStatus("\u767b\u5f55\u5931\u8d25\u3002\u8bf7\u786e\u8ba4\u8d26\u53f7\u548c\u5bc6\u7801\u6b63\u786e\u3002", true);
  }
}

async function signUpWithAccount() {
  const values = getAuthAccountFormValues(true);
  if (!values) return;

  setAuthEmailStatus("\u6b63\u5728\u6ce8\u518c...");

  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase.auth.signUp({
      email: values.internalEmail,
      password: values.password,
      options: {
        data: {
          name: values.displayName,
          account_name: values.account,
          auth_method: "custom_account",
        },
      },
    });

    if (error) throw error;

    if (!data.session) {
      setAuthEmailStatus("\u6ce8\u518c\u8bf7\u6c42\u5df2\u63d0\u4ea4\uff0c\u4f46 Supabase \u4ecd\u8981\u6c42\u90ae\u7bb1\u9a8c\u8bc1\u3002\u8bf7\u5728\u540e\u53f0\u5173\u95ed Confirm email\u3002", true);
      return;
    }

    currentSession = data.session;
    updateAuthUI(currentSession);
    setAuthEmailStatus("\u6ce8\u518c\u6210\u529f\uff0c\u5df2\u81ea\u52a8\u767b\u5f55\u3002");
    setTimeout(closeAuthModal, 450);
  } catch (error) {
    console.warn("Custom account sign-up failed", error);
    const message = /already|registered|exists/i.test(error?.message || "")
      ? "\u8fd9\u4e2a\u8d26\u53f7\u5df2\u7ecf\u88ab\u4f7f\u7528\uff0c\u8bf7\u6362\u4e00\u4e2a\u3002"
      : "\u6ce8\u518c\u5931\u8d25\u3002\u8bf7\u786e\u8ba4\u8d26\u53f7\u672a\u88ab\u5360\u7528\uff0c\u5e76\u4e14 Supabase \u5df2\u5173\u95ed\u90ae\u7bb1\u9a8c\u8bc1\u3002";
    setAuthEmailStatus(message, true);
  }
}

async function signInWithGitHub() {
  const supabase = await getSupabaseClient();
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: {
      redirectTo: getAuthRedirectUrl(),
      scopes: "public_repo read:user user:email",
    },
  });
  if (error) throw error;
}

async function reconnectAuthorGithub() {
  if (!isGithubProviderSession(currentSession)) {
    setAuthorStatus("请使用 GitHub 登录后再连接编辑权限。", true);
    return;
  }

  setAuthorStatus("正在连接 GitHub 编辑权限…", false, true);
  try {
    await signInWithGitHub();
  } catch (error) {
    console.warn("GitHub editor authorization failed", error);
    setAuthorStatus(`GitHub 连接失败：${error.message || "请稍后重试。"}`, true);
  }
}

async function signOut() {
  const supabase = await getSupabaseClient();
  await supabase.auth.signOut();
  clearAuthorGithubProviderToken();
  currentSession = null;
  updateAuthUI(null);
}

function updateAuthUI(session) {
  const user = session?.user || null;
  const authButtons = document.querySelectorAll(".blog-auth-button");
  const authLabels = document.querySelectorAll("[data-auth-label]");
  const authMenus = document.querySelectorAll(".blog-auth-menu");
  const authNames = document.querySelectorAll(".blog-auth-name");
  const authAvatars = document.querySelectorAll(".blog-auth-avatar");

  if (!authButtons.length) return;

  if (!user) {
    setAuthorSessionState({ allowed: false, token: "", login: "", checkedToken: "" });
    authButtons.forEach((button) => {
      button.dataset.authAction = "sign-in";
      button.classList.remove("is-signed-in");
    });
    authLabels.forEach((label) => {
      label.textContent = "LOGIN";
    });
    authMenus.forEach((menu) => {
      menu.hidden = true;
    });
    authNames.forEach((name) => {
      name.textContent = "未登录";
    });
    authAvatars.forEach((avatar) => {
      avatar.style.backgroundImage = "";
      avatar.textContent = "";
    });
    maybeShowLoginOnboarding();
    return;
  }

  const name = getUserDisplayName(user);
  const avatar = getUserAvatar(user);

  authButtons.forEach((button) => {
    button.dataset.authAction = "profile";
    button.classList.add("is-signed-in");
  });
  authLabels.forEach((label) => {
    label.textContent = name;
  });
  authNames.forEach((nameNode) => {
    nameNode.textContent = name;
  });
  authAvatars.forEach((avatarNode) => {
    avatarNode.textContent = avatar ? "" : name.slice(0, 1).toUpperCase();
    avatarNode.style.backgroundImage = avatar ? `url("${avatar}")` : "";
  });
  refreshAuthorAccess(session);
  maybeStartUserOnboarding(session);
}

function getGithubLoginFromUser(user) {
  if (!user) return "";
  return String(
    user.user_metadata?.user_name ||
    user.user_metadata?.preferred_username ||
    user.user_metadata?.login ||
    "",
  ).trim();
}

function isGithubProviderSession(session) {
  const appMeta = session?.user?.app_metadata || {};
  const providers = Array.isArray(appMeta.providers) ? appMeta.providers : [];
  return appMeta.provider === "github" || providers.includes("github");
}

function readAuthorGithubProviderToken() {
  try {
    return localStorage.getItem(authorGithubProviderTokenStorageKey) || "";
  } catch (error) {
    return "";
  }
}

function writeAuthorGithubProviderToken(token) {
  try {
    if (token) localStorage.setItem(authorGithubProviderTokenStorageKey, token);
  } catch (error) {
    console.warn("GitHub provider token could not be cached", error);
  }
}

function clearAuthorGithubProviderToken() {
  try {
    localStorage.removeItem(authorGithubProviderTokenStorageKey);
  } catch (error) {}
}

function updateAuthorToolVisibility() {
  document.querySelectorAll(".blog-author-tools").forEach((item) => {
    item.hidden = !authorSessionState.allowed;
  });
}

function updateAuthorEditorConnectionControl() {
  document.querySelectorAll("[data-author-reconnect-github]").forEach((button) => {
    button.hidden = Boolean(authorSessionState.token);
  });
}

function setAuthorSessionState(nextState) {
  authorSessionState = { ...authorSessionState, ...nextState };
  updateAuthorToolVisibility();
  updateAuthorEditorConnectionControl();
}

async function refreshAuthorAccess(session) {
  const login = getGithubLoginFromUser(session?.user);
  const isOwnerMetadata = isGithubProviderSession(session) && login.toLowerCase() === authorEditorConfig.owner.toLowerCase();
  const providerToken = session?.provider_token || "";

  if (!isOwnerMetadata) {
    setAuthorSessionState({ allowed: false, token: "", login: "", checkedToken: "" });
    return;
  }

  if (providerToken) writeAuthorGithubProviderToken(providerToken);
  const token = providerToken || readAuthorGithubProviderToken();

  setAuthorSessionState({ allowed: true, token, login });

  if (!token || authorSessionState.checkedToken === token) return;
  try {
    const data = await githubRequest("/user", { token });
    const verifiedLogin = String(data?.login || "").trim();
    setAuthorSessionState({
      allowed: verifiedLogin.toLowerCase() === authorEditorConfig.owner.toLowerCase(),
      token,
      login: verifiedLogin || login,
      checkedToken: token,
    });
  } catch (error) {
    console.warn("GitHub owner verification failed", error);
    clearAuthorGithubProviderToken();
    setAuthorSessionState({ allowed: false, token: "", login: "", checkedToken: "" });
  }
}

function injectAuthorEditorModal() {
  if (document.querySelector(".blog-author-modal")) {
    installAuthorEditorClipboardHandlers();
    return;
  }

  const modal = document.createElement("div");
  modal.className = "blog-author-modal";
  modal.hidden = true;
  modal.innerHTML = `
    <div class="blog-author-modal-backdrop" data-author-close></div>
    <section class="blog-author-panel" role="dialog" aria-modal="true" aria-labelledby="blog-author-title">
      <button class="blog-author-close" type="button" data-author-close aria-label="Close author editor">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
      <div class="blog-author-panel-header">
        <span class="blog-author-panel-icon" aria-hidden="true"><i class="fa-regular fa-pen-to-square"></i></span>
        <div>
          <h2 id="blog-author-title">Markdown Editor</h2>
          <p>Write, preview, and commit posts to GitHub.</p>
        </div>
      </div>
      <div class="blog-author-fields">
        <label>
          <span>Title</span>
          <input class="blog-author-title-input" type="text" maxlength="120" placeholder="Post title">
        </label>
        <label>
          <span>Slug</span>
          <input class="blog-author-slug-input" type="text" maxlength="90" placeholder="auto-generated-from-title">
        </label>
        <div class="blog-author-visibility" role="radiogroup" aria-label="Post visibility">
          <button class="is-active" type="button" data-author-visibility="visible" aria-pressed="true">visible</button>
          <button type="button" data-author-visibility="invisible" aria-pressed="false">invisible</button>
        </div>
        <div class="blog-author-editor-shell">
          <textarea class="blog-author-markdown-input" rows="16" spellcheck="true" placeholder="# Start writing..."></textarea>
          <div class="blog-author-preview markdown-body" hidden></div>
          <p class="blog-author-inline-status" role="status" aria-live="polite"></p>
        </div>
        <div class="blog-author-actions">
          <button class="blog-author-secondary" type="button" data-author-preview>
            <i class="fa-regular fa-eye" aria-hidden="true"></i>
            <span>Preview</span>
          </button>
          <button class="blog-author-secondary" type="button" data-author-refresh-preview title="重新请求预览中的图片资源">
            <i class="fa-solid fa-arrows-rotate" aria-hidden="true"></i>
            <span>刷新预览</span>
          </button>
          <button class="blog-author-secondary" type="button" data-author-reconnect-github hidden>
            <i class="fa-brands fa-github" aria-hidden="true"></i>
            <span>重新连接 GitHub</span>
          </button>
          <button class="blog-author-primary" type="button" data-author-save>
            <i class="fa-regular fa-code-commit" aria-hidden="true"></i>
            <span>保存并commit</span>
          </button>
        </div>
        <p class="blog-author-status" role="status"></p>
      </div>
    </section>
  `;

  document.body.appendChild(modal);
  modal.querySelectorAll("[data-author-close]").forEach((node) => {
    node.addEventListener("click", closeAuthorEditor);
  });
  modal.querySelector(".blog-author-title-input")?.addEventListener("input", syncSlugFromTitle);
  modal.querySelector(".blog-author-slug-input")?.addEventListener("input", (event) => {
    event.currentTarget.dataset.edited = "true";
  });
  installAuthorEditorClipboardHandlers();
  modal.querySelectorAll("[data-author-visibility]").forEach((button) => {
    button.addEventListener("click", () => setAuthorVisibility(button.dataset.authorVisibility || "visible"));
  });
  modal.querySelector("[data-author-preview]")?.addEventListener("click", toggleAuthorPreview);
  modal.querySelector("[data-author-refresh-preview]")?.addEventListener("click", refreshAuthorPreview);
  modal.querySelector("[data-author-reconnect-github]")?.addEventListener("click", reconnectAuthorGithub);
  modal.querySelector(".blog-author-preview")?.addEventListener("click", handleAuthorPreviewClick);
  modal.querySelector("[data-author-save]")?.addEventListener("click", saveAuthorPost);
  updateAuthorEditorConnectionControl();
}

function openAuthorEditor(post = null) {
  if (!authorSessionState.allowed) return;
  injectAuthorEditorModal();
  activeAuthorPost = post;

  const modal = document.querySelector(".blog-author-modal");
  if (!modal) return;
  modal.querySelector(".blog-author-directory")?.remove();
  const titleInput = modal.querySelector(".blog-author-title-input");
  const slugInput = modal.querySelector(".blog-author-slug-input");
  const markdownInput = modal.querySelector(".blog-author-markdown-input");
  const preview = modal.querySelector(".blog-author-preview");

  titleInput.value = post?.title || "";
  slugInput.value = post?.slug || "";
  slugInput.dataset.edited = post?.slug ? "true" : "false";
  markdownInput.value = post?.markdown || "";
  authorPreviewResourceVersion = "";
  if (preview) {
    preview.hidden = true;
    preview.innerHTML = "";
  }
  setAuthorVisibility(post?.visibility || "visible");
  setAuthorStatus("");

  modal.hidden = false;
  document.body.classList.add("blog-author-modal-open");
  titleInput.focus();
}

function closeAuthorEditor() {
  const modal = document.querySelector(".blog-author-modal");
  if (!modal) return;
  modal.hidden = true;
  document.body.classList.remove("blog-author-modal-open");
}

function setAuthorStatus(message, isError = false, isBusy = false) {
  document.querySelectorAll(".blog-author-status, .blog-author-inline-status").forEach((status) => {
    status.textContent = message;
    status.classList.toggle("is-error", isError);
    status.classList.toggle("is-busy", isBusy);
    status.classList.toggle("is-visible", Boolean(message));
  });
}

function setAuthorVisibility(value) {
  const visibility = value === "invisible" ? "invisible" : "visible";
  document.querySelectorAll("[data-author-visibility]").forEach((button) => {
    const active = button.dataset.authorVisibility === visibility;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function getAuthorVisibility() {
  const active = document.querySelector("[data-author-visibility].is-active");
  return active?.dataset.authorVisibility === "invisible" ? "invisible" : "visible";
}

function slugifyPostTitle(value) {
  const ascii = value
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return ascii || `post-${new Date().toISOString().slice(0, 10)}`;
}

function syncSlugFromTitle() {
  const modal = document.querySelector(".blog-author-modal");
  const slugInput = modal?.querySelector(".blog-author-slug-input");
  const titleInput = modal?.querySelector(".blog-author-title-input");
  if (!slugInput || !titleInput || slugInput.dataset.edited === "true") return;
  slugInput.value = slugifyPostTitle(titleInput.value);
}

function getEditorValues() {
  const modal = document.querySelector(".blog-author-modal");
  const title = modal?.querySelector(".blog-author-title-input")?.value.trim() || "";
  const slugValue = modal?.querySelector(".blog-author-slug-input")?.value.trim() || "";
  const markdown = modal?.querySelector(".blog-author-markdown-input")?.value || "";
  const slug = slugifyPostTitle(slugValue || title);
  const visibility = getAuthorVisibility();

  if (!title) throw new Error("Please enter a title.");
  if (!markdown.trim()) throw new Error("Please write some Markdown content.");

  return { title, slug, markdown, visibility };
}

function getCurrentAuthorSlug() {
  const modal = document.querySelector(".blog-author-modal");
  const title = modal?.querySelector(".blog-author-title-input")?.value.trim() || "";
  const slugValue = modal?.querySelector(".blog-author-slug-input")?.value.trim() || "";
  return slugifyPostTitle(slugValue || title || activeAuthorPost?.slug || "draft");
}

function getImageExtensionFromMime(mimeValue) {
  const mime = String(mimeValue || "").toLowerCase();
  if (mime.includes("png")) return "png";
  if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";
  if (mime.includes("gif")) return "gif";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("avif")) return "avif";
  if (mime.includes("svg")) return "svg";
  return "";
}

function getImageExtension(file) {
  const nameMatch = String(file?.name || "").toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = nameMatch?.[1];
  if (ext && /^(png|jpe?g|gif|webp|avif|svg)$/.test(ext)) return ext === "jpeg" ? "jpg" : ext;
  return getImageExtensionFromMime(file?.type) || "png";
}

function isImageFile(file) {
  if (!file) return false;
  const type = String(file.type || "").toLowerCase();
  if (type.startsWith("image/")) return true;
  return /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(String(file.name || ""));
}

function getPastedImageAlt(source, fallback = "image") {
  const name = String(source?.name || source?.file?.name || "").replace(/\.[^.]+$/, "").trim();
  return name ? name.replace(/[|\n\r[\]()]/g, " ").replace(/\s+/g, " ").slice(0, 80) : fallback;
}

function buildPastedImagePath(source, index) {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  const slug = getCurrentAuthorSlug();
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const random = Math.random().toString(36).slice(2, 8);
  const ext = source?.extension || getImageExtension(source?.file || source);
  return `${authorEditorConfig.imageDir}/${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())}/${slug}-${stamp}-${index + 1}-${random}.${ext}`;
}

async function fileToBase64(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.slice(index, index + chunkSize));
  }
  return btoa(binary);
}

function insertTextAtTextareaSelection(textarea, text) {
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? start;
  const before = textarea.value.slice(0, start);
  const after = textarea.value.slice(end);
  const prefix = before && !before.endsWith("\n") ? "\n" : "";
  const suffix = after && !after.startsWith("\n") ? "\n" : "";
  textarea.setRangeText(`${prefix}${text}${suffix}`, start, end, "end");
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
  textarea.focus();
}

function replaceTextareaText(textarea, fromText, toText) {
  const index = textarea.value.indexOf(fromText);
  if (index === -1) return false;
  textarea.setRangeText(toText, index, index + fromText.length, "end");
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
}

function getDataUrlImageSources(html) {
  const dataUrls = [];
  const pattern = /<img\b[^>]*\bsrc=["'](data:image\/[^"']+)["']/gi;
  let match = pattern.exec(String(html || ""));
  while (match) {
    dataUrls.push(match[1].replace(/&amp;/g, "&"));
    match = pattern.exec(String(html || ""));
  }
  return dataUrls
    .map((dataUrl, index) => {
      const parsed = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i);
      if (!parsed) return null;
      const extension = getImageExtensionFromMime(parsed[1]) || "png";
      return {
        kind: "data-url",
        name: `pasted-image-${index + 1}.${extension}`,
        type: parsed[1],
        extension,
        content: parsed[2].replace(/\s/g, ""),
      };
    })
    .filter(Boolean);
}

function getImageExtensionFromUrl(value) {
  try {
    const pathname = new URL(String(value || "")).pathname;
    const match = pathname.toLowerCase().match(/\.([a-z0-9]+)$/);
    const extension = match?.[1] || "";
    if (/^(png|jpe?g|gif|webp|avif|svg)$/.test(extension)) return extension === "jpeg" ? "jpg" : extension;
  } catch (error) {}
  return "";
}

function getRemoteHtmlImageSources(html) {
  const urls = [];
  const pattern = /<img\b[^>]*\bsrc=["'](https?:\/\/[^"']+)["']/gi;
  let match = pattern.exec(String(html || ""));
  while (match) {
    urls.push(match[1].replace(/&amp;/g, "&"));
    match = pattern.exec(String(html || ""));
  }
  return urls.map((url, index) => {
    const extension = getImageExtensionFromUrl(url) || "png";
    let name = `pasted-image-${index + 1}.${extension}`;
    try {
      const filename = new URL(url).pathname.split("/").pop();
      if (filename && /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(filename)) name = filename;
    } catch (error) {}
    return {
      kind: "remote-url",
      url,
      name,
      extension,
    };
  });
}

function collectImageFilesFromDataTransfer(dataTransfer) {
  const items = Array.from(dataTransfer?.items || []);
  const itemFiles = items
    .filter((item) => item.kind === "file")
    .map((item) => item.getAsFile())
    .filter(isImageFile);
  const directFiles = Array.from(dataTransfer?.files || []).filter(isImageFile);
  return [...itemFiles, ...directFiles].filter((file, index, files) => (
    files.findIndex((candidate) => candidate.name === file.name && candidate.size === file.size && candidate.type === file.type) === index
  ));
}

function collectPastedImageSources(event) {
  const dataTransfer = event.clipboardData || event.dataTransfer;
  const fileSources = collectImageFilesFromDataTransfer(dataTransfer).map((file) => ({
    kind: "file",
    file,
    name: file.name || "pasted-image",
    type: file.type || "",
  }));
  const html = dataTransfer?.getData?.("text/html");
  const htmlSources = getDataUrlImageSources(html);
  const directSources = [...fileSources, ...htmlSources];
  const sources = directSources.length ? directSources : getRemoteHtmlImageSources(html);
  return sources.filter((source, index, allSources) => {
    const key = source.kind === "file"
      ? `${source.name}:${source.file?.size || 0}:${source.type}`
      : source.kind === "data-url"
        ? `${source.name}:${source.content?.slice(0, 80)}`
        : source.url;
    return allSources.findIndex((candidate) => {
      const candidateKey = candidate.kind === "file"
        ? `${candidate.name}:${candidate.file?.size || 0}:${candidate.type}`
        : candidate.kind === "data-url"
          ? `${candidate.name}:${candidate.content?.slice(0, 80)}`
          : candidate.url;
      return candidateKey === key;
    }) === index;
  });
}

function dataTransferMayContainImages(dataTransfer) {
  const types = [
    ...Array.from(dataTransfer?.types || []),
    ...Array.from(dataTransfer?.items || []).map((item) => item.type),
  ].map((type) => String(type).toLowerCase());
  const html = String(dataTransfer?.getData?.("text/html") || "");
  return types.some((type) => type === "files" || type.startsWith("image/")) || /<img\b/i.test(html);
}

function dataTransferHasNoTypes(dataTransfer) {
  const types = [
    ...Array.from(dataTransfer?.types || []),
    ...Array.from(dataTransfer?.items || []).map((item) => item.type),
  ].filter(Boolean);
  return types.length === 0;
}

async function collectAsyncClipboardImageSources() {
  if (!window.isSecureContext) {
    throw new Error("图片剪贴板读取需要 HTTPS 页面。请在公开站点中重试。");
  }
  if (!navigator.clipboard?.read) {
    throw new Error("当前浏览器不支持读取图片剪贴板。请直接粘贴截图或拖放图片文件。");
  }

  try {
    const clipboardItems = await navigator.clipboard.read();
    const sources = [];
    for (const item of clipboardItems) {
      const imageType = Array.from(item.types || []).find((type) => String(type).toLowerCase().startsWith("image/"));
      if (!imageType) continue;
      const blob = await item.getType(imageType);
      const extension = getImageExtensionFromMime(imageType) || getImageExtension(blob);
      const name = `clipboard-image-${sources.length + 1}.${extension}`;
      const file = typeof File === "function"
        ? new File([blob], name, { type: imageType })
        : blob;
      sources.push({
        kind: "file",
        file,
        name,
        type: imageType,
        extension,
      });
    }
    return sources;
  } catch (error) {
    console.warn("Async clipboard image read failed", error);
    if (error?.name === "NotAllowedError") {
      throw new Error("浏览器未授予剪贴板图片读取权限。请允许权限后重新粘贴。");
    }
    throw new Error("无法读取剪贴板中的图片。请重新复制图片或使用截图后再试。");
  }
}

function getActiveAuthorTextarea(event) {
  const target = event?.target;
  if (target?.matches?.(".blog-author-markdown-input")) return target;
  if (target) return null;
  const modal = document.querySelector(".blog-author-modal:not([hidden])");
  return modal?.querySelector(".blog-author-markdown-input") || null;
}

function normalizeAuthorImagePath(value) {
  const raw = String(value || "")
    .trim()
    .replace(/^<|>$/g, "")
    .replace(/&amp;/g, "&")
    .split(/[?#]/, 1)[0]
    .replace(/^https?:\/\/[^/]+/i, "")
    .replace(/^\/+/, "");
  return raw.includes("..") ? "" : raw;
}

function getManagedAuthorImagePath(value) {
  const path = normalizeAuthorImagePath(value);
  const directory = `${authorEditorConfig.imageDir}/`;
  return path.startsWith(directory) ? path : "";
}

function appendAuthorPreviewResourceVersion(source, options) {
  if (!options?.authorPreview || !options.resourceVersion || !getManagedAuthorImagePath(source)) return source;
  return `${source}${source.includes("?") ? "&amp;" : "?"}zixi_preview=${options.resourceVersion}`;
}

function buildAuthorPreviewImage(alt, source, options) {
  const path = options?.authorPreview ? getManagedAuthorImagePath(source) : "";
  const previewSource = appendAuthorPreviewResourceVersion(source, options);
  if (!path) return `<img alt="${alt}" src="${previewSource}">`;

  return `<span class="blog-author-preview-image"><img alt="${alt}" src="${previewSource}"><button class="blog-author-preview-image-delete" type="button" data-author-delete-image="${path}" aria-label="删除此图片" title="删除此图片"><i class="fa-solid fa-trash-can" aria-hidden="true"></i></button></span>`;
}

function inlineMarkdown(value, options = {}) {
  return escapeHTML(value)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_match, alt, source) => buildAuthorPreviewImage(alt, source, options))
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a class="link" target="_blank" rel="noopener" href="$2">$1<i class="fa-solid fa-arrow-up-right ml-[0.2em] font-light align-text-top text-[0.7em] link-icon"></i></a>');
}

function markdownToHtml(markdown, options = {}) {
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  const html = [];
  let paragraph = [];
  let listOpen = false;
  let quoteOpen = false;
  let codeOpen = false;
  let codeLines = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    html.push(`<p>${inlineMarkdown(paragraph.join(" "), options)}</p>`);
    paragraph = [];
  };
  const closeList = () => {
    if (!listOpen) return;
    html.push("</ul>");
    listOpen = false;
  };
  const closeQuote = () => {
    if (!quoteOpen) return;
    html.push("</blockquote>");
    quoteOpen = false;
  };

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("```")) {
      if (codeOpen) {
        html.push(`<pre><code>${escapeHTML(codeLines.join("\n"))}</code></pre>`);
        codeLines = [];
        codeOpen = false;
      } else {
        flushParagraph();
        closeList();
        closeQuote();
        codeOpen = true;
      }
      return;
    }
    if (codeOpen) {
      codeLines.push(line);
      return;
    }
    if (!trimmed) {
      flushParagraph();
      closeList();
      closeQuote();
      return;
    }
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      closeList();
      closeQuote();
      html.push(`<h${heading[1].length}>${inlineMarkdown(heading[2], options)}</h${heading[1].length}>`);
      return;
    }
    const listItem = trimmed.match(/^[-*]\s+(.+)$/);
    if (listItem) {
      flushParagraph();
      closeQuote();
      if (!listOpen) {
        html.push("<ul>");
        listOpen = true;
      }
      html.push(`<li>${inlineMarkdown(listItem[1], options)}</li>`);
      return;
    }
    if (trimmed.startsWith(">")) {
      flushParagraph();
      closeList();
      if (!quoteOpen) {
        html.push("<blockquote>");
        quoteOpen = true;
      }
      html.push(`<p>${inlineMarkdown(trimmed.replace(/^>\s?/, ""), options)}</p>`);
      return;
    }
    paragraph.push(trimmed);
  });

  if (codeOpen) html.push(`<pre><code>${escapeHTML(codeLines.join("\n"))}</code></pre>`);
  flushParagraph();
  closeList();
  closeQuote();
  return html.join("\n");
}

function toggleAuthorPreview() {
  const modal = document.querySelector(".blog-author-modal");
  const preview = modal?.querySelector(".blog-author-preview");
  const textarea = modal?.querySelector(".blog-author-markdown-input");
  if (!preview || !textarea) return;
  const willShow = preview.hidden;
  preview.hidden = !willShow;
  textarea.hidden = willShow;
  if (willShow) renderAuthorPreview();
  const label = modal.querySelector("[data-author-preview] span");
  if (label) label.textContent = willShow ? "Edit" : "Preview";
}

function renderAuthorPreview() {
  const modal = document.querySelector(".blog-author-modal");
  const preview = modal?.querySelector(".blog-author-preview");
  const textarea = modal?.querySelector(".blog-author-markdown-input");
  if (!preview || !textarea) return false;

  preview.innerHTML = markdownToHtml(textarea.value, {
    authorPreview: true,
    resourceVersion: authorPreviewResourceVersion,
  });
  return true;
}

function refreshAuthorPreview() {
  const modal = document.querySelector(".blog-author-modal");
  const preview = modal?.querySelector(".blog-author-preview");
  const textarea = modal?.querySelector(".blog-author-markdown-input");
  if (!preview || !textarea) return;

  preview.hidden = false;
  textarea.hidden = true;
  authorPreviewResourceVersion = `${Date.now()}`;
  renderAuthorPreview();
  const label = modal.querySelector("[data-author-preview] span");
  if (label) label.textContent = "Edit";
  setAuthorStatus("预览已刷新，仅重新请求文中图片等博文资源。");
}

function removeAuthorMarkdownImageReferences(markdown, imagePath) {
  return String(markdown || "")
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (match, _alt, source) => (
      getManagedAuthorImagePath(source) === imagePath ? "" : match
    ))
    .replace(/\n{3,}/g, "\n\n");
}

async function deleteAuthorPreviewImage(imagePath) {
  const path = getManagedAuthorImagePath(imagePath);
  const modal = document.querySelector(".blog-author-modal");
  const textarea = modal?.querySelector(".blog-author-markdown-input");
  if (!path || !textarea) return;
  if (!authorSessionState.allowed || !authorSessionState.token) {
    setAuthorStatus("缺少 GitHub 编辑令牌。请点击“重新连接 GitHub”后再删除图片。", true);
    return;
  }

  const fileName = path.split("/").pop() || "该图片";
  if (!window.confirm(`确定删除 ${fileName} 吗？该图片会从 GitHub 仓库移除，并从当前 Markdown 中删除引用。`)) return;

  const deleteButtons = [...modal.querySelectorAll("[data-author-delete-image]")]
    .filter((button) => button.dataset.authorDeleteImage === path);
  deleteButtons.forEach((button) => { button.disabled = true; });
  setAuthorStatus("正在从 GitHub 删除图片…", false, true);

  try {
    const commit = await commitFilesToGithub([{ path, delete: true }], `Delete pasted post image: ${fileName}`);
    const nextMarkdown = removeAuthorMarkdownImageReferences(textarea.value, path);
    textarea.value = nextMarkdown;
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    renderAuthorPreview();
    setAuthorStatus(`图片已删除（${commit.sha.slice(0, 7)}），文内引用已移除。请保存博文以发布文章更新。`);
  } catch (error) {
    console.warn("Pasted image deletion failed", error);
    setAuthorStatus(`图片删除失败：${error.message || "请稍后重试。"}`, true);
  } finally {
    deleteButtons.forEach((button) => { button.disabled = false; });
  }
}

function handleAuthorPreviewClick(event) {
  const button = event.target.closest("[data-author-delete-image]");
  if (!button || button.disabled) return;
  event.preventDefault();
  deleteAuthorPreviewImage(button.dataset.authorDeleteImage || "");
}

function createExcerpt(markdown) {
  return String(markdown || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_`[\]()!-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

function formatPostDate(date) {
  return date.toISOString().slice(0, 10);
}

function formatPostDateTime(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function buildPostPath(date, slug) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())}/${slug}/`;
}

function buildSourcePath(date, slug) {
  return `${authorEditorConfig.sourceDir}/${formatPostDate(date)}-${slug}.md`;
}

function buildHomeArticleCard(post) {
  const href = `/${post.path}`;
  return `
    <li class="home-article-item" data-author-post-id="${escapeHTML(post.id)}">
      <div class="flex flex-col gap-5 px-7 pb-7 pt-7">
        <h3 class="home-article-title">
          <a href="${escapeHTML(href)}">${escapeHTML(post.title)}</a>
        </h3>
        <div class="home-article-content markdown-body">${escapeHTML(post.excerpt || "").replace(/\n/g, "<br>")}${post.excerpt ? "..." : ""}</div>
        <div class="home-article-meta-info-container">
          <div class="home-article-meta-info">
            <span><i class="fa-solid fa-calendars"></i>&nbsp;<span class="home-article-date" data-date="${escapeHTML(post.createdAt)}">${escapeHTML(post.date)}</span></span>
          </div>
          <a href="${escapeHTML(href)}">Read more<span class="seo-reader-text">${escapeHTML(post.title)}</span>&nbsp;<i class="fa-solid fa-angle-right"></i></a>
        </div>
      </div>
    </li>
  `;
}

function isArchiveIndexPage() {
  const path = window.location.pathname.replace(/\/index\.html$/, "/");
  return path === "/archives/" || path === "/archives";
}

function getArchivePostDate(post) {
  const raw = post?.createdAt || post?.date || "";
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getArchiveHref(post) {
  return `/${String(post.path || "").replace(/^\/+/, "")}`;
}

function getArchiveYear(post) {
  const date = getArchivePostDate(post);
  return date ? String(date.getFullYear()) : String(post?.date || "").slice(0, 4);
}

function getArchiveMonthDay(post) {
  const date = getArchivePostDate(post);
  if (date) {
    const pad = (value) => String(value).padStart(2, "0");
    return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
  const match = String(post?.date || "").match(/^\d{4}-(\d{2})-(\d{2})/);
  return match ? `${match[1]}-${match[2]}` : "";
}

function normalizeArchiveHref(value) {
  return String(value || "").replace(/\/index\.html$/, "/");
}

function buildArchiveArticleItem(post) {
  return `
    <li class="article-item space-y-2 px-6 pt-10 pb-2 text-xl relative border-l-2 border-border-color" date-is="${escapeHTML(getArchiveMonthDay(post))}" data-author-post-id="${escapeHTML(post.id || "")}">
      <a href="${escapeHTML(getArchiveHref(post))}" class="block w-fit">
        <span class="article-title my-0.5 text-2xl">${escapeHTML(post.title)}</span>
      </a>
    </li>
  `;
}

function buildArchiveYearSection(year) {
  return `
    <section class="archive-item mb-spacing-unit last:mb-0" data-archive-year="${escapeHTML(year)}">
      <div class="archive-item-header flex flex-row items-center mb-2">
        <span class="archive-year font-semibold text-3xl mr-2">${escapeHTML(year)}</span>
        <span class="archive-year-post-count text-xs md:text-sm font-bold rounded-small bg-third-background-color py-[2px] px-[10px] border border-border-color">0</span>
      </div>
      <ul class="article-list pl-0 md:pl-8 text-lg leading-[1.5]"></ul>
    </section>
  `;
}

function getArchiveSectionYear(section) {
  return section.dataset.archiveYear || section.querySelector(".archive-year")?.textContent.trim() || "";
}

function ensureArchiveYearSection(container, year) {
  const existing = Array.from(container.querySelectorAll(".archive-item"))
    .find((section) => getArchiveSectionYear(section) === year);
  if (existing) {
    existing.dataset.archiveYear = year;
    return existing;
  }

  const sections = Array.from(container.querySelectorAll(".archive-item"));
  const before = sections.find((section) => Number(getArchiveSectionYear(section)) < Number(year));
  if (before) {
    before.insertAdjacentHTML("beforebegin", buildArchiveYearSection(year));
  } else {
    container.insertAdjacentHTML("beforeend", buildArchiveYearSection(year));
  }
  return Array.from(container.querySelectorAll(".archive-item"))
    .find((section) => getArchiveSectionYear(section) === year);
}

function updateArchiveCounts() {
  const allItems = document.querySelectorAll(".archive-list-container .article-item");
  document.querySelectorAll(".archive-list-container .archive-item").forEach((section) => {
    const count = section.querySelectorAll(".article-list .article-item").length;
    const countNode = section.querySelector(".archive-year-post-count");
    if (countNode) countNode.textContent = String(count);
  });
  document.querySelectorAll('.statistics a[href="/archives"] .number, .statistics a[href="/archives/"] .number').forEach((number) => {
    number.textContent = String(allItems.length);
    number.dataset.homeStatTarget = String(allItems.length);
  });
}

async function loadPublicPostManifest() {
  try {
    const response = await fetch(`/${authorEditorConfig.manifestPath}?v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) return { version: 1, posts: [] };
    const data = await response.json();
    return { version: 1, posts: Array.isArray(data.posts) ? data.posts : [] };
  } catch (error) {
    return { version: 1, posts: [] };
  }
}

async function injectDynamicVisiblePosts() {
  const list = document.querySelector(".home-article-list");
  if (!list || list.dataset.dynamicPostsLoaded === "true") return;
  list.dataset.dynamicPostsLoaded = "true";

  const manifest = await loadPublicPostManifest();
  const visiblePosts = manifest.posts
    .filter((post) => post.visibility === "visible" && post.path && post.title)
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  if (!visiblePosts.length) return;

  const existingLinks = new Set(Array.from(list.querySelectorAll("a[href]")).map((link) => link.getAttribute("href")));
  visiblePosts.reverse().forEach((post) => {
    const href = `/${post.path}`;
    if (existingLinks.has(href)) return;
    list.insertAdjacentHTML("afterbegin", buildHomeArticleCard(post));
    existingLinks.add(href);
  });
  initHomeArticleCardLinks();
  updateHomePostsCount(true);
}

async function injectDynamicArchivePosts() {
  if (!isArchiveIndexPage()) return;
  const container = document.querySelector(".archive-list-container");
  if (!container || container.dataset.dynamicArchiveLoaded === "true") return;
  container.dataset.dynamicArchiveLoaded = "true";

  const manifest = await loadPublicPostManifest();
  const visiblePosts = manifest.posts
    .filter((post) => post.visibility === "visible" && post.path && post.title)
    .sort((a, b) => String(b.createdAt || b.date || "").localeCompare(String(a.createdAt || a.date || "")));
  if (!visiblePosts.length) {
    updateArchiveCounts();
    return;
  }

  const existingLinks = new Set(Array.from(container.querySelectorAll(".article-list a[href]"))
    .map((link) => normalizeArchiveHref(link.getAttribute("href"))));

  visiblePosts.forEach((post) => {
    const href = normalizeArchiveHref(getArchiveHref(post));
    if (existingLinks.has(href)) return;
    const year = getArchiveYear(post);
    if (!year) return;
    const section = ensureArchiveYearSection(container, year);
    const list = section?.querySelector(".article-list");
    if (!list) return;
    list.insertAdjacentHTML("afterbegin", buildArchiveArticleItem(post));
    existingLinks.add(href);
  });

  updateArchiveCounts();
}

function githubHeaders(token) {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

async function githubRequest(path, options = {}) {
  const token = options.token || authorSessionState.token;
  if (!token) throw new Error("GitHub token is missing. Please sign in with GitHub again.");
  const response = await fetch(`https://api.github.com${path}`, {
    ...options,
    headers: {
      ...githubHeaders(token),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.message || `GitHub request failed: ${response.status}`);
  return data;
}

async function loadGithubTextFile(path) {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  try {
    const data = await githubRequest(`/repos/${authorEditorConfig.owner}/${authorEditorConfig.repo}/contents/${encodedPath}?ref=${authorEditorConfig.branch}`);
    if (!data?.content) return "";
    const binary = atob(String(data.content).replace(/\s/g, ""));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch (error) {
    if (/not found/i.test(error.message || "")) return "";
    throw error;
  }
}

async function loadGithubManifest() {
  const text = await loadGithubTextFile(authorEditorConfig.manifestPath);
  if (!text) return { version: 1, posts: [] };
  try {
    const data = JSON.parse(text);
    return { version: 1, posts: Array.isArray(data.posts) ? data.posts : [] };
  } catch (error) {
    return { version: 1, posts: [] };
  }
}

function buildPostHtml(post, articleHtml) {
  const createdText = formatPostDateTime(new Date(post.createdAt));
  const updatedText = formatPostDateTime(new Date(post.updatedAt));
  const url = `https://intmax-jpg.github.io/${post.path}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="author" content="Zixi">
  <meta name="description" content="${escapeHTML(post.excerpt || "Zixi personal blog post.")}">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${escapeHTML(post.title)}">
  <meta property="og:url" content="${escapeHTML(url)}">
  <meta property="og:image" content="https://intmax-jpg.github.io/images/photo.jpg">
  <meta property="article:published_time" content="${escapeHTML(post.createdAt)}">
  <meta property="article:modified_time" content="${escapeHTML(post.updatedAt)}">
  <title>${escapeHTML(post.title)} | Zixi</title>
  <link rel="icon" type="image/png" href="/images/photo.jpg" sizes="192x192">
  <link rel="stylesheet" href="/fonts/Chillax/chillax.css">
  <link rel="stylesheet" href="/css/style.css">
  <link rel="stylesheet" href="/css/build/tailwind.css">
  <link rel="stylesheet" href="/fonts/GeistMono/geist-mono.css">
  <link rel="stylesheet" href="/fonts/Geist/geist.css">
  <link rel="stylesheet" href="/fontawesome/fontawesome.min.css">
  <link rel="stylesheet" href="/fontawesome/brands.min.css">
  <link rel="stylesheet" href="/fontawesome/solid.min.css">
  <link rel="stylesheet" href="/fontawesome/regular.min.css">
</head>
<body>
<main class="page-container" id="swup">
  <div class="main-content-container flex flex-col justify-between min-h-dvh">
    <div class="main-content-header">
      <header class="navbar-container px-6 md:px-12">
        <div class="navbar-content transition-navbar">
          <div class="left"><a class="logo-title" href="/">Zixi</a></div>
          <div class="right"><div class="desktop"><ul class="navbar-list">
            <li class="navbar-item"><a href="/"><i class="fa-regular fa-house fa-fw"></i> HOME</a></li>
            <li class="navbar-item"><a href="/masonry/"><i class="fa-solid fa-image fa-fw"></i> Gallery</a></li>
          </ul></div><div class="mobile"><div class="icon-item navbar-bar"><div class="navbar-bar-middle"></div></div></div></div>
        </div>
        <div class="navbar-drawer h-dvh w-full absolute top-0 left-0 bg-background-color flex flex-col justify-between">
          <ul class="drawer-navbar-list flex flex-col px-4 justify-center items-start">
            <li class="drawer-navbar-item text-base my-1.5 flex flex-col w-full"><a class="py-1.5 px-2 flex flex-row items-center justify-between gap-1 text-2xl font-semibold group border-b border-border-color w-full" href="/"><span>HOME</span><i class="fa-regular fa-house fa-sm fa-fw"></i></a></li>
            <li class="drawer-navbar-item text-base my-1.5 flex flex-col w-full"><a class="py-1.5 px-2 flex flex-row items-center justify-between gap-1 text-2xl font-semibold group border-b border-border-color w-full" href="/masonry/"><span>Gallery</span><i class="fa-solid fa-image fa-sm fa-fw"></i></a></li>
          </ul>
        </div>
        <div class="window-mask"></div>
      </header>
    </div>
    <div class="main-content-body transition-fade-up">
      <div class="main-content">
        <div class="post-page-container flex relative justify-between box-border w-full h-full">
          <div class="article-content-container">
            <div class="article-title relative w-full">
              <div class="w-full flex items-center pt-6 justify-start">
                <h1 class="article-title-regular text-second-text-color tracking-tight text-4xl md:text-6xl font-semibold px-2 sm:px-6 md:px-8 py-3">${escapeHTML(post.title)}</h1>
              </div>
            </div>
            <div class="article-header flex flex-row gap-2 items-center px-2 sm:px-6 md:px-8">
              <div class="avatar w-[46px] h-[46px] flex-shrink-0 rounded-medium border border-border-color p-[1px]"><img src="/images/photo.jpg"></div>
              <div class="info flex flex-col justify-between">
                <div class="author flex items-center"><span class="name text-default-text-color text-lg font-semibold">Zixi</span></div>
                <div class="meta-info"><div class="article-meta-info">
                  <span class="article-date article-meta-item"><i class="fa-regular fa-pen-fancy"></i>&nbsp;<span class="desktop">${createdText}</span><span class="mobile">${createdText}</span><span class="hover-info">Created</span></span>
                  <span class="article-date article-meta-item"><i class="fa-regular fa-wrench"></i>&nbsp;<span class="desktop">${updatedText}</span><span class="mobile">${updatedText}</span><span class="hover-info">Updated</span></span>
                </div></div>
              </div>
            </div>
            <div class="article-content markdown-body px-2 sm:px-6 md:px-8 pb-8">${articleHtml}</div>
            <div class="post-copyright-info w-full my-8 px-2 sm:px-6 md:px-8">
              <div class="article-copyright-info-container"><ul>
                <li><strong>Title:</strong> ${escapeHTML(post.title)}</li>
                <li><strong>Author:</strong> Zixi</li>
                <li><strong>Created at:</strong> ${createdText}</li>
                <li><strong>Updated at:</strong> ${updatedText}</li>
                <li><strong>Link:</strong> ${escapeHTML(url)}</li>
              </ul></div>
            </div>
            <div class="comment-container px-2 sm:px-6 md:px-8 pb-8"><div class="comments-container mt-10 w-full"><div id="comment-anchor" class="w-full h-2.5"></div><div class="comment-area-title w-full my-1.5 md:my-2.5 text-xl md:text-3xl font-bold">Comments</div></div></div>
          </div>
        </div>
      </div>
    </div>
    <div class="main-content-footer"><footer class="footer mt-5 py-5 h-auto text-base text-third-text-color relative border-t-2 border-t-border-color"><div class="info-container py-3 text-center">&copy; 2005 - 2026&nbsp;&nbsp;<a href="/">Zixi</a></div></footer></div>
  </div>
  <div class="right-side-tools-container"><div class="side-tools-container"><ul class="visible-tools-list"><li class="right-bottom-tools tool-scroll-to-top flex justify-center items-center"><i class="arrow-up fas fa-arrow-up"></i><span class="percent"></span></li></ul></div></div>
</main>
<script src="/js/blog-interactions.js" type="module"></script>
</body>
</html>
`;
}

async function createGitBlob(content, encoding = "utf-8") {
  const data = await githubRequest(`/repos/${authorEditorConfig.owner}/${authorEditorConfig.repo}/git/blobs`, {
    method: "POST",
    body: JSON.stringify({ content, encoding }),
  });
  return data.sha;
}

async function commitFilesToGithub(files, message) {
  const ref = await githubRequest(`/repos/${authorEditorConfig.owner}/${authorEditorConfig.repo}/git/ref/heads/${authorEditorConfig.branch}`);
  const baseSha = ref.object?.sha;
  const baseCommit = await githubRequest(`/repos/${authorEditorConfig.owner}/${authorEditorConfig.repo}/git/commits/${baseSha}`);
  const treeEntries = [];

  for (const file of files) {
    if (file.delete) {
      treeEntries.push({ path: file.path, mode: "100644", type: "blob", sha: null });
      continue;
    }
    const sha = await createGitBlob(file.content, file.encoding || "utf-8");
    treeEntries.push({ path: file.path, mode: "100644", type: "blob", sha });
  }

  const tree = await githubRequest(`/repos/${authorEditorConfig.owner}/${authorEditorConfig.repo}/git/trees`, {
    method: "POST",
    body: JSON.stringify({ base_tree: baseCommit.tree.sha, tree: treeEntries }),
  });
  const commit = await githubRequest(`/repos/${authorEditorConfig.owner}/${authorEditorConfig.repo}/git/commits`, {
    method: "POST",
    body: JSON.stringify({ message, tree: tree.sha, parents: [baseSha] }),
  });
  await githubRequest(`/repos/${authorEditorConfig.owner}/${authorEditorConfig.repo}/git/refs/heads/${authorEditorConfig.branch}`, {
    method: "PATCH",
    body: JSON.stringify({ sha: commit.sha }),
  });
  return commit;
}

async function resolvePastedImageSource(source) {
  if (source.kind !== "remote-url") return source;

  let response;
  try {
    response = await fetch(source.url, {
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
    });
  } catch (error) {
    throw new Error("图片来源不允许浏览器下载。请复制图片文件本身或重新截取屏幕后粘贴。");
  }

  if (!response.ok) {
    throw new Error(`图片下载失败（${response.status}）。请复制图片文件本身或重新截取屏幕后粘贴。`);
  }

  const file = await response.blob();
  const type = file.type || source.type || "";
  if (!isImageFile({ name: source.name, type })) {
    throw new Error("剪贴板中的图片链接未返回可上传的图片文件。请复制图片文件本身或重新截取屏幕后粘贴。");
  }

  return {
    ...source,
    kind: "file",
    file,
    type,
    extension: getImageExtensionFromMime(type) || source.extension || getImageExtensionFromUrl(source.url) || "png",
  };
}

async function uploadAuthorMarkdownImages(event, sources) {
  if (!sources.length) return;
  const textarea = getActiveAuthorTextarea(event);
  if (!textarea) return;

  event.preventDefault();
  if (textarea.dataset.authorImageUpload === "true") {
    setAuthorStatus("图片正在上传，请等待当前任务完成。", false, true);
    return;
  }
  if (!authorSessionState.allowed) {
    setAuthorStatus("只有 INTMAX-jpg 可以上传粘贴图片。", true);
    return;
  }
  if (!authorSessionState.token) {
    setAuthorStatus("缺少 GitHub 编辑令牌。请点击“重新连接 GitHub”完成一次授权，无需退出登录。", true);
    return;
  }

  textarea.dataset.authorImageUpload = "true";
  const placeholderId = Date.now().toString(36);
  const placeholders = sources.map((source, index) => `![uploading ${getPastedImageAlt(source, `image-${index + 1}`)}](uploading-github-image-${placeholderId}-${index + 1})`);
  insertTextAtTextareaSelection(textarea, placeholders.join("\n"));
  setAuthorStatus(`已检测到 ${sources.length} 张图片，正在准备上传…`, false, true);

  try {
    const uploads = [];
    for (let index = 0; index < sources.length; index += 1) {
      setAuthorStatus(`正在准备图片 ${index + 1}/${sources.length}…`, false, true);
      const source = await resolvePastedImageSource(sources[index]);
      const path = buildPastedImagePath(source, index);
      const content = source.kind === "data-url" ? source.content : await fileToBase64(source.file);
      uploads.push({
        path,
        content,
        encoding: "base64",
        markdown: `![${getPastedImageAlt(source, `image-${index + 1}`)}](/${path})`,
      });
    }

    setAuthorStatus("正在提交图片到 GitHub…", false, true);
    const commit = await commitFilesToGithub(
      uploads.map(({ path, content, encoding }) => ({ path, content, encoding })),
      `Upload pasted post image${uploads.length > 1 ? "s" : ""}: ${getCurrentAuthorSlug()}`,
    );

    uploads.forEach((upload, index) => {
      replaceTextareaText(textarea, placeholders[index], upload.markdown);
    });
    setAuthorStatus(`图片已上传（${commit.sha.slice(0, 7)}），GitHub Pages 正在更新。`);
  } catch (error) {
    console.warn("Pasted image upload failed", error);
    placeholders.forEach((placeholder) => {
      replaceTextareaText(textarea, placeholder, "");
    });
    setAuthorStatus(`图片上传失败：${error.message || "请稍后重试。"}`, true);
  } finally {
    delete textarea.dataset.authorImageUpload;
  }
}

function installAuthorEditorClipboardHandlers() {
  if (authorEditorClipboardHandlersInstalled) return;
  authorEditorClipboardHandlersInstalled = true;
  document.addEventListener("paste", handleAuthorMarkdownPaste, true);
  document.addEventListener("beforeinput", handleAuthorMarkdownBeforeInput, true);
  document.addEventListener("drop", handleAuthorMarkdownDrop, true);
}

async function handleAuthorMarkdownPaste(event) {
  const textarea = getActiveAuthorTextarea(event);
  if (!textarea) return;

  const dataTransfer = event.clipboardData;
  let sources = collectPastedImageSources(event);
  const imageHint = dataTransferMayContainImages(dataTransfer);
  const plainText = String(dataTransfer?.getData?.("text/plain") || "");
  const shouldTryAsyncClipboard = !sources.length && (imageHint || (dataTransferHasNoTypes(dataTransfer) && !plainText));
  if (shouldTryAsyncClipboard) {
    event.preventDefault();
    setAuthorStatus("检测到图片粘贴，正在读取剪贴板…", false, true);
    try {
      sources = await collectAsyncClipboardImageSources();
    } catch (error) {
      setAuthorStatus(`图片读取失败：${error.message || "请重新复制图片后再试。"}`, true);
      return;
    }
  }
  if (!sources.length) {
    if (imageHint || shouldTryAsyncClipboard) {
      event.preventDefault();
      setAuthorStatus("未读取到可上传的图片。请复制图片文件本身或重新截取屏幕后粘贴。", true);
    }
    return;
  }
  await uploadAuthorMarkdownImages(event, sources);
}

async function handleAuthorMarkdownBeforeInput(event) {
  const textarea = getActiveAuthorTextarea(event);
  if (!textarea) return;
  if (event.inputType !== "insertFromPaste") return;
  const files = collectImageFilesFromDataTransfer(event.dataTransfer);
  if (!files.length) return;
  const sources = files.map((file) => ({ kind: "file", file, name: file.name || "pasted-image", type: file.type || "" }));
  setAuthorStatus(`检测到 ${sources.length} 张图片，准备上传…`, false, true);
  await uploadAuthorMarkdownImages(event, sources);
}

async function handleAuthorMarkdownDrop(event) {
  const textarea = getActiveAuthorTextarea(event);
  if (!textarea) return;
  const files = collectImageFilesFromDataTransfer(event.dataTransfer);
  if (!files.length) return;
  const sources = files.map((file) => ({ kind: "file", file, name: file.name || "dropped-image", type: file.type || "" }));
  setAuthorStatus(`检测到 ${sources.length} 张图片，准备上传…`, false, true);
  await uploadAuthorMarkdownImages(event, sources);
}

async function saveAuthorPost() {
  try {
    if (!authorSessionState.allowed) throw new Error("Only INTMAX-jpg can use this editor.");
    if (!authorSessionState.token) throw new Error("GitHub editing token is missing. Reconnect GitHub from the editor; signing out is not required.");

    const values = getEditorValues();
    setAuthorStatus("Preparing GitHub commit...");
    const now = new Date();
    const createdAt = activeAuthorPost?.createdAt || now.toISOString();
    const createdDate = new Date(createdAt);
    const path = activeAuthorPost?.path || buildPostPath(createdDate, values.slug);
    const sourcePath = activeAuthorPost?.sourcePath || buildSourcePath(createdDate, values.slug);
    const htmlPath = `${path}index.html`;
    const id = activeAuthorPost?.id || `${formatPostDate(createdDate)}-${values.slug}`;
    const post = {
      id,
      title: values.title,
      slug: values.slug,
      visibility: values.visibility,
      createdAt,
      updatedAt: now.toISOString(),
      date: formatPostDate(createdDate),
      path,
      htmlPath: values.visibility === "visible" ? htmlPath : "",
      sourcePath,
      excerpt: createExcerpt(values.markdown),
    };

    const manifest = await loadGithubManifest();
    const nextPosts = manifest.posts.filter((item) => item.id !== id);
    nextPosts.unshift(post);
    const nextManifest = { version: 1, posts: nextPosts };
    const files = [
      { path: sourcePath, content: values.markdown },
      { path: authorEditorConfig.manifestPath, content: `${JSON.stringify(nextManifest, null, 2)}\n` },
    ];

    if (values.visibility === "visible") {
      files.push({ path: htmlPath, content: buildPostHtml(post, markdownToHtml(values.markdown)) });
    } else if (activeAuthorPost?.htmlPath) {
      files.push({ path: activeAuthorPost.htmlPath, delete: true });
    }

    const commit = await commitFilesToGithub(files, `Save post: ${values.title}`);
    setAuthorStatus(`Committed ${commit.sha.slice(0, 7)}. GitHub Pages may need a moment to refresh.`);
    activeAuthorPost = { ...post, markdown: values.markdown };
  } catch (error) {
    console.warn("Author post save failed", error);
    setAuthorStatus(error.message || "Save failed.", true);
  }
}

async function openInvisiblePostDirectory() {
  if (!authorSessionState.allowed) return;
  injectAuthorEditorModal();
  const modal = document.querySelector(".blog-author-modal");
  if (!modal) return;
  modal.hidden = false;
  document.body.classList.add("blog-author-modal-open");
  setAuthorStatus("Loading invisible posts...");

  try {
    const manifest = await loadGithubManifest();
    const invisiblePosts = manifest.posts.filter((post) => post.visibility === "invisible");
    const panel = modal.querySelector(".blog-author-fields");
    const existing = modal.querySelector(".blog-author-directory");
    if (existing) existing.remove();
    const directory = document.createElement("div");
    directory.className = "blog-author-directory";
    directory.innerHTML = invisiblePosts.length
      ? invisiblePosts.map((post) => `
        <button type="button" data-author-post-id="${escapeHTML(post.id)}">
          <strong>${escapeHTML(post.title)}</strong>
          <span>${escapeHTML(post.date || "")}</span>
        </button>
      `).join("")
      : '<div class="blog-author-directory-empty">No invisible posts yet.</div>';
    panel.prepend(directory);
    directory.querySelectorAll("[data-author-post-id]").forEach((button) => {
      button.addEventListener("click", async () => {
        const post = invisiblePosts.find((item) => item.id === button.dataset.authorPostId);
        if (!post) return;
        setAuthorStatus("Loading Markdown...");
        const markdown = await loadGithubTextFile(post.sourcePath);
        directory.remove();
        openAuthorEditor({ ...post, markdown });
      });
    });
    setAuthorStatus("");
  } catch (error) {
    console.warn("Invisible post directory failed", error);
    setAuthorStatus(error.message || "Failed to load invisible posts.", true);
  }
}

async function initAuth() {
  injectAuthControls();
  updateAuthUI(currentSession);

  if (authInitialized) return;
  authInitialized = true;

  try {
    const supabase = await getSupabaseClient();
    if (!authListenerInitialized) {
      authListenerInitialized = true;
      supabase.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT") clearAuthorGithubProviderToken();
        currentSession = session;
        updateAuthUI(session);
        randomizeHomeHeroQuote();
        if (activePostContext) renderCommentArea(activePostContext, true);
        initSiteGuestbook(true);
      });
    }

    const { data } = await supabase.auth.getSession();
    currentSession = data.session;
    updateAuthUI(currentSession);
  } catch (error) {
    console.warn("Supabase Auth 初始化失败", error);
    authInitialized = false;
  }
}

function getPostContext() {
  const article = document.querySelector(".post-page-container .article-content-container");
  const title = document.querySelector(".article-title h1");

  if (!article || !title) return null;

  const path = window.location.pathname.replace(/\/index\.html$/, "/");
  const normalizedPath = path.endsWith("/") ? path : `${path}/`;

  return {
    article,
    title: title.textContent.trim(),
    path: normalizedPath,
    url: `${window.location.origin}${normalizedPath}`,
  };
}

function readLikes() {
  try {
    return JSON.parse(localStorage.getItem(interactionConfig.likeStorageKey)) || {};
  } catch (error) {
    return {};
  }
}

function writeLikes(likes) {
  localStorage.setItem(interactionConfig.likeStorageKey, JSON.stringify(likes));
}

function isPostLiked(postPath) {
  return Boolean(readLikes()[postPath]);
}

function setPostLiked(postPath, liked) {
  const likes = readLikes();
  if (liked) {
    likes[postPath] = {
      likedAt: new Date().toISOString(),
    };
  } else {
    delete likes[postPath];
  }
  writeLikes(likes);
}

function updateLikeState(postPath, liked) {
  const likeButtons = document.querySelectorAll("[data-post-like-button]");
  const likeCounts = document.querySelectorAll("[data-post-like-count]");

  likeButtons.forEach((button) => {
    button.classList.toggle("is-liked", liked);
    button.setAttribute("aria-pressed", liked ? "true" : "false");
    button.title = liked ? "取消喜欢" : "喜欢这篇文章";

    const icon = button.querySelector("i.fa-heart");
    if (icon) {
      icon.classList.toggle("fa-solid", liked);
      icon.classList.toggle("fa-regular", !liked);
    }
  });

  likeCounts.forEach((count) => {
    count.textContent = liked ? "1" : "0";
  });
}

function toggleLike(postPath) {
  const nextLiked = !isPostLiked(postPath);
  setPostLiked(postPath, nextLiked);
  updateLikeState(postPath, nextLiked);
}

function createIssueUrl(context) {
  const title = encodeURIComponent(`Comment: ${context.title}`);
  const body = encodeURIComponent([
    `Page: ${context.url}`,
    "",
    "Write your comment here:",
    "",
  ].join("\n"));

  return `https://github.com/${interactionConfig.repo}/issues/new?title=${title}&body=${body}&labels=comment`;
}

function escapeHTML(value) {
  const element = document.createElement("div");
  element.textContent = value || "";
  return element.innerHTML;
}

function formatCommentTime(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function renderUserAvatar(userName, avatarUrl) {
  if (avatarUrl) {
    return `<span class="supabase-comment-avatar" style="background-image:url('${escapeHTML(avatarUrl)}')"></span>`;
  }

  return `<span class="supabase-comment-avatar">${escapeHTML((userName || "U").slice(0, 1).toUpperCase())}</span>`;
}

function createEngagementPanel(context) {
  if (document.querySelector(".post-engagement-panel")) return;

  const articleContent = context.article.querySelector(".article-content");
  if (!articleContent) return;

  const panel = document.createElement("div");
  panel.className = "post-engagement-panel";
  panel.innerHTML = `
    <button class="post-action-button post-like-button" type="button" data-post-like-button aria-pressed="false">
      <i class="fa-regular fa-heart"></i>
      <span>喜欢</span>
      <span class="post-action-count" data-post-like-count>0</span>
    </button>
    <button class="post-action-button post-comment-jump" type="button">
      <i class="fa-regular fa-comments"></i>
      <span>评论</span>
    </button>
    <a class="post-action-button post-github-comment" href="${createIssueUrl(context)}" target="_blank" rel="noopener">
      ${githubIconMarkup}
      <span>GitHub 留言</span>
    </a>
  `;

  articleContent.insertAdjacentElement("afterend", panel);

  panel.querySelector("[data-post-like-button]").addEventListener("click", () => {
    toggleLike(context.path);
  });

  panel.querySelector(".post-comment-jump").addEventListener("click", () => {
    jumpToComments();
  });
}

function enhancePostTools(context) {
  const toolsList = document.querySelector(".post-tools .article-tools-list");
  const commentTool = document.querySelector(".post-tools .go-comment");

  if (!toolsList || document.querySelector(".post-like-tool")) return;

  const likeTool = document.createElement("li");
  likeTool.className = "post-like-tool";
  likeTool.dataset.postLikeButton = "true";
  likeTool.setAttribute("role", "button");
  likeTool.setAttribute("tabindex", "0");
  likeTool.setAttribute("aria-pressed", "false");
  likeTool.title = "喜欢这篇文章";
  likeTool.innerHTML = '<i class="fa-regular fa-heart"></i>';

  likeTool.addEventListener("click", () => toggleLike(context.path));
  likeTool.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleLike(context.path);
    }
  });

  if (commentTool) {
    toolsList.insertBefore(likeTool, commentTool);
  } else {
    toolsList.appendChild(likeTool);
  }
}

function jumpToComments() {
  const target = document.querySelector("#comment-anchor");
  if (!target) return;

  const top = target.getBoundingClientRect().top + window.scrollY - 20;
  window.scrollTo({
    top,
    behavior: "smooth",
  });
}

function renderCommentArea(context, force = false) {
  const container = document.querySelector(".comments-container");
  if (!container) return;
  if (container.dataset.blogCommentsReady === "true" && !force) return;

  activePostContext = context;
  const user = currentSession?.user || null;
  const displayName = getUserDisplayName(user);
  const avatar = getUserAvatar(user);

  container.dataset.blogCommentsReady = "true";
  container.innerHTML = `
    <div id="comment-anchor" class="w-full h-2.5"></div>
    <div class="comment-area-title w-full my-1.5 md:my-2.5 text-xl md:text-3xl font-bold">
      评论
    </div>
    <div class="blog-comment-card supabase-comment-card">
      <div class="blog-comment-card-header">
        <div>
          <div class="blog-comment-eyebrow">Supabase Auth</div>
          <div class="blog-comment-title">登录后参与讨论</div>
        </div>
        ${user ? `
          <div class="supabase-comment-user">
            ${renderUserAvatar(displayName, avatar)}
            <span>${escapeHTML(displayName)}</span>
          </div>
        ` : `
          <button class="blog-comment-open supabase-comment-login" type="button">
            <i class="fa-regular fa-user"></i>
            <span>登录 / 注册</span>
          </button>
        `}
      </div>
      <p class="blog-comment-note">
        ${user ? "当前评论会使用你的登录昵称。" : "请先登录，再发布评论。"}
      </p>
      <div class="supabase-comment-composer" ${user ? "" : "hidden"}>
        <textarea class="supabase-comment-input" maxlength="1000" rows="4" placeholder="写下你的想法..."></textarea>
        <div class="supabase-comment-actions">
          <span class="supabase-comment-hint">最多 1000 字</span>
          <button class="post-action-button supabase-comment-submit" type="button">
            <i class="fa-regular fa-paper-plane"></i>
            <span>发布评论</span>
          </button>
        </div>
      </div>
      <div class="supabase-comment-status" role="status"></div>
      <div class="supabase-comment-list"></div>
    </div>
  `;

  const loginButton = container.querySelector(".supabase-comment-login");
  if (loginButton) loginButton.addEventListener("click", openAuthModal);

  const submitButton = container.querySelector(".supabase-comment-submit");
  if (submitButton) {
    submitButton.addEventListener("click", () => submitSupabaseComment(context));
  }

  loadSupabaseComments(context);
}

async function loadSupabaseComments(context) {
  const list = document.querySelector(".supabase-comment-list");
  const status = document.querySelector(".supabase-comment-status");
  if (!list || !status) return;

  status.textContent = "正在加载评论...";

  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from(interactionConfig.commentsTable)
      .select("id, body, user_name, user_avatar, created_at")
      .eq("post_path", context.path)
      .order("created_at", { ascending: true });

    if (error) throw error;

    if (!data || data.length === 0) {
      list.innerHTML = `<div class="supabase-comment-empty">还没有评论，欢迎留下第一条。</div>`;
      status.textContent = "";
      return;
    }

    list.innerHTML = data.map((comment) => `
      <article class="supabase-comment-item">
        ${renderUserAvatar(comment.user_name, comment.user_avatar)}
        <div class="supabase-comment-body">
          <div class="supabase-comment-meta">
            <span>${escapeHTML(comment.user_name || "Blog User")}</span>
            <time>${escapeHTML(formatCommentTime(comment.created_at))}</time>
          </div>
          <p>${escapeHTML(comment.body).replace(/\n/g, "<br>")}</p>
        </div>
      </article>
    `).join("");
    status.textContent = "";
  } catch (error) {
    console.warn("加载评论失败", error);
    status.textContent = "评论表还没有配置，或当前 RLS 策略不允许读取。请先在 Supabase 执行仓库里的 supabase/post_comments.sql。";
    list.innerHTML = "";
  }
}

async function submitSupabaseComment(context) {
  const user = currentSession?.user;
  const input = document.querySelector(".supabase-comment-input");
  const status = document.querySelector(".supabase-comment-status");
  const submitButton = document.querySelector(".supabase-comment-submit");

  if (!user) {
    openAuthModal();
    return;
  }

  const body = input?.value.trim() || "";
  if (!body) {
    status.textContent = "请先输入评论内容。";
    return;
  }

  if (body.length > 1000) {
    status.textContent = "评论不能超过 1000 字。";
    return;
  }

  status.textContent = "正在发布...";
  if (submitButton) submitButton.disabled = true;

  try {
    const supabase = await getSupabaseClient();
    const { error } = await supabase.from(interactionConfig.commentsTable).insert({
      post_path: context.path,
      post_title: context.title,
      body,
      user_id: user.id,
      user_name: getUserDisplayName(user),
      user_avatar: getUserAvatar(user),
    });

    if (error) throw error;

    input.value = "";
    status.textContent = "评论已发布。";
    await loadSupabaseComments(context);
  } catch (error) {
    console.warn("发布评论失败", error);
    status.textContent = "发布失败。请确认 Supabase 已创建 post_comments 表并启用正确的 RLS 策略。";
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
}



const homeHeroQuotes = [
  {
    title: "Stay Hungry, Stay Foolish.",
    subtitle: "\u6c42\u77e5\u82e5\u6e34\uff0c\u865a\u5fc3\u82e5\u611a",
    typedSubtitle: "\u6c42\u77e5\u82e5\u6e34^480\uff0c^260\u865a\u5fc3\u82e5\u611a",
  },
  {
    title: "Life happens for you, not to you.",
    subtitle: "\u4e07\u4e8b\u53d1\u751f\u7686\u6709\u5229\u4e8e\u6211",
    typedSubtitle: "\u4e07\u4e8b\u53d1\u751f^420\u7686\u6709\u5229\u4e8e\u6211",
  },
  {
    title: "Ready, fire, aim.",
    subtitle: "\u5148\u5f00\u67aa\uff0c\u518d\u7784\u51c6",
    typedSubtitle: "\u5148\u5f00\u67aa^520\uff0c^300\u518d\u7784\u51c6",
  },
  {
    title: "Don't ask for permission, ask for forgiveness",
    subtitle: "\u884c\u52a8\u679c\u65ad\uff0c\u51fa\u4e8b\u62c5\u8d23",
    typedSubtitle: "\u884c\u52a8\u679c\u65ad^420\uff0c\u51fa\u4e8b\u62c5\u8d23",
  },
];

const homeHeroTyping = {
  typeSpeed: 155,
  backSpeed: 52,
  backDelay: 2300,
  startDelay: 850,
};

function applyHomeHeroQuote(quote) {
  const description = document.querySelector(".home-banner-container .description");
  const subtitle = document.querySelector("#subtitle");
  if (!description || !subtitle) return;

  const titleNode = Array.from(description.childNodes).find((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());

  if (titleNode) {
    titleNode.textContent = `\n            ${quote.title}\n            `;
  } else {
    description.insertBefore(document.createTextNode(`\n            ${quote.title}\n            `), description.firstChild);
  }

  const stableSubtitle = subtitle.cloneNode(false);
  stableSubtitle.id = "subtitle";
  subtitle.replaceWith(stableSubtitle);
  description.querySelectorAll(".typed-cursor").forEach((cursor) => cursor.remove());

  if (window.theme?.home_banner?.subtitle?.text) {
    window.theme.home_banner.title = quote.title;
    window.theme.home_banner.subtitle.text = [quote.subtitle];
  }

  if (window.Typed) {
    new Typed("#subtitle", {
      strings: [quote.typedSubtitle || quote.subtitle],
      typeSpeed: homeHeroTyping.typeSpeed,
      smartBackspace: window.theme?.home_banner?.subtitle?.smart_backspace || false,
      backSpeed: homeHeroTyping.backSpeed,
      backDelay: homeHeroTyping.backDelay,
      loop: window.theme?.home_banner?.subtitle?.loop || false,
      startDelay: homeHeroTyping.startDelay,
    });
  } else {
    stableSubtitle.textContent = quote.subtitle;
  }
}

function randomizeHomeHeroQuote() {
  if (!isHomePage()) return;

  const quote = homeHeroQuotes[Math.floor(Math.random() * homeHeroQuotes.length)];
  applyHomeHeroQuote(quote);
}

const homeHeroStickyState = {
  pinStart: null,
  stickyTop: 88,
  clone: null,
  observer: null,
  observedDescription: null,
};

function stripHomeHeroCloneIds(clone) {
  clone.removeAttribute("id");
  clone.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
}

function updateHomeHeroStickyCloneGeometry(description) {
  const clone = homeHeroStickyState.clone;
  if (!clone || !description) return;

  const rect = description.getBoundingClientRect();
  clone.style.top = `${homeHeroStickyState.stickyTop}px`;
  clone.style.left = `${rect.left}px`;
  clone.style.width = `${rect.width}px`;
}

function syncHomeHeroStickyClone(description) {
  const clone = homeHeroStickyState.clone;
  if (!clone || !description) return;

  clone.className = description.className;
  clone.classList.remove("home-hero-description-stuck-source");
  clone.classList.remove("home-hero-description-stuck");
  clone.classList.add("home-hero-sticky-clone");
  clone.innerHTML = description.innerHTML;
  clone.setAttribute("aria-hidden", "true");
  updateHomeHeroStickyCloneGeometry(description);
  stripHomeHeroCloneIds(clone);
}

function ensureHomeHeroStickyClone(description) {
  if (!homeHeroStickyState.clone) {
    homeHeroStickyState.clone = document.createElement("div");
    document.body.appendChild(homeHeroStickyState.clone);
  }
  syncHomeHeroStickyClone(description);
  return homeHeroStickyState.clone;
}

function removeHomeHeroStickyClone() {
  homeHeroStickyState.clone?.remove();
  homeHeroStickyState.clone = null;
}

function observeHomeHeroStickySource(description) {
  if (!window.MutationObserver || homeHeroStickyState.observedDescription === description) return;
  homeHeroStickyState.observer?.disconnect();
  homeHeroStickyState.observedDescription = description;
  homeHeroStickyState.observer = new MutationObserver(() => syncHomeHeroStickyClone(description));
  homeHeroStickyState.observer.observe(description, {
    childList: true,
    characterData: true,
    subtree: true,
  });
}

function resetHomeHeroSticky() {
  const description = document.querySelector(".home-banner-container .description");
  if (description) {
    description.classList.remove("home-hero-description-stuck-source");
    description.classList.remove("home-hero-description-stuck");
    description.style.removeProperty("--home-hero-sticky-top");
  }
  removeHomeHeroStickyClone();
  homeHeroStickyState.observer?.disconnect();
  homeHeroStickyState.observer = null;
  homeHeroStickyState.observedDescription = null;
  homeHeroStickyState.pinStart = null;
}

function getHomeHeroStickyTop() {
  const header = document.querySelector(".main-content-header");
  const headerHeight = header?.getBoundingClientRect?.().height || 70;
  return Math.round(headerHeight + 18);
}

function updateHomeHeroSticky(forceMeasure = false) {
  if (!isHomePage()) {
    resetHomeHeroSticky();
    return;
  }

  const description = document.querySelector(".home-banner-container .description");
  if (!description) return;

  observeHomeHeroStickySource(description);

  const stickyTop = getHomeHeroStickyTop();

  if (homeHeroStickyState.pinStart === null || forceMeasure) {
    const rect = description.getBoundingClientRect();
    homeHeroStickyState.pinStart = Math.max(0, window.scrollY + rect.top - stickyTop);
  }

  homeHeroStickyState.stickyTop = stickyTop;
  description.style.setProperty("--home-hero-sticky-top", `${stickyTop}px`);

  if (window.scrollY >= homeHeroStickyState.pinStart) {
    description.classList.add("home-hero-description-stuck-source");
    ensureHomeHeroStickyClone(description);
  } else {
    description.classList.remove("home-hero-description-stuck-source");
    removeHomeHeroStickyClone();
  }
}

function initHomeHeroSticky() {
  if (!isHomePage()) {
    resetHomeHeroSticky();
    return;
  }

  updateHomeHeroSticky(true);

  if (document.documentElement.dataset.homeHeroStickyBound !== "true") {
    document.documentElement.dataset.homeHeroStickyBound = "true";
    window.addEventListener("scroll", () => updateHomeHeroSticky(false), { passive: true });
    window.addEventListener("resize", () => updateHomeHeroSticky(true));
  }
}
const guestbookEmojis = ["✨", "👏", "📷", "💡", "🌿", "🔥", "😊", "🚀", "☕", "🎧"];

function isHomePage() {
  return window.location.pathname === "/" || window.location.pathname === "/index.html";
}

const zixiBirthday = {
  year: 2005,
  month: 6,
  day: 29,
};

function isZixiBirthdayToday(date = new Date()) {
  return date.getMonth() + 1 === zixiBirthday.month && date.getDate() === zixiBirthday.day;
}

function showBirthdayCakeIntro() {
  if (!isHomePage() || !isZixiBirthdayToday()) return;
  if (document.body.dataset.zixiBirthdayCakeIntro === "playing") return;

  document.body.dataset.zixiBirthdayCakeIntro = "playing";
  const overlay = document.createElement("div");
  overlay.className = "birthday-cake-intro";
  overlay.setAttribute("aria-hidden", "true");
  overlay.innerHTML = `
    <div class="birthday-cake-intro-glow"></div>
    <div class="birthday-cake-intro-cake">🎂</div>
    <div class="birthday-cake-intro-text">Happy Birthday, Zixi</div>
  `;
  document.body.appendChild(overlay);
  document.body.classList.add("birthday-home-intro-active");

  window.setTimeout(() => overlay.classList.add("is-leaving"), 1850);
  window.setTimeout(() => {
    overlay.remove();
    document.body.classList.remove("birthday-home-intro-active");
    delete document.body.dataset.zixiBirthdayCakeIntro;
  }, 2450);
}

function isCommentsPage() {
  return window.location.pathname.replace(/\/index\.html$/, "/") === "/comments/";
}

function tightenCommentsPageLayout() {
  if (!isCommentsPage() && !document.querySelector("#guestbook-history-root")) return;

  const page = document.querySelector(".page-container");
  const container = document.querySelector(".main-content-container");
  const body = document.querySelector(".main-content-body");
  const historyRoot = document.querySelector("#guestbook-history-root");
  const historyList = document.querySelector(".guestbook-history-list");
  const footerContainer = document.querySelector(".main-content-footer");
  const footer = footerContainer?.querySelector(".footer") || document.querySelector(".footer");

  page?.classList.add("comments-page-container");

  if (container) {
    container.classList.add("comments-content-container");
    container.classList.remove("justify-between", "min-h-dvh");
    container.style.display = "block";
    container.style.minHeight = "auto";
    container.style.height = "auto";
    container.style.justifyContent = "flex-start";
  }

  if (body) {
    body.style.minHeight = "0";
    body.style.height = "auto";
    body.style.alignItems = "flex-start";
    body.style.paddingBottom = "0";
    body.style.marginBottom = "0";
  }

  [historyRoot, historyList].forEach((element) => {
    if (!element) return;
    element.style.minHeight = "0";
    element.style.height = "auto";
    element.style.flex = "0 0 auto";
  });

  if (footerContainer) footerContainer.style.marginTop = "0";
  if (footer) footer.style.marginTop = "0";
}

function isAnalyticsPage() {
  return window.location.pathname.replace(/\/index\.html$/, "/") === "/analytics/";
}

function readSiteLikeCount() {
  const value = Number(localStorage.getItem(interactionConfig.siteLikeStorageKey));
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function writeSiteLikeCount(count) {
  localStorage.setItem(interactionConfig.siteLikeStorageKey, String(Math.max(0, count)));
}

function getSiteLikeClientId() {
  let clientId = localStorage.getItem(interactionConfig.siteLikeClientKey);
  if (!clientId) {
    clientId = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(interactionConfig.siteLikeClientKey, clientId);
  }
  return clientId;
}

async function fetchSiteLikeCount() {
  const supabase = await getSupabaseClient();
  const { count, error } = await supabase
    .from(interactionConfig.siteLikesTable)
    .select("id", { count: "exact", head: true })
    .eq("site_key", "home");

  if (error) throw error;
  return count || 0;
}

async function syncHomeLikeCount() {
  try {
    const count = await fetchSiteLikeCount();
    writeSiteLikeCount(count);
    renderHomeLikeCount(count, true);
  } catch (error) {
    console.warn("Supabase site_likes is not ready; using local like count.", error);
    renderHomeLikeCount(readSiteLikeCount(), true);
  }
}

async function persistHomeLike() {
  const supabase = await getSupabaseClient();
  const { error } = await supabase.from(interactionConfig.siteLikesTable).insert({
    site_key: "home",
    client_id: getSiteLikeClientId(),
  });

  if (error) throw error;
  return fetchSiteLikeCount();
}

function animateHomeStatNumber(node, target, options = {}) {
  if (!node) return;
  const value = Math.max(0, Math.floor(Number(target) || 0));
  const duration = options.duration || Math.min(1800, 1150 + String(value).length * 160);
  const startTime = performance.now();
  const render = (number) => {
    const text = String(number);
    const valueNode = node.querySelector(".home-like-value");
    if (valueNode) {
      valueNode.textContent = text;
    } else {
      node.textContent = text;
    }
    if (node.dataset.homeLikesCount === "true") fitHomeLikeCount(node, number);
  };

  cancelAnimationFrame(Number(node.dataset.homeStatAnimationFrame) || 0);
  node.dataset.homeStatTarget = String(value);
  node.dataset.homeStatCount = "true";

  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || value === 0) {
    render(value);
    return;
  }

  render(0);

  const tick = (now) => {
    const progress = Math.min((now - startTime) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 4);
    render(Math.round(value * eased));

    if (progress < 1) {
      node.dataset.homeStatAnimationFrame = String(requestAnimationFrame(tick));
    } else {
      render(value);
      delete node.dataset.homeStatAnimationFrame;
    }
  };

  node.dataset.homeStatAnimationFrame = String(requestAnimationFrame(tick));
}

function animateHomeStats() {
  if (!isHomePage()) return;
  document.querySelectorAll("[data-home-stat-count]:not([data-home-likes-count])").forEach((node) => {
    animateHomeStatNumber(node, node.dataset.homeStatTarget || node.textContent);
  });
}

function getRenderedHomePostCount() {
  const keys = new Set();
  document.querySelectorAll(".home-article-list .home-article-item").forEach((item, index) => {
    const link = item.querySelector(".home-article-title a[href], .home-article-meta-info-container a[href]");
    const key = link?.getAttribute("href") || item.dataset.authorPostId || `article-${index}`;
    keys.add(key.replace(/\/index\.html$/, "/"));
  });
  return keys.size;
}

function updateHomePostsCount(animate = false) {
  const count = getRenderedHomePostCount();
  document.querySelectorAll('.statistics a[href="/archives"], .statistics a[href="/archives/"]').forEach((item) => {
    const number = item.querySelector(".number");
    if (!number) return;
    number.dataset.homeStatCount = "true";
    number.dataset.homeStatTarget = String(count);
    if (animate) {
      animateHomeStatNumber(number, count);
    } else {
      number.textContent = String(count);
    }
  });
}

function prepareHomePostsCount() {
  document.querySelectorAll('.statistics a[href="/archives"], .statistics a[href="/archives/"]').forEach((item) => {
    const number = item.querySelector(".number");
    const label = item.querySelector(".label");
    if (number) {
      number.dataset.homeStatCount = "true";
      number.dataset.homeStatTarget = String(getRenderedHomePostCount());
    }
    if (label) label.textContent = "帖子";
  });
  updateHomePostsCount(false);
}

function fitHomeLikeCount(node, count) {
  const length = String(count).length;
  const size = Math.max(0.62, Math.min(1.5, 1.48 - Math.max(0, length - 2) * 0.12));
  node.style.fontSize = `${size}rem`;
}

function renderHomeLikeCount(count = readSiteLikeCount(), animate = false) {
  document.querySelectorAll("[data-home-likes-count]").forEach((node) => {
    node.dataset.homeStatTarget = String(count);
    node.dataset.homeStatCount = "true";
    fitHomeLikeCount(node, count);
    if (animate) {
      animateHomeStatNumber(node, count);
    } else {
      const value = node.querySelector(".home-like-value");
      if (value) value.textContent = String(count);
    }
  });
}

function createHomeBirthdayBurst(container) {
  const popper = document.createElement("span");
  popper.className = "home-birthday-popper";
  popper.textContent = "🎉";
  container.appendChild(popper);
  popper.addEventListener("animationend", () => popper.remove(), { once: true });

  for (let index = 0; index < 18; index += 1) {
    const confetti = document.createElement("span");
    confetti.className = "home-birthday-confetti";
    confetti.style.setProperty("--x", `${Math.round((Math.random() - 0.5) * 96)}px`);
    confetti.style.setProperty("--y", `${Math.round(-36 - Math.random() * 78)}px`);
    confetti.style.setProperty("--r", `${Math.round((Math.random() - 0.5) * 360)}deg`);
    confetti.style.setProperty("--h", `${Math.round(Math.random() * 360)}deg`);
    confetti.style.animationDelay = `${index * 18}ms`;
    container.appendChild(confetti);
    confetti.addEventListener("animationend", () => confetti.remove(), { once: true });
  }
}

function createHomeLikeBurst(container) {
  for (let index = 0; index < 9; index += 1) {
    const heart = document.createElement("span");
    heart.className = "home-like-burst-heart";
    heart.textContent = "\u2665";
    heart.style.setProperty("--x", `${Math.round((Math.random() - 0.5) * 58)}px`);
    heart.style.setProperty("--y", `${Math.round(-34 - Math.random() * 48)}px`);
    heart.style.setProperty("--r", `${Math.round((Math.random() - 0.5) * 36)}deg`);
    heart.style.animationDelay = `${index * 34}ms`;
    container.appendChild(heart);
    heart.addEventListener("animationend", () => heart.remove(), { once: true });
  }
}

async function incrementHomeLikes(item) {
  const optimisticCount = readSiteLikeCount() + 1;
  writeSiteLikeCount(optimisticCount);
  renderHomeLikeCount(optimisticCount);

  const number = item.querySelector("[data-home-likes-count]");
  if (number) {
    number.classList.remove("is-popping");
    void number.offsetWidth;
    number.classList.add("is-popping");
    if (isZixiBirthdayToday()) {
      createHomeBirthdayBurst(number);
    } else {
      createHomeLikeBurst(number);
    }
    window.setTimeout(() => number.classList.remove("is-popping"), 1000);
  }

  try {
    const persistedCount = await persistHomeLike();
    writeSiteLikeCount(persistedCount);
    renderHomeLikeCount(persistedCount);
  } catch (error) {
    console.warn("Failed to persist site like; kept local like count.", error);
  }
}

function initHomeLikes() {
  if (!isHomePage()) return;

  document.querySelectorAll('.statistics a[href="/tags"], .statistics .home-likes-stat').forEach((item) => {
    item.classList.add("home-likes-stat");
    item.removeAttribute("href");
    item.setAttribute("role", "button");
    item.setAttribute("tabindex", "0");
    const birthdayMode = isZixiBirthdayToday();
    item.classList.toggle("is-birthday-likes", birthdayMode);
    item.setAttribute("aria-label", birthdayMode ? "祝 Zixi 生日快乐" : "Like this blog");

    const number = item.querySelector(".number");
    const label = item.querySelector(".label");

    if (number && !number.dataset.homeLikesCount) {
      number.dataset.homeLikesCount = "true";
      number.classList.add("home-like-count");
      number.innerHTML = birthdayMode
        ? '<span class="home-like-value">0</span><span class="home-like-party-icon" aria-hidden="true">🎉</span>'
        : '<span class="home-like-value">0</span><i class="fa-solid fa-heart home-like-heart-icon" aria-hidden="true"></i>';
    } else if (number && number.dataset.homeLikeMode !== (birthdayMode ? "birthday" : "like")) {
      const value = number.querySelector(".home-like-value")?.textContent || number.textContent.trim() || "0";
      number.innerHTML = birthdayMode
        ? `<span class="home-like-value">${value}</span><span class="home-like-party-icon" aria-hidden="true">🎉</span>`
        : `<span class="home-like-value">${value}</span><i class="fa-solid fa-heart home-like-heart-icon" aria-hidden="true"></i>`;
    }

    if (number) number.dataset.homeLikeMode = birthdayMode ? "birthday" : "like";

    if (label) label.textContent = birthdayMode ? "生日快乐！" : "点赞";

    if (!item.dataset.homeLikesBound) {
      item.dataset.homeLikesBound = "true";
      item.addEventListener("click", (event) => {
        event.preventDefault();
        if (!event.target.closest("[data-home-likes-count]")) return;
        incrementHomeLikes(item);
      });
      item.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          incrementHomeLikes(item);
        }
      });
    }
  });

  renderHomeLikeCount(readSiteLikeCount(), true);
  syncHomeLikeCount();
}

function getCurrentGuestbookUser() {
  const user = currentSession?.user || null;
  if (!user) return null;

  return {
    id: user.id,
    name: getUserDisplayName(user),
    avatar: getUserAvatar(user),
  };
}

async function fetchSiteCommentCount() {
  try {
    const supabase = await getSupabaseClient();
    const { count, error } = await supabase
      .from(interactionConfig.siteCommentsTable)
      .select("id", { count: "exact", head: true });

    if (error) throw error;
    return count || 0;
  } catch (error) {
    console.warn("留言数量加载失败", error);
    return 0;
  }
}

async function updateSiteCommentCount() {
  const countNodes = document.querySelectorAll("[data-site-comments-count]");
  if (!countNodes.length) return;

  const count = await fetchSiteCommentCount();
  countNodes.forEach((node) => {
    node.dataset.homeStatTarget = String(count);
    animateHomeStatNumber(node, count);
  });
}

function initHomeGuestbook() {
  if (!isHomePage()) return;

  prepareHomePostsCount();
  initHomeLikes();

  document.querySelectorAll('.statistics a[href="/categories"]').forEach((item) => {
    item.setAttribute("href", "/comments/");
    item.classList.add("site-comments-stat");
    const number = item.querySelector(".number");
    const label = item.querySelector(".label");
    if (number) {
      number.setAttribute("data-site-comments-count", "true");
      number.dataset.homeStatCount = "true";
      number.dataset.homeStatTarget = number.dataset.homeStatTarget || number.textContent.trim() || "0";
    }
    if (label) label.textContent = "评论";
  });

  document.querySelectorAll(".home-sidebar-container .sidebar-content").forEach((sidebar) => {
    if (sidebar.querySelector(".home-comment-button")) return;

    const button = document.createElement("button");
    button.className = "home-comment-button";
    button.type = "button";
    button.innerHTML = '<i class="fa-regular fa-message"></i><span>Comment</span>';
    button.addEventListener("click", openGuestbookModal);
    sidebar.appendChild(button);
  });

  ensureGuestbookModal();
  updateSiteCommentCount();
  animateHomeStats();
}

function ensureGuestbookModal() {
  if (document.querySelector(".guestbook-modal")) return;

  const modal = document.createElement("div");
  modal.className = "guestbook-modal";
  modal.hidden = true;
  modal.innerHTML = `
    <div class="guestbook-modal-backdrop" data-guestbook-close></div>
    <section class="guestbook-dialog" role="dialog" aria-modal="true" aria-labelledby="guestbook-title">
      <button class="guestbook-close" type="button" data-guestbook-close aria-label="关闭留言框">
        <i class="fa-regular fa-xmark"></i>
      </button>
      <div class="blog-comment-eyebrow">Guestbook</div>
      <h2 id="guestbook-title">给 Zixi 留言</h2>
      <p class="guestbook-description">留下你对博客、照片或文章的评价。登录后即可发送。</p>
      <div class="guestbook-user-line"></div>
      <textarea class="guestbook-input" maxlength="800" rows="5" placeholder="写点什么..."></textarea>
      <div class="guestbook-emoji-row">
        ${guestbookEmojis.map((emoji) => `<button type="button" data-emoji="${emoji}">${emoji}</button>`).join("")}
      </div>
      <div class="guestbook-actions">
        <span class="guestbook-status" role="status"></span>
        <button class="post-action-button guestbook-submit" type="button">
          <i class="fa-regular fa-paper-plane"></i>
          <span>发送</span>
        </button>
      </div>
    </section>
  `;

  document.body.appendChild(modal);
  modal.querySelectorAll("[data-guestbook-close]").forEach((element) => {
    element.addEventListener("click", closeGuestbookModal);
  });
  modal.querySelectorAll("[data-emoji]").forEach((button) => {
    button.addEventListener("click", () => appendEmojiToGuestbook(button.dataset.emoji));
  });
  modal.querySelector(".guestbook-submit").addEventListener("click", () => submitSiteComment(null));
}

function openGuestbookModal() {
  const modal = document.querySelector(".guestbook-modal");
  if (!modal) return;

  renderGuestbookModalUser();
  modal.hidden = false;
  document.body.classList.add("guestbook-modal-open");
  requestAnimationFrame(() => modal.querySelector(".guestbook-input")?.focus());
}

function closeGuestbookModal() {
  const modal = document.querySelector(".guestbook-modal");
  if (!modal) return;

  modal.hidden = true;
  document.body.classList.remove("guestbook-modal-open");
}

function renderGuestbookModalUser() {
  const line = document.querySelector(".guestbook-user-line");
  if (!line) return;

  const user = getCurrentGuestbookUser();
  if (!user) {
    line.innerHTML = `
      <span>需要先登录才能发送留言。</span>
      <button class="blog-comment-open" type="button">登录 / 注册</button>
    `;
    line.querySelector("button").addEventListener("click", openAuthModal);
    return;
  }

  line.innerHTML = `
    ${renderUserAvatar(user.name, user.avatar)}
    <span>${escapeHTML(user.name)}</span>
  `;
}

function appendEmojiToGuestbook(emoji) {
  const input = document.querySelector(".guestbook-input");
  if (!input) return;

  const start = input.selectionStart || input.value.length;
  const end = input.selectionEnd || input.value.length;
  input.value = `${input.value.slice(0, start)}${emoji}${input.value.slice(end)}`;
  input.focus();
  input.selectionStart = input.selectionEnd = start + emoji.length;
}

async function submitSiteComment(parentId) {
  const user = getCurrentGuestbookUser();
  const input = parentId
    ? document.querySelector(`[data-reply-input="${parentId}"]`)
    : document.querySelector(".guestbook-input");
  const status = parentId
    ? document.querySelector(`[data-reply-status="${parentId}"]`)
    : document.querySelector(".guestbook-status");

  if (!user) {
    if (status) status.textContent = "请先登录。";
    openAuthModal();
    return;
  }

  const body = input?.value.trim() || "";
  if (!body) {
    if (status) status.textContent = "请先输入内容。";
    return;
  }

  if (body.length > 800) {
    if (status) status.textContent = "留言不能超过 800 字。";
    return;
  }

  if (status) status.textContent = "正在发送...";

  try {
    const supabase = await getSupabaseClient();
    const { error } = await supabase.from(interactionConfig.siteCommentsTable).insert({
      parent_id: parentId,
      body,
      user_id: user.id,
      user_name: user.name,
      user_avatar: user.avatar,
    });

    if (error) throw error;

    if (input) input.value = "";
    if (status) status.textContent = parentId ? "回复已发布。" : "留言已发送。";
    await updateSiteCommentCount();
    if (isCommentsPage()) await renderGuestbookHistory();
    if (!parentId) setTimeout(closeGuestbookModal, 450);
  } catch (error) {
    console.warn("留言发送失败", error);
    if (status) status.textContent = "发送失败。请确认已在 Supabase 执行 supabase/site_comments.sql。";
  }
}

async function fetchSiteComments() {
  const supabase = await getSupabaseClient();
  const { data, error } = await supabase
    .from(interactionConfig.siteCommentsTable)
    .select("id, parent_id, body, user_id, user_name, user_avatar, created_at")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data || [];
}

async function fetchSiteCommentLikes() {
  const supabase = await getSupabaseClient();
  const { data, error } = await supabase
    .from(interactionConfig.siteCommentLikesTable)
    .select("comment_id, user_id");

  if (error) throw error;
  return data || [];
}

function groupSiteComments(comments) {
  const roots = [];
  const replies = new Map();

  comments.forEach((comment) => {
    if (comment.parent_id) {
      const list = replies.get(comment.parent_id) || [];
      list.push(comment);
      replies.set(comment.parent_id, list);
    } else {
      roots.push(comment);
    }
  });

  return { roots, replies };
}

function buildLikeSummary(likes) {
  const counts = new Map();
  const likedByMe = new Set();
  const userId = currentSession?.user?.id;

  likes.forEach((like) => {
    counts.set(like.comment_id, (counts.get(like.comment_id) || 0) + 1);
    if (userId && like.user_id === userId) likedByMe.add(like.comment_id);
  });

  return { counts, likedByMe };
}

function renderSiteComment(comment, replies, likeSummary, isReply = false) {
  const count = likeSummary.counts.get(comment.id) || 0;
  const liked = likeSummary.likedByMe.has(comment.id);
  const replyList = replies.get(comment.id) || [];

  return `
    <article class="guestbook-history-item ${isReply ? "is-reply" : ""}">
      ${renderUserAvatar(comment.user_name, comment.user_avatar)}
      <div class="guestbook-history-body">
        <div class="guestbook-history-meta">
          <span>${escapeHTML(comment.user_name || "Blog User")}</span>
          <time>${escapeHTML(formatCommentTime(comment.created_at))}</time>
        </div>
        <p>${escapeHTML(comment.body).replace(/\n/g, "<br>")}</p>
        <div class="guestbook-history-actions">
          <button type="button" data-comment-like="${comment.id}" class="guestbook-like-button ${liked ? "is-liked" : ""}">
            <i class="fa-${liked ? "solid" : "regular"} fa-heart"></i>
            <span>${count}</span>
          </button>
          ${isReply ? "" : `<button type="button" data-reply-toggle="${comment.id}" class="guestbook-reply-toggle">回复</button>`}
        </div>
        ${isReply ? "" : `
          <div class="guestbook-reply-box" data-reply-box="${comment.id}" hidden>
            <textarea data-reply-input="${comment.id}" maxlength="800" rows="3" placeholder="回复 ${escapeHTML(comment.user_name || "TA")}..."></textarea>
            <div class="guestbook-reply-actions">
              <span data-reply-status="${comment.id}"></span>
              <button type="button" class="post-action-button" data-reply-submit="${comment.id}">发送回复</button>
            </div>
          </div>
          <div class="guestbook-replies">
            ${replyList.slice().reverse().map((reply) => renderSiteComment(reply, replies, likeSummary, true)).join("")}
          </div>
        `}
      </div>
    </article>
  `;
}

async function renderGuestbookHistory() {
  const root = document.querySelector("#guestbook-history-root");
  if (!root) return;

  tightenCommentsPageLayout();
  root.innerHTML = '<div class="guestbook-history-status">正在加载留言...</div>';

  try {
    const [comments, likes] = await Promise.all([fetchSiteComments(), fetchSiteCommentLikes()]);
    const { roots, replies } = groupSiteComments(comments);
    const likeSummary = buildLikeSummary(likes);

    root.innerHTML = `
      <div class="guestbook-history-header">
        <div>
          <div class="blog-comment-eyebrow">Comments</div>
          <h2>历史留言</h2>
        </div>
        <button class="post-action-button guestbook-history-new" type="button">
          <i class="fa-regular fa-message"></i>
          <span>写留言</span>
        </button>
      </div>
      <div class="guestbook-history-list">
        ${roots.length ? roots.map((comment) => renderSiteComment(comment, replies, likeSummary)).join("") : '<div class="guestbook-history-empty">还没有留言，欢迎留下第一条。</div>'}
      </div>
    `;

    tightenCommentsPageLayout();
    root.querySelector(".guestbook-history-new")?.addEventListener("click", openGuestbookModal);
    root.querySelectorAll("[data-reply-toggle]").forEach((button) => {
      button.addEventListener("click", () => {
        const box = root.querySelector(`[data-reply-box="${button.dataset.replyToggle}"]`);
        if (box) box.hidden = !box.hidden;
      });
    });
    root.querySelectorAll("[data-reply-submit]").forEach((button) => {
      button.addEventListener("click", () => submitSiteComment(button.dataset.replySubmit));
    });
    root.querySelectorAll("[data-comment-like]").forEach((button) => {
      button.addEventListener("click", () => toggleSiteCommentLike(button.dataset.commentLike));
    });
  } catch (error) {
    console.warn("历史留言加载失败", error);
    root.innerHTML = '<div class="guestbook-history-status">留言表还没有配置，或当前 RLS 策略不允许读取。请先在 Supabase 执行 supabase/site_comments.sql。</div>';
  }
}

async function toggleSiteCommentLike(commentId) {
  const user = getCurrentGuestbookUser();
  if (!user) {
    openAuthModal();
    return;
  }

  try {
    const supabase = await getSupabaseClient();
    const { data, error } = await supabase
      .from(interactionConfig.siteCommentLikesTable)
      .select("id")
      .eq("comment_id", commentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) throw error;

    if (data) {
      const { error: deleteError } = await supabase
        .from(interactionConfig.siteCommentLikesTable)
        .delete()
        .eq("id", data.id);
      if (deleteError) throw deleteError;
    } else {
      const { error: insertError } = await supabase
        .from(interactionConfig.siteCommentLikesTable)
        .insert({ comment_id: commentId, user_id: user.id });
      if (insertError) throw insertError;
    }

    await renderGuestbookHistory();
  } catch (error) {
    console.warn("留言点赞失败", error);
  }
}

function initSiteGuestbook(force = false) {
  initHomeGuestbook();
  ensureGuestbookModal();
  renderGuestbookModalUser();

  if (isCommentsPage()) {
    renderGuestbookHistory();
  }
}

function openVisitorAnalytics(event) {
  event.preventDefault();
  event.stopPropagation?.();
  window.location.href = "/analytics/";
}

const VISITOR_COUNT_HIT_PADDING_X = 12;
const VISITOR_COUNT_HIT_PADDING_Y = 8;
let visitorCountResizeObserver = null;

function getVisitorCountPanel(container) {
  return container?.parentElement || container;
}

function getVisitorCountHitRect(container) {
  const panel = getVisitorCountPanel(container);
  const containerRect = container.getBoundingClientRect();
  const panelRect = panel.getBoundingClientRect();
  const baseRect = panelRect.width > 0 && panelRect.height > 0 ? panelRect : containerRect;
  const topRowHeight = Math.max(containerRect.height, baseRect.height / 2, 28);
  const left = baseRect.left - VISITOR_COUNT_HIT_PADDING_X;
  const top = baseRect.top - VISITOR_COUNT_HIT_PADDING_Y;
  const width = baseRect.width + VISITOR_COUNT_HIT_PADDING_X * 2;
  const height = Math.min(baseRect.height + VISITOR_COUNT_HIT_PADDING_Y * 2, topRowHeight + VISITOR_COUNT_HIT_PADDING_Y * 2);

  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
  };
}

function isInsideVisitorCountHitArea(event, container) {
  if (typeof event.clientX !== "number" || typeof event.clientY !== "number") return false;
  const rect = getVisitorCountHitRect(container);
  return event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
}

function shouldOpenVisitorAnalyticsFromClick(event, container) {
  if (event.target.closest?.(".zixi-onboarding-overlay")) return false;
  const target = event.target.closest?.("#busuanzi_container_site_uv.visitor-count-easter-egg, .visitor-count-easter-overlay");
  if (target) return true;
  return Boolean(event.isTrusted && container && isInsideVisitorCountHitArea(event, container));
}

function positionVisitorCountOverlay(container, overlay) {
  const rect = getVisitorCountHitRect(container);
  overlay.hidden = rect.width <= 0 || rect.height <= 0;
  overlay.style.left = `${rect.left}px`;
  overlay.style.top = `${rect.top}px`;
  overlay.style.width = `${rect.width}px`;
  overlay.style.height = `${rect.height}px`;
}

function observeVisitorCountHitArea(container) {
  const panel = getVisitorCountPanel(container);
  panel?.classList.add("visitor-count-easter-panel");

  if (!window.ResizeObserver) return;
  if (!visitorCountResizeObserver) {
    visitorCountResizeObserver = new ResizeObserver(() => refreshVisitorCountOverlays());
  }
  if (panel && panel.dataset.visitorCountObserved !== "true") {
    panel.dataset.visitorCountObserved = "true";
    visitorCountResizeObserver.observe(panel);
  }
  if (container.dataset.visitorCountObserved !== "true") {
    container.dataset.visitorCountObserved = "true";
    visitorCountResizeObserver.observe(container);
  }
}

function ensureVisitorCountOverlay(container) {
  container.parentElement?.classList.remove("visitor-count-easter-host");
  observeVisitorCountHitArea(container);

  let overlay = document.querySelector(".visitor-count-easter-overlay");
  if (!overlay) {
    overlay = document.createElement("button");
    overlay.type = "button";
    overlay.className = "visitor-count-easter-overlay";
    overlay.setAttribute("aria-label", "Open visitor statistics");
    overlay.addEventListener("click", openVisitorAnalytics);
    document.body.appendChild(overlay);
  }

  const update = () => positionVisitorCountOverlay(container, overlay);
  update();
  requestAnimationFrame(update);
  window.setTimeout(update, 250);
}

function refreshVisitorCountOverlays() {
  const container = document.querySelector("#busuanzi_container_site_uv.visitor-count-easter-egg");
  const overlay = document.querySelector(".visitor-count-easter-overlay");
  if (!container) {
    overlay?.remove();
    return;
  }
  if (overlay) positionVisitorCountOverlay(container, overlay);
}

function initVisitorCountEasterEgg() {
  document.querySelectorAll("#busuanzi_container_site_uv").forEach((container) => {
    if (container.dataset.analyticsLinkBound !== "true") {
      container.dataset.analyticsLinkBound = "true";
      container.addEventListener("click", openVisitorAnalytics);
      container.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        openVisitorAnalytics(event);
      });
    }

    container.classList.add("visitor-count-easter-egg");
    container.setAttribute("role", "link");
    container.setAttribute("tabindex", "0");
    container.setAttribute("aria-label", "Open visitor statistics");
    ensureVisitorCountOverlay(container);
  });

  if (document.documentElement.dataset.visitorAnalyticsDelegated !== "true") {
    document.documentElement.dataset.visitorAnalyticsDelegated = "true";
    document.addEventListener("click", (event) => {
      const container = document.querySelector("#busuanzi_container_site_uv.visitor-count-easter-egg");
      if (!shouldOpenVisitorAnalyticsFromClick(event, container)) return;
      openVisitorAnalytics(event);
    }, true);
  }

  if (document.documentElement.dataset.visitorAnalyticsResizeBound !== "true") {
    document.documentElement.dataset.visitorAnalyticsResizeBound = "true";
    window.addEventListener("resize", refreshVisitorCountOverlays);
    window.addEventListener("scroll", refreshVisitorCountOverlays, { passive: true });
  }
}
function formatAnalyticsLabel(value, fallback = "Unknown") {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return trimmed || fallback;
}

function formatVisitorLocation(location) {
  const city = formatAnalyticsLabel(location?.city, "");
  const region = formatAnalyticsLabel(location?.region, "");
  const country = formatAnalyticsLabel(location?.country, "");
  const parts = [city, region, country].filter(Boolean);
  return parts.length ? parts.join(", ") : "an unknown place";
}

function normalizeAnalyticsList(list) {
  return Array.isArray(list)
    ? list.map((item) => ({
      label: formatAnalyticsLabel(item?.label),
      count: Math.max(0, Number(item?.count) || 0),
    })).filter((item) => item.count > 0)
    : [];
}
function normalizeAnalyticsKey(value) {
  return String(value || "").trim().toLowerCase();
}

function iconSpec(type, value, className = "") {
  return { type, value, className };
}

function getRegionIconSpec(label) {
  const key = normalizeAnalyticsKey(label);
  if (!key || key === "unknown" || key.includes("unknown")) return iconSpec("text", "\u2753", "is-unknown");
  const flags = [
    { match: ["china", "beijing", "xi'an", "shanghai", "shenzhen"], flag: "\u{1F1E8}\u{1F1F3}" },
    { match: ["singapore"], flag: "\u{1F1F8}\u{1F1EC}" },
    { match: ["united states", "usa", "san francisco", "new york"], flag: "\u{1F1FA}\u{1F1F8}" },
    { match: ["hong kong"], flag: "\u{1F1ED}\u{1F1F0}" },
    { match: ["taiwan"], flag: "\u{1F1F9}\u{1F1FC}" },
    { match: ["japan"], flag: "\u{1F1EF}\u{1F1F5}" },
    { match: ["united kingdom", "uk", "england", "london"], flag: "\u{1F1EC}\u{1F1E7}" },
    { match: ["canada"], flag: "\u{1F1E8}\u{1F1E6}" },
    { match: ["australia"], flag: "\u{1F1E6}\u{1F1FA}" },
    { match: ["germany"], flag: "\u{1F1E9}\u{1F1EA}" },
    { match: ["france"], flag: "\u{1F1EB}\u{1F1F7}" },
    { match: ["india"], flag: "\u{1F1EE}\u{1F1F3}" },
  ];
  const found = flags.find((item) => item.match.some((name) => key.includes(name)));
  return found ? iconSpec("text", found.flag) : iconSpec("class", "fa-solid fa-earth-asia");
}

function getBrowserIconSpec(label) {
  const key = normalizeAnalyticsKey(label);
  if (!key || key === "unknown" || key === "not claim") return iconSpec("text", "\u2753", "is-unknown");
  if (key.includes("chrome")) return iconSpec("class", "fa-brands fa-chrome", "is-chrome");
  if (key.includes("edge")) return iconSpec("class", "fa-brands fa-edge", "is-edge");
  if (key.includes("safari")) return iconSpec("class", "fa-brands fa-safari", "is-safari");
  if (key.includes("firefox")) return iconSpec("class", "fa-brands fa-firefox-browser", "is-firefox");
  if (key.includes("opera")) return iconSpec("class", "fa-brands fa-opera", "is-opera");
  if (key.includes("微信") || key.includes("wechat") || key.includes("micromessenger")) return iconSpec("class", "fa-brands fa-weixin", "is-wechat");
  if (key.includes("quark")) return iconSpec("text", "Q", "is-letter is-quark");
  return iconSpec("class", "fa-regular fa-window-maximize");
}

function getSystemIconSpec(label) {
  const key = normalizeAnalyticsKey(label);
  if (!key || key === "unknown" || key === "not claim") return iconSpec("text", "\u2753", "is-unknown");
  if (key.includes("windows")) return iconSpec("class", "fa-brands fa-windows", "is-windows");
  if (key.includes("ios") || key.includes("mac")) return iconSpec("class", "fa-brands fa-apple", "is-apple");
  if (key.includes("android")) return iconSpec("class", "fa-brands fa-android", "is-android");
  if (key.includes("linux")) return iconSpec("class", "fa-brands fa-linux", "is-linux");
  return iconSpec("class", "fa-solid fa-laptop");
}

function getDeviceIconSpec(label) {
  const key = normalizeAnalyticsKey(label);
  if (!key || key === "unknown" || key === "not claim") return iconSpec("text", "\u2753", "is-unknown");
  if (key.includes("mobile")) return iconSpec("class", "fa-solid fa-mobile-screen-button");
  if (key.includes("tablet")) return iconSpec("class", "fa-solid fa-tablet-screen-button");
  if (key.includes("desktop")) return iconSpec("class", "fa-solid fa-desktop");
  return iconSpec("class", "fa-solid fa-display");
}

function getCrawlerIconSpec(label) {
  const key = normalizeAnalyticsKey(label);
  if (!key || key === "unknown" || key === "not claim") return iconSpec("text", "\u2753", "is-unknown");
  if (key.includes("google")) return iconSpec("class", "fa-brands fa-google");
  if (key.includes("bing")) return iconSpec("class", "fa-brands fa-microsoft");
  if (key.includes("facebook")) return iconSpec("class", "fa-brands fa-facebook");
  if (key.includes("twitter")) return iconSpec("class", "fa-brands fa-x-twitter");
  if (key.includes("linkedin")) return iconSpec("class", "fa-brands fa-linkedin");
  if (key.includes("telegram")) return iconSpec("class", "fa-brands fa-telegram");
  if (key.includes("whatsapp")) return iconSpec("class", "fa-brands fa-whatsapp");
  return iconSpec("class", "fa-solid fa-robot");
}

function getAnalyticsItemIconSpec(title, label) {
  switch (normalizeAnalyticsKey(title)) {
    case "regions":
      return getRegionIconSpec(label);
    case "browsers":
      return getBrowserIconSpec(label);
    case "systems":
      return getSystemIconSpec(label);
    case "devices":
      return getDeviceIconSpec(label);
    case "crawlers":
      return getCrawlerIconSpec(label);
    default:
      return iconSpec("class", "fa-regular fa-circle-dot");
  }
}

function renderAnalyticsItemIcon(title, label) {
  const spec = getAnalyticsItemIconSpec(title, label);
  const className = `visitor-analytics-item-icon ${spec.className || ""}`.trim();
  if (spec.type === "class") {
    return `<span class="${className}" aria-hidden="true"><i class="${spec.value}"></i></span>`;
  }
  return `<span class="${className}" aria-hidden="true">${spec.value}</span>`;
}

function formatOrdinalNumber(value) {
  const number = Math.max(0, Math.floor(Number(value) || 0));
  if (!number) return "";
  const mod100 = number % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${number}th`;
  const suffix = number % 10 === 1 ? "st" : number % 10 === 2 ? "nd" : number % 10 === 3 ? "rd" : "th";
  return `${number}${suffix}`;
}

function renderEasterEggDiscoveryBanner(discovery, summary) {
  const rank = Math.max(0, Number(discovery?.discovery_rank) || 0);
  const total = Math.max(0, Number(discovery?.easter_egg_unique_visitors) || Number(summary?.easter_egg_unique_visitors) || 0);
  const rankText = formatOrdinalNumber(rank || total);
  if (!rankText) return "";

  const totalLine = total
    ? `<span class="visitor-analytics-discovery-total">Unique Easter egg discoverers: ${total}</span>`
    : "";

  return `
    <section class="visitor-analytics-discovery" aria-label="Easter egg discovery rank">
      <span class="visitor-analytics-discovery-label">Easter Egg Found</span>
      <strong>You are the ${escapeHTML(rankText)} one to discover this Easter egg!</strong>
      ${totalLine}
    </section>
  `;
}

function renderAnalyticsBarRow(title, item, max, className = "") {
  const width = Math.max(8, Math.round((item.count / max) * 100));
  const rowClass = className ? ` ${className}` : "";
  return `
    <div class="visitor-analytics-bar-row${rowClass}">
      <div class="visitor-analytics-bar-meta">
        <span class="visitor-analytics-item-label">
          ${renderAnalyticsItemIcon(title, item.label)}
          <span>${escapeHTML(item.label)}</span>
        </span>
        <strong>${item.count}</strong>
      </div>
      <div class="visitor-analytics-track" aria-hidden="true">
        <span style="width:${width}%"></span>
      </div>
    </div>
  `;
}

function groupAnalyticsRegions(items) {
  const groups = new Map();

  normalizeAnalyticsList(items).forEach((item) => {
    const parts = item.label.split("/").map((part) => part.trim()).filter(Boolean);
    const country = parts.shift() || "Unknown";
    const location = parts.join(" / ");
    const group = groups.get(country) || { label: country, count: 0, locations: new Map() };
    group.count += item.count;

    if (location) {
      const existing = group.locations.get(location) || 0;
      group.locations.set(location, existing + item.count);
    }
    groups.set(country, group);
  });

  return [...groups.values()]
    .map((group) => ({
      label: group.label,
      count: group.count,
      locations: [...group.locations.entries()]
        .map(([label, count]) => ({ label, count }))
        .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label)),
    }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));
}

function renderRegionAnalyticsBars(items, iconClass) {
  const groups = groupAnalyticsRegions(items);
  const max = groups.reduce((value, item) => Math.max(value, item.count), 0) || 1;
  const rows = groups.length
    ? groups.map((group) => {
      const countryWidth = Math.max(8, Math.round((group.count / max) * 100));
      const locationMax = group.locations.reduce((value, item) => Math.max(value, item.count), 0) || 1;
      const locationRows = group.locations.length
        ? group.locations.map((item) => renderAnalyticsBarRow("Regions", item, locationMax, "is-region-detail")).join("")
        : '<div class="visitor-analytics-region-empty">No more detailed location data.</div>';

      return `
        <details class="visitor-analytics-region-group">
          <summary aria-label="Show locations in ${escapeHTML(group.label)}">
            <span class="visitor-analytics-region-summary-meta">
              <span class="visitor-analytics-item-label">
                ${renderAnalyticsItemIcon("Regions", group.label)}
                <span>${escapeHTML(group.label)}</span>
              </span>
              <span class="visitor-analytics-region-summary-count"><strong>${group.count}</strong><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></span>
            </span>
            <span class="visitor-analytics-track" aria-hidden="true"><span style="width:${countryWidth}%"></span></span>
          </summary>
          <div class="visitor-analytics-region-details">${locationRows}</div>
        </details>
      `;
    }).join("")
    : '<div class="visitor-analytics-empty">No data yet.</div>';

  return `
    <section class="visitor-analytics-panel">
      <div class="visitor-analytics-panel-title">
        <i class="${iconClass}" aria-hidden="true"></i>
        <h2>Regions</h2>
      </div>
      <div class="visitor-analytics-region-groups">${rows}</div>
    </section>
  `;
}

function renderAnalyticsBars(title, items, iconClass) {
  const normalized = normalizeAnalyticsList(items);
  const max = normalized.reduce((value, item) => Math.max(value, item.count), 0) || 1;
  const rows = normalized.length
    ? normalized.map((item) => renderAnalyticsBarRow(title, item, max)).join("")
    : '<div class="visitor-analytics-empty">No data yet.</div>';

  return `
    <section class="visitor-analytics-panel">
      <div class="visitor-analytics-panel-title">
        <i class="${iconClass}" aria-hidden="true"></i>
        <h2>${escapeHTML(title)}</h2>
      </div>
      <div class="visitor-analytics-bars">${rows}</div>
    </section>
  `;
}

function formatDurationMs(value) {
  const ms = Math.max(0, Number(value) || 0);
  if (!ms) return "No data";
  const totalSeconds = Math.max(1, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (!minutes) return `${seconds}s`;
  if (!seconds) return `${minutes}min`;
  return `${minutes}min ${seconds}s`;
}

function renderDwellTimePanel(summary) {
  const items = [
    { label: "Home Stay", value: summary.avg_home_dwell_ms, icon: "fa-solid fa-house" },
    { label: "Post Stay", value: summary.avg_post_dwell_ms, icon: "fa-regular fa-newspaper" },
    { label: "Gallery Stay", value: summary.avg_gallery_dwell_ms, icon: "fa-solid fa-image" },
    { label: "Gallery Load", value: summary.avg_gallery_load_ms, icon: "fa-solid fa-gauge-high" },
  ];

  return `
    <section class="visitor-analytics-panel visitor-analytics-dwell-panel">
      <div class="visitor-analytics-panel-title">
        <i class="fa-regular fa-clock" aria-hidden="true"></i>
        <h2>Average Time</h2>
      </div>
      <div class="visitor-analytics-dwell-grid">
        ${items.map((item) => `
          <div class="visitor-analytics-dwell-item">
            <span><i class="${item.icon}" aria-hidden="true"></i>${escapeHTML(item.label)}</span>
            <strong>${escapeHTML(formatDurationMs(item.value))}</strong>
          </div>
        `).join("")}
      </div>
    </section>
  `;
}

async function fetchVisitorAnalyticsSummary() {
  const supabase = await getSupabaseClient();
  const { data, error } = await supabase.rpc("get_visit_analytics_summary", {
    p_visitor_id: getVisitorId(),
  });
  if (error) throw error;
  return data || {};
}

function renderVisitorAnalyticsSummary(summary, discovery = {}) {
  const root = document.querySelector("#visitor-analytics-root");
  if (!root) return;

  const location = formatVisitorLocation(summary.visitor_location || {});
  const uniqueVisitors = Math.max(0, Number(summary.unique_visitors) || 0);
  const pageViews = Math.max(0, Number(summary.total_page_views) || 0);
  const discoveryBanner = renderEasterEggDiscoveryBanner(discovery, summary);

  root.innerHTML = `
    ${discoveryBanner}
    <section class="visitor-analytics-hero">
      <div class="visitor-analytics-kicker">Visitor Signal</div>
      <h1><span class="visitor-analytics-headline-mark">It appears that you are in</span> ${escapeHTML(location)}</h1>
      <p><span class="visitor-analytics-headline-mark">The statistics for other visitors are as follows:</span></p>
      <div class="visitor-analytics-summary-grid">
        <div class="visitor-analytics-summary-item">
          <span>Unique Visitors</span>
          <strong>${uniqueVisitors}</strong>
        </div>
        <div class="visitor-analytics-summary-item">
          <span>Page Views</span>
          <strong>${pageViews}</strong>
        </div>
      </div>
    </section>
    ${renderDwellTimePanel(summary)}
    <div class="visitor-analytics-grid">
      ${renderRegionAnalyticsBars(summary.regions, "fa-solid fa-location-dot")}
      ${renderAnalyticsBars("Browsers", summary.browsers, "fa-regular fa-window-maximize")}
      ${renderAnalyticsBars("Systems", summary.systems, "fa-solid fa-laptop")}
      ${renderAnalyticsBars("Devices", summary.devices, "fa-solid fa-desktop")}
      ${renderAnalyticsBars("Crawlers", summary.bots, "fa-solid fa-robot")}
    </div>
  `;
}
async function renderVisitorAnalyticsPage() {
  const root = document.querySelector("#visitor-analytics-root");
  if (!root) return;
  root.innerHTML = '<div class="visitor-analytics-status">Loading visitor statistics...</div>';

  try {
    const [summaryResult, discoveryResult] = await Promise.allSettled([
      fetchVisitorAnalyticsSummary(),
      registerEasterEggDiscovery(),
    ]);
    if (summaryResult.status === "rejected") throw summaryResult.reason;
    if (discoveryResult.status === "rejected") {
      console.warn("Easter egg discovery registration failed", discoveryResult.reason);
    }
    renderVisitorAnalyticsSummary(
      summaryResult.value || {},
      discoveryResult.status === "fulfilled" ? discoveryResult.value : {},
    );
  } catch (error) {
    console.warn("Visitor analytics summary failed", error);
    root.innerHTML = `
      <div class="visitor-analytics-status is-error">
        Statistics are not ready yet. Please run <code>supabase/visit_analytics.sql</code> again in Supabase SQL Editor.
      </div>
    `;
  }
}

function initVisitorAnalyticsPage() {
  if (isAnalyticsPage()) renderVisitorAnalyticsPage();
}
function initHomeArticleCardLinks() {
  document.querySelectorAll(".home-article-item").forEach((item) => {
    if (item.dataset.cardLinkBound === "true") return;

    const link = item.querySelector(".home-article-title a[href], .home-article-meta-info-container a[href]");
    if (!link) return;

    item.dataset.cardLinkBound = "true";
    item.setAttribute("role", "link");
    item.setAttribute("tabindex", "0");
    item.setAttribute("aria-label", link.textContent.trim() || "Open article");

    const openArticle = (event) => {
      const interactiveTarget = event.target.closest("a, button, input, textarea, select, summary, [role='button']");
      if (interactiveTarget && interactiveTarget !== item) return;

      if (event.metaKey || event.ctrlKey) {
        window.open(link.href, "_blank", "noopener");
        return;
      }

      link.click();
    };

    item.addEventListener("click", openArticle);
    item.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      openArticle(event);
    });
  });
}

function disableContextMenu() {
  if (document.documentElement.dataset.contextMenuDisabled === "true") return;
  document.documentElement.dataset.contextMenuDisabled = "true";
  document.addEventListener("contextmenu", (event) => {
    event.preventDefault();
  });
}

function initBlogInteractions() {
  syncOnboardingPageState();
  disableContextMenu();
  installAnalyticsListeners();
  installDwellTimeListeners();
  startDwellTimeForCurrentPage();
  trackPageView();
  initVisitorCountEasterEgg();
  tightenCommentsPageLayout();
  scheduleGalleryPreload();
  showGalleryNoteIntro();
  showBirthdayCakeIntro();
  showHomeNoteIntro();
  randomizeHomeHeroQuote();
  initHomeHeroSticky();
  initAuth();
  initSiteGuestbook();
  injectDynamicVisiblePosts();
  injectDynamicArchivePosts();
  initHomeArticleCardLinks();
  initVisitorAnalyticsPage();
  showAnalyticsEasterEggNote();
  const context = getPostContext();
  if (!context) return;

  activePostContext = context;

  createEngagementPanel(context);
  enhancePostTools(context);
  renderCommentArea(context);
  updateLikeState(context.path, isPostLiked(context.path));
}

document.addEventListener("DOMContentLoaded", initBlogInteractions);

try {
  swup.hooks.on("page:view", initBlogInteractions);
} catch (error) {}
