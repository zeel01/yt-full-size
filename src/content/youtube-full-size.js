const WATCH_CLASS_NAME = "ytfs-watch-page";
const READY_CLASS_NAME = "ytfs-ready";
const THEATER_ATTRIBUTE_NAME = "data-ytfs-managed-theater";
const SNAP_TOLERANCE_PX = 4;
const SNAP_COOLDOWN_MS = 360;
const AUTO_SCROLL_REALIGN_MS = 2500;
const AUTO_SCROLL_REALIGN_DISTANCE_PX = 96;
const AUTO_SCROLL_REALIGN_DELAYS_MS = [150, 500, 1000];
const PLAYER_HEIGHT_PROPERTY = "--ytfs-player-height";
const ROUTE_EVENTS = [
  "yt-navigate-start",
  "yt-navigate-finish",
  "yt-page-data-updated",
  "popstate"
];

/**
 * Determines whether a URL represents a standard YouTube watch page.
 *
 * @param {URL} url The URL to evaluate.
 * @returns {boolean} True when the URL is a watch page with a video id.
 */
function isWatchPageUrl(url) {
  return url.pathname === "/watch" && url.searchParams.has("v") && url.searchParams.get("v") !== "";
}

/**
 * Schedules a callback on the next animation frame.
 *
 * @param {Function} callback The callback to run.
 * @returns {number} The animation frame handle.
 */
function nextFrame(callback) {
  return window.requestAnimationFrame(callback);
}

/**
 * Coordinates page-state detection and DOM flags for YouTube watch pages.
 */
class YouTubeFullSizeController {
  /**
   * Creates a controller.
   *
   * @param {Document} documentRef The document to manage.
   * @param {Window} windowRef The window that owns the document.
   */
  constructor(documentRef, windowRef) {
    this.document = documentRef;
    this.window = windowRef;
    this.root = documentRef.documentElement;
    this.updateHandle = 0;
    this.observer = new MutationObserver(() => this.scheduleUpdate());
    this.originalPushState = windowRef.history.pushState;
    this.originalReplaceState = windowRef.history.replaceState;
    this.boundScheduleUpdate = () => this.scheduleUpdate();
    this.boundHandleWheel = (event) => this.handleWheel(event);
    this.boundHandleResize = () => this.updatePlayerHeight();
    this.boundHandleVideoMetadata = () => this.updatePlayerHeight();
    this.activeVideoId = "";
    this.autoScrolledVideoId = "";
    this.autoScrolledAt = 0;
    this.snapCooldownUntil = 0;
    this.videoElement = null;
  }

  /**
   * Starts route observation and applies the initial state.
   *
   * @returns {void}
   */
  start() {
    this.root.classList.add(READY_CLASS_NAME);
    this.patchHistory();
    this.bindRouteEvents();
    this.bindScrollEvents();
    this.bindResizeEvents();
    this.observeDocument();
    this.scheduleUpdate();
  }

  /**
   * Adds listeners for YouTube SPA navigation and browser navigation.
   *
   * @returns {void}
   */
  bindRouteEvents() {
    for (const eventName of ROUTE_EVENTS) {
      this.window.addEventListener(eventName, this.boundScheduleUpdate, true);
    }
  }

  /**
   * Adds scroll input listeners for top-edge player snapping.
   *
   * @returns {void}
   */
  bindScrollEvents() {
    this.window.addEventListener("wheel", this.boundHandleWheel, {
      capture: true,
      passive: false
    });
  }

  /**
   * Adds listeners for viewport changes that affect player aspect fitting.
   *
   * @returns {void}
   */
  bindResizeEvents() {
    this.window.addEventListener("resize", this.boundHandleResize);
  }

  /**
   * Observes document changes so late-arriving player containers receive state.
   *
   * @returns {void}
   */
  observeDocument() {
    this.observer.observe(this.document, {
      childList: true,
      subtree: true
    });
  }

  /**
   * Wraps History API methods because YouTube navigation can avoid popstate.
   *
   * @returns {void}
   */
  patchHistory() {
    this.window.history.pushState = this.createHistoryPatch(this.originalPushState);
    this.window.history.replaceState = this.createHistoryPatch(this.originalReplaceState);
  }

