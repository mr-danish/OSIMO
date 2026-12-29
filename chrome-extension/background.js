// Opensky page reader (fix 4). Opensky asks; this answers with the page's
// clickable elements and their places, or clicks one by its ref. It never sends
// what is typed in a field, and never a password box.
const host = "com.opensky.chrome";
let port = null;

// What the popup shows. Kept in session storage, so a sleeping service worker
// doesn't forget it.
function setState(state, detail = "") {
  chrome.storage.session.set({ state, detail, at: Date.now() }).catch(() => {});
}

function connect() {
  if (port) return;
  try {
    port = chrome.runtime.connectNative(host);
  } catch (error) {
    port = null;
    setState("no-host", String(error?.message || error));
    return;
  }
  setState("starting");
  port.onMessage.addListener((message) => {
    if (message?.relay === "connected") return setState("connected");
    if (message?.relay === "waiting") return setState("no-app");
    if (message?.id != null && message.type) return answer(message);
  });
  port.onDisconnect.addListener(() => {
    const why = chrome.runtime.lastError?.message || "";
    port = null;
    // "Specified native messaging host not found" means Opensky isn't
    // installed, or hasn't started once since it was installed.
    setState(/not found/i.test(why) ? "no-host" : "disconnected", why);
  });
}

// A service worker sleeps after a while and its timers stop. An alarm wakes
// it again, so it keeps trying until Opensky is there.
chrome.alarms.create("opensky-reconnect", { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(() => connect());
chrome.runtime.onStartup.addListener(connect);
chrome.runtime.onInstalled.addListener(connect);
chrome.tabs.onActivated.addListener(connect);
chrome.windows.onFocusChanged.addListener(connect);
chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message?.type === "retry") {
    connect();
    reply(true);
  }
});

async function answer(message) {
  const { id, type, ref } = message || {};
  const reply = (body) => port?.postMessage({ id, ...body });
  setState("connected");
  if (type === "ping")
    return reply({
      result: { pong: true, version: chrome.runtime.getManifest().version },
    });
  try {
    const win = await chrome.windows.getLastFocused({ populate: false });
    const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
    if (!tab?.id) return reply({ error: "no-tab" });
    const windowBox = {
      focused: !!win.focused,
      left: win.left,
      top: win.top,
      width: win.width,
      height: win.height,
      state: win.state,
    };
    const func =
      type === "click" ? clickRef : type === "at" ? findRef : readPage;
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func,
      args: type === "read" ? [] : [String(ref || "")],
    });
    reply({ result: { ...result, tab: tab.id, window: windowBox } });
  } catch {
    // The Chrome Web Store, chrome:// pages and some others can't be read.
    reply({ error: "blocked" });
  }
}

// --- These run inside the page. They must not use anything from outside. ---

