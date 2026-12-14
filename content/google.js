(() => {
  const root = document.documentElement;
  const changedText = new Map();
  const injected = new Set();
  const tagged = new Set();
  let enabled = false;
  let pending = false;
  let observer = null;
  let lastUrl = "";

  const TAB_TEXT = { "All": "Web" };
  const HIDE_HEADINGS = [
    "AI Overview",
    "AI overview",
    "People also ask",
    "Things to know",
    "Short videos",
    "Discussions and forums",
    "What people are saying",
    "Perspectives"
  ];
  const HIDE_LABELS = /^(AI Mode|AI mode|Ask AI)$/;

  function pageType() {
    const path = location.pathname;
    if (path === "/" || path === "/webhp" || path === "/en" || path === "/index.html") return "home";
    if (path === "/search") return "results";
    return "";
  }

  function vertical() {
    const params = new URLSearchParams(location.search);
    const udm = params.get("udm");
    const tbm = params.get("tbm");
    if ((!udm && !tbm) || udm === "14") return "web";
    return "other";
  }

  function tag(el, value) {
    if (!el) return;
    if (el.getAttribute("data-rw") !== value) el.setAttribute("data-rw", value);
    tagged.add(el);
  }

  function untagAll() {
    for (const el of tagged) el.removeAttribute("data-rw");
    tagged.clear();
  }

  function make(tag, className, parent, before) {
    const el = document.createElement(tag);
    el.className = className;
    if (before) parent.insertBefore(el, before);
    else parent.appendChild(el);
    injected.add(el);
    return el;
  }

  function removeInjected() {
    for (const el of injected) el.remove();
    injected.clear();
  }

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

  function searchForm() {
    return document.querySelector('form[action="/search"]') || document.querySelector('form[role="search"]');
  }

  function findLogo(form) {
    const existing = document.querySelector('[data-rw="logo-hidden"]');
    if (existing && existing.isConnected) return existing;
    if (!form) return null;
    const top = form.getBoundingClientRect().top;
    let best = null;
    let bestArea = 0;
    document.querySelectorAll("img, svg, picture, canvas").forEach((el) => {
      if (el.closest("form, header, [role=navigation], [role=dialog]")) return;
      if (el.parentElement && el.parentElement.closest("svg")) return;
      const box = el.getBoundingClientRect();
      if (box.width < 120 || box.height < 40 || box.bottom > top + 4) return;
      const area = box.width * box.height;
      if (area > bestArea) {
        best = el;
        bestArea = area;
      }
    });
    if (best && best.parentElement && best.parentElement.tagName === "PICTURE") best = best.parentElement;
    if (best && best.closest("a") && best.closest("a").querySelectorAll("img, svg").length === 1) best = best.closest("a");
    return best;
  }

  function home() {
    const form = searchForm();
    const logo = findLogo(form);
    if (logo) {
      tag(logo, "logo-hidden");
      const prev = logo.previousElementSibling;
      if (!prev || !prev.classList.contains("rw-g-logo")) {
        const replacement = make("div", "rw-g-logo", logo.parentElement, logo);
        replacement.setAttribute("role", "img");
        replacement.setAttribute("aria-label", "Google");
      }
    }
  }

  function closestBlock(el, rso) {
    let node = el;
    while (node.parentElement) {
      const parent = node.parentElement;
      if (parent.matches("#rso, #center_col, #search, #rcnt, #main, body")) break;
      if (rso && parent.contains(rso)) break;
      node = parent;
    }
    if (rso && node.contains(rso)) return null;
    if (node.matches("#rso, #center_col, #search, #rcnt, #main, body")) return null;
    return node;
  }

  function hideSections() {
    const rso = document.getElementById("rso");
    const center = document.getElementById("center_col") || document.getElementById("rcnt");
    if (!center) return;
    center.querySelectorAll('[role="heading"], h1, h2, h3, h4, span, strong').forEach((el) => {
      if (el.childElementCount > 2) return;
      const text = el.textContent.trim();
      if (!HIDE_HEADINGS.includes(text)) return;
      if (el.closest('a[href]:not([href^="#"])')) return;
      const block = closestBlock(el, rso);
      if (block) tag(block, "hide");
    });
  }

  function hideLabels() {
    document.querySelectorAll('button, a, [role="button"], [role="link"]').forEach((el) => {
      const label = (el.getAttribute("aria-label") || "").trim();
      if (label && HIDE_LABELS.test(label)) {
        tag(el, "hide");
        return;
      }
      const raw = el.textContent;
      if (!raw || raw.indexOf("AI") === -1) return;
      if (HIDE_LABELS.test((el.innerText || "").trim())) tag(el, "hide");
    });
    document.querySelectorAll('a[href*="udm=50"]').forEach((el) => tag(el, "hide"));
  }

  function tabs() {
    const images = [...document.querySelectorAll('a[href*="udm=2"], a[href*="tbm=isch"]')].find(
      (a) => !a.closest("#rso, #rhs, #botstuff, form, header")
    );
    if (!images) return;
    let bar = images.parentElement;
    while (bar && bar !== document.body) {
      const links = bar.querySelectorAll('a[href*="udm="], a[href*="tbm="]');
      if (links.length >= 3) break;
      bar = bar.parentElement;
    }
    if (!bar || bar === document.body) return;
    const nav = bar.closest('[role="navigation"]') || bar;
    tag(nav, "tabs");
    swapText(nav, TAB_TEXT);
    nav.querySelectorAll('[aria-current="page"], [aria-selected="true"], [selected]').forEach((el) => tag(el, "tab-active"));
  }

  function searchButton() {
    const form = document.querySelector("#tsf") || searchForm();
    if (!form) return;
    const box = form.querySelector(".RNNXgb") || form.querySelector("textarea[name=q], input[name=q]")?.parentElement;
    if (!box || !box.parentElement) return;
    if (box.parentElement.querySelector(":scope > .rw-sbtn")) return;
    const button = make("button", "rw-sbtn", box.parentElement, box.nextSibling);
    button.type = "submit";
    button.setAttribute("aria-label", "Search");
    const ns = "http://www.w3.org/2000/svg";
    const icon = document.createElementNS(ns, "svg");
    icon.setAttribute("width", "15");
    icon.setAttribute("height", "15");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("fill", "#fff");
    path.setAttribute(
      "d",
      "M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"
    );
    icon.appendChild(path);
    button.appendChild(icon);
    button.addEventListener("click", (event) => {
      const field = form.querySelector("textarea[name=q], input[name=q]");
      if (!field || !field.value.trim()) return;
      event.preventDefault();
      if (typeof form.requestSubmit === "function") form.requestSubmit();
      else form.submit();
    });
  }

  function results() {
    tabs();
    searchButton();
    if (vertical() === "web") hideSections();
  }

  function applyPage() {
    const type = pageType();
    if (type) root.setAttribute("data-rewind-g", type);
    else root.removeAttribute("data-rewind-g");
    if (type === "results") root.setAttribute("data-rewind-v", vertical());
    else root.removeAttribute("data-rewind-v");
    return type;
  }

  function run() {
    pending = false;
    if (!enabled) return;
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      untagAll();
    }
    const type = applyPage();
    if (!type || !document.body) return;
    hideLabels();
    if (type === "home") home();
    if (type === "results") results();
  }

  function schedule() {
    if (pending || !enabled) return;
    pending = true;
    setTimeout(run, 150);
  }

  function setEnabled(on) {
    enabled = Boolean(on);
    if (enabled) {
      applyPage();
      if (!observer) {
        observer = new MutationObserver(schedule);
        observer.observe(root, { childList: true, subtree: true });
        window.addEventListener("popstate", schedule);
        window.addEventListener("load", schedule);
      }
      schedule();
    } else {
      if (observer) observer.disconnect();
      observer = null;
      window.removeEventListener("popstate", schedule);
      window.removeEventListener("load", schedule);
      root.removeAttribute("data-rewind-g");
      root.removeAttribute("data-rewind-v");
      restoreText();
      removeInjected();
      untagAll();
    }
  }

  chrome.storage.local.get({ enabled: true }, ({ enabled: on }) => setEnabled(on));

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.enabled) setEnabled(changes.enabled.newValue);
  });
})();