  /**
   * Creates a History API wrapper that schedules a page-state refresh.
   *
   * @param {Function} originalMethod The native history method.
   * @returns {Function} The wrapped method.
   */
  createHistoryPatch(originalMethod) {
    return (...args) => {
      const result = originalMethod.apply(this.window.history, args);
      this.scheduleUpdate();
      return result;
    };
  }

  /**
   * Batches state updates to avoid repeated layout work during navigation.
   *
   * @returns {void}
   */
  scheduleUpdate() {
    if (this.updateHandle !== 0) {
      return;
    }

    this.updateHandle = nextFrame(() => {
      this.updateHandle = 0;
      this.updateState();
    });
  }

  /**
   * Applies or removes the watch-page class and related player hints.
   *
   * @returns {void}
   */
  updateState() {
    const url = new URL(this.window.location.href);
    const active = isWatchPageUrl(url);
    const videoId = active ? url.searchParams.get("v") : "";
    this.root.classList.toggle(WATCH_CLASS_NAME, active);

    if (active) {
      this.syncActiveVideoId(videoId);
      this.applyWatchPageHints();
      this.syncVideoElement();
      this.updatePlayerHeight();
      this.scrollToPlayerOnce(videoId);
      return;
    }

    this.activeVideoId = "";
    this.autoScrolledVideoId = "";
    this.autoScrolledAt = 0;
    this.snapCooldownUntil = 0;
    this.detachVideoElement();
    this.clearPlayerHeight();
    this.removeWatchPageHints();
  }

  /**
   * Resets per-video scroll state when YouTube changes watch routes.
   *
   * @param {string} videoId The current watch page video id.
   * @returns {void}
   */
  syncActiveVideoId(videoId) {
    if (this.activeVideoId === videoId) {
      return;
    }

    this.activeVideoId = videoId;
    this.autoScrolledVideoId = "";
    this.autoScrolledAt = 0;
    this.snapCooldownUntil = 0;
  }

  /**
   * Adds narrow hints that make CSS layout selectors more predictable.
   *
   * @returns {void}
   */
  applyWatchPageHints() {
    const watchFlexy = this.document.querySelector("ytd-watch-flexy");

    if (watchFlexy == null) {
      return;
    }

    if (!watchFlexy.hasAttribute("theater")) {
      watchFlexy.setAttribute(THEATER_ATTRIBUTE_NAME, "true");
      watchFlexy.setAttribute("theater", "");
    }
  }

  /**
   * Removes hints owned by this extension when leaving watch pages.
   *
   * @returns {void}
   */
  removeWatchPageHints() {
    const managedWatchFlexy = this.document.querySelector(`ytd-watch-flexy[${THEATER_ATTRIBUTE_NAME}]`);

    if (managedWatchFlexy == null) {
      return;
    }

    managedWatchFlexy.removeAttribute(THEATER_ATTRIBUTE_NAME);
    managedWatchFlexy.removeAttribute("theater");
  }

  /**
   * Tracks the current media element so metadata changes can resize the player.
   *
   * @returns {void}
   */
  syncVideoElement() {
    const nextVideoElement = this.document.querySelector("video.video-stream.html5-main-video");

    if (nextVideoElement === this.videoElement) {
      return;
    }

    this.detachVideoElement();
    this.videoElement = nextVideoElement;

    if (this.videoElement == null) {
      return;
    }

    this.videoElement.addEventListener("loadedmetadata", this.boundHandleVideoMetadata);
    this.videoElement.addEventListener("resize", this.boundHandleVideoMetadata);
  }

  /**
   * Stops tracking the current media element.
   *
   * @returns {void}
   */
  detachVideoElement() {
    if (this.videoElement == null) {
      return;
    }

    this.videoElement.removeEventListener("loadedmetadata", this.boundHandleVideoMetadata);
    this.videoElement.removeEventListener("resize", this.boundHandleVideoMetadata);
    this.videoElement = null;
  }

