(() => {
  const root = document.documentElement;
  const changedText = new Map();
  const injected = new Set();
  const litByUs = new Set();
  let enabled = false;
  let pending = false;
  let observer = null;

  const GUIDE_TEXT = {
    "Home": "What to Watch",
    "Subscriptions": "My Subscriptions",
    "Your channel": "My Channel",
    "Explore": "Best of YouTube"
  };

  const ACTION_TEXT = {
    "Save": "Add to"
  };

  function swapText(scope, map) {
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const key = node.data.trim();
      if (!map[key]) continue;
      if (!changedText.has(node)) changedText.set(node, node.data);
      node.data = node.data.replace(key, map[key]);
    }
  }

  function restoreText() {
    for (const [node, original] of changedText) {
      if (node.isConnected) node.data = original;
    }
    changedText.clear();
  }

  function pruneText() {
    for (const node of changedText.keys()) {
      if (!node.isConnected) changedText.delete(node);
    }
  }

  function make(tag, className, parent, before) {
    const el = document.createElement(tag);
    el.className = className;
    if (before) parent.insertBefore(el, before);
    else parent.appendChild(el);
    injected.add(el);
    return el;
  }

  function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
  }

  function removeInjected() {
    for (const el of injected) el.remove();
    injected.clear();
  }

  function forceLight() {
    document.querySelectorAll("ytd-app, ytd-popup-container").forEach((el) => {
      if (!el.hasAttribute("light")) {
        el.setAttribute("light", "");
        litByUs.add(el);
      }
    });
  }

  function restoreTheme() {
    for (const el of litByUs) el.removeAttribute("light");
    litByUs.clear();
  }

  function masthead() {
    const end = document.querySelector("ytd-masthead #end");
    const buttons = end && end.querySelector("#buttons");
    if (!buttons) return;
    let upload = end.querySelector(":scope > .rw-upload");
    if (!upload) {
      upload = make("a", "rw-upload", end, buttons);
      upload.href = "https://www.youtube.com/upload";
      upload.textContent = "Upload";
    }
  }

  function guide() {
    document
      .querySelectorAll(
        "ytd-guide-entry-renderer .title, ytd-guide-section-renderer #guide-section-title"
      )
      .forEach((el) => swapText(el, GUIDE_TEXT));
  }

  function parseInfo(meta) {
    const tip = meta.querySelector("ytd-watch-info-text tp-yt-paper-tooltip");
    const raw = tip ? tip.textContent.replace(/\s+/g, " ").trim() : "";
    if (!raw) return null;
    const parts = raw.split("•").map((p) => p.trim()).filter(Boolean);
    const views = parts.find((p) => /\d/.test(p) && /view|watching/i.test(p)) || parts[0] || "";
    const date = parts.find((p) => p !== views && /\d{4}|ago|live|premier/i.test(p)) || "";
    let published = "";
    if (date) published = /^(streamed|premiered|published|started|scheduled|uploaded)/i.test(date) ? date : "Published on " + date;
    return { views, published };
  }

  function watchPage() {
    const flexy = document.querySelector("ytd-watch-flexy:not([hidden])");
    if (!flexy) return;
    const meta = flexy.querySelector("ytd-watch-metadata");
    if (!meta) return;

    meta.querySelectorAll("#actions button").forEach((el) => swapText(el, ACTION_TEXT));

    const owner = meta.querySelector("#owner");
    const info = parseInfo(meta);
    if (owner) {
      let views = owner.querySelector(":scope > .rw-views");
      if (!views) {
        views = make("div", "rw-views", owner);
        make("div", "rw-views-count", views);
      }
      setText(views.querySelector(".rw-views-count"), info ? info.views : "");

      const subscribe = owner.querySelector(":scope > #subscribe-button");
      const subSource = owner.querySelector("#owner-sub-count");
      const subText = subSource ? subSource.textContent.replace(/subscribers?/i, "").trim() : "";
      let count = owner.querySelector(":scope > .rw-subcount");
      if (subscribe && !count) count = make("span", "rw-subcount", owner, subscribe.nextSibling);
      if (count) {
        setText(count, subText);
        count.hidden = !subText;
      }
    }

    const description = meta.querySelector("#description-inner");
    if (description) {
      let published = description.querySelector(":scope > .rw-published");
      if (!published) published = make("div", "rw-published", description, description.firstChild);
      setText(published, info ? info.published : "");
    }
  }

  function run() {
    pending = false;
    if (!enabled) return;
    forceLight();
    pruneText();
    masthead();
    guide();
    watchPage();
  }

  function schedule() {
    if (pending || !enabled) return;
    pending = true;
    setTimeout(run, 250);
  }

  function startObserving() {
    if (observer) return;
    observer = new MutationObserver(schedule);
    observer.observe(root, { childList: true, subtree: true });
    document.addEventListener("yt-navigate-finish", schedule);
    document.addEventListener("yt-page-data-updated", schedule);
  }

  function stopObserving() {
    if (observer) observer.disconnect();
    observer = null;
    document.removeEventListener("yt-navigate-finish", schedule);
    document.removeEventListener("yt-page-data-updated", schedule);
  }

  function setEnabled(on) {
    enabled = Boolean(on);
    if (enabled) {
      root.setAttribute("data-rewind", "on");
      startObserving();
      schedule();
    } else {
      root.removeAttribute("data-rewind");
      stopObserving();
      restoreText();
      removeInjected();
      restoreTheme();
    }
  }

  chrome.storage.local.get({ enabled: true }, ({ enabled: on }) => setEnabled(on));

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.enabled) setEnabled(changes.enabled.newValue);
  });
})();
