const WATCH_CLASS_NAME = "ytfs-watch-page";
const AUTO_ALIGNING_CLASS_NAME = "ytfs-auto-aligning";
const THEATER_ATTRIBUTE_NAME = "data-ytfs-managed-theater";
const SNAP_TOLERANCE_PX = 4;
const SNAP_COOLDOWN_MS = 360;
const PLAYER_HEIGHT_PROPERTY = "--ytfs-player-height";
const RELEVANT_MUTATION_SELECTOR = [
  "ytd-app",
  "ytd-masthead",
  "ytd-page-manager",
  "ytd-watch-flexy",
  "ytd-player",
  "video.video-stream.html5-main-video",
  "#masthead-container",
  "#full-bleed-container",
  "#player-full-bleed-container",
  "#player-container",
  "#movie_player",
  "#error-screen",
  ".ytp-error",
  "yt-player-error-message-renderer"
].join(", ");
const WATCH_ERROR_SELECTOR = [
  "ytd-watch-flexy #error-screen",
  "ytd-watch-flexy .ytp-error",
  "ytd-watch-flexy yt-player-error-message-renderer"
].join(", ");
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
    this.autoAlignHandle = 0;
    this.postAutoAlignHandle = 0;
    this.postAutoAlignGuardActive = false;
    this.observer = new MutationObserver((mutationRecords) => this.handleDocumentMutation(mutationRecords));
    this.boundHandleRouteEvent = (event) => this.handleRouteEvent(event);
    this.boundHandleWheel = (event) => this.handleWheel(event);
    this.boundHandleScroll = () => this.handleScroll();
    this.boundHandleResize = () => this.updatePlayerHeight();
    this.boundHandleVideoMetadata = () => this.updatePlayerHeight();
    this.activeVideoId = "";
    this.autoScrolledVideoId = "";
    this.autoAligningVideoId = "";
    this.snapCooldownUntil = 0;
    this.videoElement = null;
  }

  /**
   * Starts route observation and applies the initial state.
   *
   * @returns {void}
   */
  start() {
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
      this.window.addEventListener(eventName, this.boundHandleRouteEvent, true);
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
    this.window.addEventListener("scroll", this.boundHandleScroll, {
      capture: true,
      passive: true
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
    this.observer.observe(this.root, {
      attributes: true,
      attributeFilter: ["video-id"],
      childList: true,
      subtree: true
    });
  }

  /**
   * Handles document mutations that may move the player during SPA navigation.
   *
   * @param {MutationRecord[]} mutationRecords The DOM mutation records.
   * @returns {void}
   */
  handleDocumentMutation(mutationRecords) {
    if (!this.hasRelevantMutation(mutationRecords)) {
      return;
    }

    this.scheduleUpdate();
    this.scheduleAutoAlignCheck();
  }

  /**
   * Determines whether mutation records touch YouTube route or player nodes.
   *
   * @param {MutationRecord[]} mutationRecords The DOM mutation records.
   * @returns {boolean} True when the records may affect route or player layout.
   */
  hasRelevantMutation(mutationRecords) {
    return mutationRecords.some((mutationRecord) => {
      if (mutationRecord.type === "attributes") {
        return this.isRelevantMutationNode(mutationRecord.target);
      }

      return [...mutationRecord.addedNodes, ...mutationRecord.removedNodes].some((node) => this.isRelevantMutationNode(node));
    });
  }

  /**
   * Determines whether a mutation node can affect YouTube route or player layout.
   *
   * @param {Node} node The mutation node to inspect.
   * @returns {boolean} True when the node is relevant.
   */
  isRelevantMutationNode(node) {
    if (!(node instanceof Element)) {
      return false;
    }

    return node.matches(RELEVANT_MUTATION_SELECTOR) || node.querySelector(RELEVANT_MUTATION_SELECTOR) != null;
  }

  /**
   * Handles YouTube route lifecycle events.
   *
   * @returns {void}
   */
  handleRouteEvent() {
    this.scheduleUpdate();
    this.scheduleAutoAlignCheck();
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
    this.stopAutoAligning();
    this.stopPostAutoAlignGuard();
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
    this.stopAutoAligning();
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
      return;
    }

    const playerContainer = this.getPlayerSnapTarget();
    const playerWidth = this.getElementWidth(playerContainer) ?? this.window.innerWidth;
    const height = Math.min(this.window.innerHeight, playerWidth / aspectRatio);
    const previousHeight = this.getPlayerHeightProperty();
    this.root.style.setProperty(PLAYER_HEIGHT_PROPERTY, `${height}px`);

    if (this.shouldRealignAfterHeightChange(previousHeight, height)) {
      this.scheduleAutoAlignCheck();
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
    if (!this.isAutoAligning()) {
      return false;
    }

    if (previousHeight == null) {
      return true;
    }

    return Math.abs(previousHeight - nextHeight) > SNAP_TOLERANCE_PX;
  }

  /**
   * Starts temporary layout control while YouTube settles a watch route.
   *
   * @param {string} videoId The video id being aligned.
   * @returns {void}
   */
  startAutoAligning(videoId) {
    this.autoAligningVideoId = videoId;
    this.root.classList.add(AUTO_ALIGNING_CLASS_NAME);
    this.scheduleAutoAlignCheck();
  }

  /**
   * Gets the current watch page video id.
   *
   * @returns {string} The current video id, if present.
   */
  getCurrentVideoId() {
    const url = new URL(this.window.location.href);

    if (!isWatchPageUrl(url)) {
      return "";
    }

    return url.searchParams.get("v") ?? "";
  }

  /**
   * Stops temporary layout control and restores normal masthead flow.
   *
   * @returns {void}
   */
  stopAutoAligning() {
    this.autoAligningVideoId = "";
    this.finishAutoAligningLayout();
  }

  /**
   * Restores normal masthead flow without moving the aligned player.
   *
   * @returns {void}
   */
  finishAutoAligningLayout() {
    if (!this.root.classList.contains(AUTO_ALIGNING_CLASS_NAME)) {
      return;
    }

    const mastheadHeight = this.getMastheadHeight();

    if (mastheadHeight == null) {
      this.root.classList.remove(AUTO_ALIGNING_CLASS_NAME);
      return;
    }

    if (this.window.scrollY < mastheadHeight) {
      this.window.scrollTo({
        top: mastheadHeight,
        behavior: "instant"
      });
    }

    this.root.classList.remove(AUTO_ALIGNING_CLASS_NAME);
    this.startPostAutoAlignGuard();
  }

  /**
   * Starts a one-frame guard for scroll snap after restoring masthead flow.
   *
   * @returns {void}
   */
  startPostAutoAlignGuard() {
    this.postAutoAlignGuardActive = true;
    this.schedulePostAutoAlignCheck();
  }

  /**
   * Stops the post-alignment correction guard.
   *
   * @returns {void}
   */
  stopPostAutoAlignGuard() {
    this.postAutoAlignGuardActive = false;
  }

  /**
   * Schedules a post-alignment correction check.
   *
   * @returns {void}
   */
  schedulePostAutoAlignCheck() {
    if (!this.postAutoAlignGuardActive || this.postAutoAlignHandle !== 0) {
      return;
    }

    this.postAutoAlignHandle = nextFrame(() => {
      this.postAutoAlignHandle = 0;
      this.checkPostAutoAlignment();
    });
  }

  /**
   * Corrects a scroll snap back to the masthead after temporary layout ends.
   *
   * @returns {void}
   */
  checkPostAutoAlignment() {
    if (!this.postAutoAlignGuardActive) {
      return;
    }

    this.postAutoAlignGuardActive = false;

    const playerContainer = this.getPlayerSnapTarget();

    if (playerContainer == null) {
      return;
    }

    const playerTop = playerContainer.getBoundingClientRect().top;
    const mastheadHeight = this.getMastheadHeight();
    const correctionLimit = this.getAutoAlignCorrectionLimit();

    if (this.window.scrollY > SNAP_TOLERANCE_PX && Math.abs(playerTop) <= SNAP_TOLERANCE_PX) {
      return;
    }

    if (mastheadHeight == null || correctionLimit == null || Math.abs(playerTop) > correctionLimit) {
      return;
    }

    this.window.scrollTo({
      top: mastheadHeight,
      behavior: "instant"
    });
  }

  /**
   * Gets the current masthead layout height.
   *
   * @returns {number|null} The masthead height in pixels, if measurable.
   */
  getMastheadHeight() {
    const masthead = this.document.querySelector("ytd-app #masthead-container, ytd-masthead");
    const height = masthead?.getBoundingClientRect().height;

    if (height == null || height <= 0) {
      return null;
    }

    return height;
  }

  /**
   * Gets the maximum distance worth correcting during automatic alignment.
   *
   * @returns {number|null} The measured correction limit in pixels, if available.
   */
  getAutoAlignCorrectionLimit() {
    const mastheadHeight = this.getMastheadHeight();

    if (mastheadHeight == null) {
      return null;
    }

    return mastheadHeight * 2;
  }

  /**
   * Schedules an automatic alignment check after pending layout work.
   *
   * @returns {void}
   */
  scheduleAutoAlignCheck() {
    if (!this.isAutoAligning() || this.autoAlignHandle !== 0) {
      return;
    }

    this.autoAlignHandle = nextFrame(() => {
      this.autoAlignHandle = 0;
      this.checkAutoAlignment();
    });
  }

  /**
   * Corrects player alignment and finishes when the current page is stable.
   *
   * @returns {void}
   */
  checkAutoAlignment() {
    if (!this.isAutoAligning()) {
      return;
    }

    this.realignAutoScrolledPlayer(this.autoAligningVideoId);

    if (this.isAutoAlignReadyToFinish()) {
      this.stopAutoAligning();
      return;
    }

    if (this.shouldFailOpenAutoAlign()) {
      this.stopAutoAligning();
    }
  }

  /**
   * Determines whether YouTube has committed the current watch route.
   *
   * @returns {boolean} True when temporary alignment mode can end.
   */
  isAutoAlignReadyToFinish() {
    const videoId = this.getCurrentVideoId();

    if (videoId === "" || videoId !== this.autoAligningVideoId) {
      return false;
    }

    if (this.getWatchFlexyVideoId() !== videoId) {
      return false;
    }

    return this.isPlayerAligned() && this.getVideoAspectRatio() != null && this.getMastheadHeight() != null;
  }

  /**
   * Determines whether temporary alignment should end without full media readiness.
   *
   * @returns {boolean} True when the watch route committed but no playable media is available.
   */
  shouldFailOpenAutoAlign() {
    const videoId = this.getCurrentVideoId();

    if (videoId === "" || videoId !== this.autoAligningVideoId || this.getMastheadHeight() == null) {
      return false;
    }

    return this.hasWatchErrorState();
  }

  /**
   * Determines whether YouTube is showing a watch-page playback error.
   *
   * @returns {boolean} True when a rendered watch-page error surface is present.
   */
  hasWatchErrorState() {
    return [...this.document.querySelectorAll(WATCH_ERROR_SELECTOR)].some((element) => this.isElementVisible(element));
  }

  /**
   * Determines whether an element is rendered in the current layout.
   *
   * @param {Element} element The element to inspect.
   * @returns {boolean} True when the element has a visible rendered box.
   */
  isElementVisible(element) {
    const style = this.window.getComputedStyle(element);

    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return false;
    }

    const rect = element.getBoundingClientRect();

    return rect.width > 0 && rect.height > 0;
  }

  /**
   * Corrects automatic player alignment when the player remains near the target.
   *
   * @param {string} videoId The video id that started automatic scrolling.
   * @returns {void}
   */
  realignAutoScrolledPlayer(videoId) {
    if (videoId === "" || videoId !== this.activeVideoId || this.autoScrolledVideoId !== videoId) {
      return;
    }

    const playerContainer = this.getPlayerSnapTarget();

    if (playerContainer == null) {
      return;
    }

    const playerTop = playerContainer.getBoundingClientRect().top;
    const correctionLimit = this.getAutoAlignCorrectionLimit();

    if (Math.abs(playerTop) <= SNAP_TOLERANCE_PX) {
      return;
    }

    if (correctionLimit == null || Math.abs(playerTop) > correctionLimit) {
      return;
    }

    this.scrollElementToTop(playerContainer, "instant", "direct");
  }

  /**
   * Determines whether automatic alignment is active for the current route.
   *
   * @returns {boolean} True when automatic alignment is active.
   */
  isAutoAligning() {
    return this.autoAligningVideoId !== "" && this.autoAligningVideoId === this.activeVideoId;
  }

  /**
   * Determines whether the current player is aligned with the viewport top.
   *
   * @returns {boolean} True when the player is aligned.
   */
  isPlayerAligned() {
    const playerContainer = this.getPlayerSnapTarget();

    if (playerContainer == null) {
      return false;
    }

    return Math.abs(playerContainer.getBoundingClientRect().top) <= SNAP_TOLERANCE_PX;
  }

  /**
   * Gets YouTube's committed watch-flexy video id.
   *
   * @returns {string} The watch-flexy video id, if present.
   */
  getWatchFlexyVideoId() {
    return this.document.querySelector("ytd-watch-flexy")?.getAttribute("video-id") ?? "";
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
   * Corrects late scroll restoration during automatic player alignment.
   *
   * @returns {void}
   */
  handleScroll() {
    if (this.postAutoAlignGuardActive) {
      this.schedulePostAutoAlignCheck();
    }

    if (!this.isAutoAligning()) {
      return;
    }

    this.scheduleAutoAlignCheck();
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
    this.startAutoAligning(videoId);

    nextFrame(() => {
      this.scrollElementToTop(playerContainer, "instant", "direct");
      this.scheduleAutoAlignCheck();
    });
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
   * @param {"element"|"direct"} strategy The scrolling strategy to use.
   * @returns {void}
   */
  scrollElementToTop(element, behavior = "instant", strategy = "element") {
    if (strategy === "direct") {
      this.window.scrollTo({
        top: this.window.scrollY + element.getBoundingClientRect().top,
        behavior
      });
      return;
    }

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