  /**
   * Updates the CSS player height from the media aspect ratio and viewport.
   *
   * @returns {void}
   */
  updatePlayerHeight() {
    if (!this.root.classList.contains(WATCH_CLASS_NAME)) {
      return;
    }

    this.syncVideoElement();

    const aspectRatio = this.getVideoAspectRatio();

    if (aspectRatio == null) {
      this.clearPlayerHeight();
      return;
    }

    const playerContainer = this.getPlayerSnapTarget();
    const playerWidth = this.getElementWidth(playerContainer) ?? this.window.innerWidth;
    const height = Math.min(this.window.innerHeight, playerWidth / aspectRatio);
    const previousHeight = this.getPlayerHeightProperty();
    this.root.style.setProperty(PLAYER_HEIGHT_PROPERTY, `${height}px`);

    if (this.shouldRealignAfterHeightChange(previousHeight, height)) {
      this.schedulePlayerRealign(this.activeVideoId);
    }
  }

  /**
   * Removes extension-owned player height state.
   *
   * @returns {void}
   */
  clearPlayerHeight() {
    this.root.style.removeProperty(PLAYER_HEIGHT_PROPERTY);
  }

  /**
   * Gets the rendered media aspect ratio from intrinsic video metadata.
   *
   * @returns {number|null} The media width divided by height, if known.
   */
  getVideoAspectRatio() {
    if (this.videoElement == null || this.videoElement.videoWidth <= 0 || this.videoElement.videoHeight <= 0) {
      return null;
    }

    return this.videoElement.videoWidth / this.videoElement.videoHeight;
  }

  /**
   * Gets a layout width for an element.
   *
   * @param {Element|null} element The element to measure.
   * @returns {number|null} The element width when available.
   */
  getElementWidth(element) {
    if (element == null) {
      return null;
    }

    const width = element.getBoundingClientRect().width;

    if (width <= 0) {
      return null;
    }

    return width;
  }

  /**
   * Gets the current extension-owned player height value.
   *
   * @returns {number|null} The current player height in pixels, if set.
   */
  getPlayerHeightProperty() {
    const value = this.root.style.getPropertyValue(PLAYER_HEIGHT_PROPERTY);
    const height = Number.parseFloat(value);

    if (!Number.isFinite(height)) {
      return null;
    }

    return height;
  }

  /**
   * Determines whether a height update should correct recent auto-scroll alignment.
   *
   * @param {number|null} previousHeight The previous player height in pixels.
   * @param {number} nextHeight The next player height in pixels.
   * @returns {boolean} True when the automatic snap should be refreshed.
   */
  shouldRealignAfterHeightChange(previousHeight, nextHeight) {
    if (this.autoScrolledVideoId !== this.activeVideoId || this.autoScrolledAt === 0) {
      return false;
    }

    if (this.window.performance.now() - this.autoScrolledAt > AUTO_SCROLL_REALIGN_MS) {
      return false;
    }

    if (previousHeight == null) {
      return true;
    }

    return Math.abs(previousHeight - nextHeight) > SNAP_TOLERANCE_PX;
  }

  /**
   * Aligns the current player on the next frame after layout has updated.
   *
   * @param {string} videoId The video id that started automatic scrolling.
   * @returns {void}
   */
  schedulePlayerRealign(videoId) {
    nextFrame(() => {
      this.realignAutoScrolledPlayer(videoId);
    });
  }

  /**
   * Schedules delayed alignment checks for YouTube SPA scroll restoration.
   *
   * @param {string} videoId The video id that started automatic scrolling.
   * @returns {void}
   */
  scheduleAutoScrollRealigns(videoId) {
    for (const delay of AUTO_SCROLL_REALIGN_DELAYS_MS) {
      this.window.setTimeout(() => {
        this.realignAutoScrolledPlayer(videoId);
      }, delay);
    }
  }

  /**
   * Corrects automatic player alignment when the player remains near the target.
   *
   * @param {string} videoId The video id that started automatic scrolling.
   * @returns {void}
   */
  realignAutoScrolledPlayer(videoId) {
    if (!this.shouldAutoScrollRealign(videoId)) {
      return;
    }

    const playerContainer = this.getPlayerSnapTarget();

    if (playerContainer == null || Math.abs(playerContainer.getBoundingClientRect().top) > AUTO_SCROLL_REALIGN_DISTANCE_PX) {
      return;
    }

    this.scrollElementToTop(playerContainer);
  }