function readPage() {
  // Where the page sits on the screen, from the last mouse move when there
  // was one, which is exact. Otherwise from the window size, which is close.
  if (!window.__openskyOffset) {
    window.__openskyOffset = null;
    addEventListener(
      "mousemove",
      (e) =>
        (window.__openskyOffset = {
          x: e.screenX - e.clientX,
          y: e.screenY - e.clientY,
        }),
      { passive: true, capture: true },
    );
  }
  const border = Math.max(0, (outerWidth - innerWidth) / 2);
  const origin = window.__openskyOffset || {
    x: screenX + border,
    y: screenY + Math.max(0, outerHeight - innerHeight - border),
  };
  const selector = [
    "a[href]",
    "button",
    "input:not([type=hidden]):not([type=password])",
    "select",
    "textarea",
    "summary",
    "[role=button]",
    "[role=link]",
    "[role=tab]",
    "[role=menuitem]",
    "[role=checkbox]",
    "[role=switch]",
    "[role=radio]",
    "[role=option]",
    "[role=combobox]",
    "[role=textbox]",
    "[contenteditable=true]",
  ].join(",");
  const role = (el) => {
    const r = el.getAttribute("role");
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute("type") || "").toLowerCase();
    if (r === "checkbox" || type === "checkbox") return "checkbox";
    if (r === "switch") return "switch";
    if (r === "radio" || type === "radio") return "radio";
    if (r === "tab") return "tab";
    if (r === "menuitem") return "menuitem";
    if (r === "option") return "listitem";
    if (r === "combobox" || tag === "select") return "combobox";
    if (r === "textbox" || tag === "textarea" || el.isContentEditable)
      return "textbox";
    if (
      tag === "input" &&
      ![
        "button",
        "submit",
        "reset",
        "image",
        "file",
        "color",
        "range",
      ].includes(type)
    )
      return "textbox";
    // Links count as buttons, so Opensky clicks them through the page by ref
    // instead of aiming the mouse.
    return "button";
  };
  const state = (el, kind) => {
    if (kind === "checkbox" || kind === "radio" || kind === "switch") {
      const aria = el.getAttribute("aria-checked");
      if (aria === "true" || aria === "false") return aria === "true";
      return typeof el.checked === "boolean" ? el.checked : undefined;
    }
    if (kind === "tab") {
      const aria = el.getAttribute("aria-selected");
      return aria === "true" ? true : aria === "false" ? false : undefined;
    }
    return undefined;
  };
  const label = (el, kind) => {
    const aria = el.getAttribute("aria-label");
    if (aria) return aria;
    const by = el.getAttribute("aria-labelledby");
    if (by) {
      const text = by
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.innerText || "")
        .join(" ");
      if (text.trim()) return text;
    }
    if (kind === "textbox" || kind === "combobox") {
      // A field's name, never what is in it.
      return (
        el.labels?.[0]?.innerText || el.placeholder || el.title || el.name || ""
      );
    }
    return el.innerText || el.value || el.title || el.getAttribute("alt") || "";
  };
  const elements = [];
  for (const el of document.querySelectorAll(selector)) {
    if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
    const r = el.getBoundingClientRect();
    if (
      r.width < 3 ||
      r.height < 3 ||
      r.bottom <= 0 ||
      r.right <= 0 ||
      r.top >= innerHeight ||
      r.left >= innerWidth
    )
      continue;
    if (
      el.checkVisibility &&
      !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    )
      continue;
    // Only what is really on top at its center, like the Windows hit test.
    const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2));
    const cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const top = document.elementFromPoint(cx, cy);
    if (!top || (top !== el && !el.contains(top) && !top.contains(el)))
      continue;
    const kind = role(el);
    const name = String(label(el, kind))
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 96);
    if (!name) continue;
    if (!el.dataset.openskyRef)
      el.dataset.openskyRef =
        "e" + crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    const left = Math.max(0, r.left),
      topEdge = Math.max(0, r.top);
    elements.push({
      ref: el.dataset.openskyRef,
      role: kind,
      name,
      state: state(el, kind),
      box: [
        left,
        topEdge,
        Math.min(innerWidth, r.right) - left,
        Math.min(innerHeight, r.bottom) - topEdge,
      ],
    });
    if (elements.length >= 150) break;
  }
  return {
    dpr: devicePixelRatio,
    origin,
    exact: !!window.__openskyOffset,
    viewport: [innerWidth, innerHeight],
    focused: document.hasFocus(),
    elements,
  };
}

function findRef(ref) {
  const el = document.querySelector(`[data-opensky-ref="${CSS.escape(ref)}"]`);
  if (!el) return { gone: true };
  const r = el.getBoundingClientRect();
  const border = Math.max(0, (outerWidth - innerWidth) / 2);
  const origin = window.__openskyOffset || {
    x: screenX + border,
    y: screenY + Math.max(0, outerHeight - innerHeight - border),
  };
  return {
    box: [r.left, r.top, r.width, r.height],
    dpr: devicePixelRatio,
    origin,
    focused: document.hasFocus(),
  };
}

function clickRef(ref) {
  const el = document.querySelector(`[data-opensky-ref="${CSS.escape(ref)}"]`);
  if (!el || el.disabled) return { ok: false, reason: "gone" };
  el.focus({ preventScroll: true });
  el.click();
  return { ok: true };
}

connect();
