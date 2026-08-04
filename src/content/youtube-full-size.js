const WATCH_CLASS_NAME = "ytfs-watch-page";
const READY_CLASS_NAME = "ytfs-ready";
const THEATER_ATTRIBUTE_NAME = "data-ytfs-managed-theater";
const SNAP_SPACER_CLASS_NAME = "ytfs-snap-spacer";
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
    const active = isWatchPageUrl(new URL(this.window.location.href));
    this.root.classList.toggle(WATCH_CLASS_NAME, active);

    if (active) {
      this.applyWatchPageHints();
      this.scrollToPlayer();
      return;
    }

    this.removeWatchPageHints();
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

    this.ensureSnapSpacer(watchFlexy);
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
    this.removeSnapSpacer();
  }

  /**
   * Inserts a snap spacer before the watch layout so the masthead can remain visible.
   *
   * @param {Element} watchFlexy The YouTube watch page root element.
   * @returns {void}
   */
  ensureSnapSpacer(watchFlexy) {
    if (this.document.querySelector(`.${SNAP_SPACER_CLASS_NAME}`) != null) {
      return;
    }

    const spacer = this.document.createElement("div");
    spacer.className = SNAP_SPACER_CLASS_NAME;
    watchFlexy.before(spacer);
  }

  /**
   * Removes the snap spacer when leaving watch pages.
   *
   * @returns {void}
   */
  removeSnapSpacer() {
    const spacer = this.document.querySelector(`.${SNAP_SPACER_CLASS_NAME}`);

    if (spacer == null) {
      return;
    }

    spacer.remove();
  }

  /**
   * Scrolls to the player snap point when entering a watch page.
   *
   * @returns {void}
   */
  scrollToPlayer() {
    const watchFlexy = this.document.querySelector("ytd-watch-flexy");

    if (watchFlexy == null) {
      return;
    }

    watchFlexy.scrollIntoView({
      block: "start",
      behavior: "instant"
    });
  }
}

new YouTubeFullSizeController(document, window).start();