  /**
   * Determines whether a delayed automatic alignment may still run.
   *
   * @param {string} videoId The video id that started automatic scrolling.
   * @returns {boolean} True when auto-alignment is still current.
   */
  shouldAutoScrollRealign(videoId) {
    if (videoId === "" || videoId !== this.activeVideoId || this.autoScrolledVideoId !== videoId || this.autoScrolledAt === 0) {
      return false;
    }

    return this.window.performance.now() - this.autoScrolledAt <= AUTO_SCROLL_REALIGN_MS;
  }

  /**
   * Handles wheel steps that should catch at the player snap point.
   *
   * @param {WheelEvent} event The wheel event.
   * @returns {void}
   */
  handleWheel(event) {
    if (!this.root.classList.contains(WATCH_CLASS_NAME) || event.defaultPrevented || event.deltaY === 0 || event.ctrlKey) {
      return;
    }

    const playerContainer = this.getPlayerSnapTarget();

    if (playerContainer == null) {
      return;
    }

    if (this.isSnapCoolingDown()) {
      event.preventDefault();
      return;
    }

    if (!this.shouldCatchWheel(event, playerContainer)) {
      return;
    }

    event.preventDefault();
    this.snapToPlayer(playerContainer);
  }

  /**
   * Determines whether a wheel event should catch at the player snap point.
   *
   * @param {WheelEvent} event The wheel event.
   * @param {Element} playerContainer The player snap target.
   * @returns {boolean} True when the wheel event should snap to the player.
   */
  shouldCatchWheel(event, playerContainer) {
    if (event.deltaY > 0) {
      return this.window.scrollY <= SNAP_TOLERANCE_PX;
    }

    const playerTop = playerContainer.getBoundingClientRect().top;
    const nextPlayerTop = playerTop - event.deltaY;

    return playerTop < -SNAP_TOLERANCE_PX && nextPlayerTop >= -SNAP_TOLERANCE_PX;
  }

  /**
   * Determines whether recent snap handling should temporarily absorb wheel events.
   *
   * @returns {boolean} True when wheel events should be ignored.
   */
  isSnapCoolingDown() {
    return this.window.performance.now() < this.snapCooldownUntil;
  }

  /**
   * Scrolls to the player snap point once for each video page entry.
   *
   * @returns {void}
   */
  scrollToPlayerOnce(videoId = this.activeVideoId) {
    const playerContainer = this.getPlayerSnapTarget();

    if (videoId == null || videoId === "" || playerContainer == null || this.autoScrolledVideoId === videoId) {
      return;
    }

    this.autoScrolledVideoId = videoId;
    this.autoScrolledAt = this.window.performance.now();

    nextFrame(() => {
      this.scrollElementToTop(playerContainer);
    });
    this.scheduleAutoScrollRealigns(videoId);
  }

  /**
   * Finds the current player snap target.
   *
   * @returns {Element|null} The player snap target, if present.
   */
  getPlayerSnapTarget() {
    return this.document.querySelector([
      "ytd-watch-flexy #full-bleed-container",
      "ytd-watch-flexy #player-full-bleed-container",
      "ytd-watch-flexy #player-container"
    ].join(", "));
  }

  /**
   * Scrolls an element to the viewport top.
   *
   * @param {Element} element The element to align to the viewport top.
   * @param {ScrollBehavior} behavior The browser scroll behavior to use.
   * @returns {void}
   */
  scrollElementToTop(element, behavior = "instant") {
    element.scrollIntoView({
      block: "start",
      behavior
    });
  }

  /**
   * Scrolls to the player and starts the wheel cooldown.
   *
   * @param {Element} playerContainer The player snap target.
   * @returns {void}
   */
  snapToPlayer(playerContainer) {
    this.scrollElementToTop(playerContainer, "smooth");
    this.snapCooldownUntil = this.window.performance.now() + SNAP_COOLDOWN_MS;
  }
}

new YouTubeFullSizeController(document, window).start();
