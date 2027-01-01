const { spawn } = require("node:child_process");
const { win32: path } = require("node:path");
const { cleanName, focusData } = require("./map");

const roles = new Set([
  "button",
  "link",
  "tab",
  "checkbox",
  "radio",
  "menuitem",
  "switch",
  "listitem",
  // Text boxes and drop-downs come with their names only, never their contents.
  "textbox",
  "combobox",
]);
const token = (value) =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

function item(value) {
  if (!value) return null;
  const { id, name, role, x, y, width, height, state } = value;
  if (
    !token(id) ||
    !roles.has(role) ||
    (state != null && typeof state !== "boolean") ||
    !cleanName(name) ||
    ![x, y, width, height].every(
      (n) => Number.isFinite(n) && Math.abs(n) <= 1_000_000,
    ) ||
    width < 1 ||
    height < 1
  )
    return null;
  return {
    id,
    name,
    role,
    x,
    y,
    width,
    height,
    ...(state != null && { state }),
  };
}

function snapshotData(value, named) {
  if (
    !token(value?.window) ||
    !Array.isArray(value.controls) ||
    value.controls.length > (named ? 512 : 96) ||
    (value.truncated !== undefined && typeof value.truncated !== "boolean")
  )
    return null;
  const controls = value.controls.map(item).filter(Boolean);
  if (new Set(controls.map((c) => c.id)).size !== controls.length) return null;
  const doc = value.document;
  const document =
    doc &&
    [doc.x, doc.y, doc.width, doc.height].every(
      (n) => Number.isFinite(n) && Math.abs(n) <= 1_000_000,
    ) &&
    doc.width > 0 &&
    doc.height > 0
      ? { x: doc.x, y: doc.y, width: doc.width, height: doc.height }
      : null;
  return {
    window: value.window,
    controls,
    ...(value.truncated && { truncated: true }),
    ...(document && { document }),
  };
}

// The same control, allowing a small move or resize. Apps re-lay out all the
// time (a scrollbar appears, a toolbar wraps, Chrome reflows a page by a
// pixel), and an exact box match paused far too often. It still has to be the
// same element (ID), role, name and state, and the point OSIMO aims at, the
// old center, still has to be inside it.
function closeEnough(current, expected, slack = 12) {
  if (!current || !expected) return false;
  for (const key of ["id", "role", "name"])
    if (current[key] !== expected[key]) return false;
  if (current.state !== expected.state) return false;
  const cx = expected.x + expected.width / 2,
    cy = expected.y + expected.height / 2;
  const inside =
    cx >= current.x &&
    cx < current.x + current.width &&
    cy >= current.y &&
    cy < current.y + current.height;
  const moved =
    Math.abs(current.x + current.width / 2 - cx) +
    Math.abs(current.y + current.height / 2 - cy);
  const resized =
    Math.abs(current.width - expected.width) <=
      Math.max(slack, expected.width * 0.25) &&
    Math.abs(current.height - expected.height) <=
      Math.max(slack, expected.height * 0.25);
  return inside && resized && moved <= Math.max(slack, 60);
}
function sameTarget(reply, window, expected) {
  if (
    reply?.window !== window ||
    !Array.isArray(reply.controls) ||
    reply.controls.length !== 1
  )
    return false;
  return closeEnough(item(reply.controls[0]), expected);
}

// It's a small program of its own, because one app that doesn't answer can block
// Windows UI Automation for good. An installed copy has it signed beside the
// archive that this file is in. From source, npm start builds it into vendor.
const helperFile = "opensky-controls.exe";
function helperPath(arch = process.arch, folder = __dirname) {
  const root = path.join(folder, "../..");
  return path.basename(root) === "app.asar"
    ? path.join(root, "../controls", helperFile)
    : path.join(root, "vendor/controls", "win-" + arch, helperFile);
}
function openHelper(start) {
  const { SystemRoot = "C:\\Windows" } = process.env;
  return start(helperPath(), [], {
    shell: false,
    windowsHide: true,
    stdio: ["pipe", "pipe", "ignore"],
    cwd: path.join(SystemRoot, "System32"),
    // It needs nothing else. Keep provider keys and other programs' paths out.
    env: { SystemRoot, WINDIR: SystemRoot },
  });
}

const maxStartupFailures = 3;

function createAdapter(
  start = process.platform === "win32" && spawn,
  { timeout = 1850, reader, names, chrome, startup = { failures: 0 } } = {},
) {
  function run(method, options) {
    const { window, control, signal, check } = options ?? {};
    const reading = method === "snapshot" || method === "fresh-snapshot",
      press = method === "press";
    const failure = reading ? null : false;
    if (!start || signal?.aborted || startup.failures >= maxStartupFailures)
      return Promise.resolve(failure);
    // Fix 1: a plain read goes to the helper that is already running, instead of
    // starting a new program for every look. Only if that one can't answer
    // does it start one as before.
    if (reading && options?.named !== true && !options?.at && reader?.walk) {
      const walking = reader.walk(signal);
      if (walking)
        return walking.then((found) =>
          found || signal?.aborted ? found : run("fresh-snapshot", options),
        );
    }
    const request = { self: process.pid };
    if (reading && options?.named === true) {
      // Keep long local walks off the keyboard helper. A separate display
      // still requires its own point-bound one-shot lookup.
      if (names && !options.at) return names.snapshot(signal);
      request.named = true;
    }
    if (options?.at) {
      const { x, y } = options.at;
      if (
        ![x, y].every(
          (v) => Number.isSafeInteger(v) && Math.abs(v) <= 1_000_000,
        )
      )
        return Promise.resolve(failure);
      request.at = { x, y };
    }
    let expected;
    if (!reading) {
      expected = item(control);
      if (!token(window) || !expected || (press && expected.role !== "button"))
        return Promise.resolve(false);
      request.window = window;
      // Which control it has to be. A text box needs this to be found again.
      request.control = expected.id;
      request.x = Math.floor(expected.x + expected.width / 2);
      request.y = Math.floor(expected.y + expected.height / 2);
      if (!press && !request.at) {
        const probe = reader?.probe(request, signal);
        if (probe)
          return probe.then(
            (reply) =>
              !signal?.aborted && !!sameTarget(reply, window, expected),
          );
      }
      request.press = press;
    }

    return new Promise((resolve) => {
      let child,
        buffer = "",
        checking = false,
        confirmed = false,
        result,
        done = false;
      const finish = (value, failed = false) => {
        if (done) return;
        done = true;
        // The same failure can close both pipes and the process. Count it
        // once. Cancelling a request or reaching its deadline doesn't count.
        if (failed && !ready && !signal?.aborted) startup.failures++;
        clearTimeout(timer);
        clearTimeout(ready);
        signal?.removeEventListener("abort", cancel);
        if (child?.exitCode === null) child.kill();
        resolve(value);
      };
      const cancel = () => finish(failure);
      const broken = () => finish(failure, true);
      // Starting takes a moment, and longer on a slow computer. If it wasn't
      // ready in time, that doesn't mean the control changed, so
      // the caller is told: "late" for a check, "unsent" for a press. That's
      // only said while nothing can have been pressed. Once it's ready, an app
      // that keeps it waiting is a different matter and counts as a no.
      const unknown = reading ? null : press ? "unsent" : "late";
      let ready, stuck;
      const late = (error) => {
        if (error?.code === "EACCES" || error?.code === "EPERM")
          return broken();
        finish(confirmed || checking || stuck ? failure : unknown, !!error);
      };
      const deadline = performance.now() + timeout;
      const timer = setTimeout(late, timeout);
      try {
        child = openHelper(start);
        signal?.addEventListener("abort", cancel, { once: true });
        child.once("error", late);
        child.stdin.once("error", broken);
        child.stdout.once("error", broken);
        child.once("close", (code) => {
          if (code !== 0 || result === undefined || buffer) return broken();
          finish(signal?.aborted ? failure : result);
        });
        child.stdout.setEncoding("utf8").on("data", async (chunk) => {
          if (done) return;
          buffer += chunk;
          if (
            checking ||
            buffer.length > (request.named ? 512 : 96) * 1024 ||
            result !== undefined
          )
            return cancel();
          if (!ready && /^"ready"\r?\n/.test(buffer)) {
            startup.failures = 0;
            buffer = buffer.replace(/^"ready"\r?\n/, "");
            ready = setTimeout(() => (stuck = true), 600);
          }
          if (!buffer.includes("\n")) return;
          try {
            const reply = JSON.parse(buffer);
            buffer = "";
            if (reading) return (result = snapshotData(reply, request.named));
            if (confirmed) return (result = reply === true);
            if (signal?.aborted || !sameTarget(reply, window, expected))
              return cancel();
            if (!press) return (result = true);
            if (
              reply.pointerOnly !== undefined &&
              typeof reply.pointerOnly !== "boolean"
            )
              return cancel();

            // A user may take over while the helper or a provider starts.
            if (check) {
              checking = true;
              if ((await check()) === false) return cancel();
              checking = false;
            }
            if (done || signal?.aborted) return cancel();
            if (reply.pointerOnly) return finish("pointer");
            // Too little time left to hear how the press went. Nothing was
            // pressed yet, so say that instead.
            if (performance.now() >= deadline - 400) return finish(unknown);
            confirmed = true;
            child.stdin.end("invoke\n");
          } catch {
            cancel();
          }
        });
        const line = JSON.stringify(request) + "\n";
        if (press) child.stdin.write(line);
        else child.stdin.end(line);
      } catch {
        broken();
      }
    });
  }
  // Fix 4: when Chrome is in front and the OSIMO page reader extension is
  // there, the page's own buttons, links and fields come from the page, and
  // its buttons are clicked through the page by ref. Chrome's toolbar and tabs
  // still come from UI Automation. Without the extension nothing changes.
  const pageRefs = new Map();
  let lastPage = null;
  const page = require("../chrome-bridge");
  async function snapshot(options) {
    const plain = run("snapshot", options);
    if (!chrome?.connected || options?.named === true || options?.at)
      return plain;
    const [found, seen] = await Promise.all([plain, chrome.read()]);
    // The window in front must be a browser with a page area, and the page the
    // extension read must fit that area. The extension's own window must be
    // the browser's focused one.
    const fit = found && seen && page.fitsDocument(seen, found.document);
    if (!fit || options?.signal?.aborted || seen.window?.focused === false) {
      lastPage = null;
      return found && { window: found.window, controls: found.controls };
    }
    pageRefs.clear();
    const mapped = { ...seen, ...fit };
    lastPage = { window: found.window, fit };
    const inside = page.viewport(mapped);
    const outside = found.controls.filter((c) => {
      const x = c.x + c.width / 2,
        y = c.y + c.height / 2;
      return !(
        x >= inside.x &&
        y >= inside.y &&
        x < inside.x + inside.width &&
        y < inside.y + inside.height
      );
    });
    const fromPage = page
      .pageControls(mapped, pageRefs)
      .map(item)
      .filter((c) => c && cleanName(c.name))
      .map((c) => ({ ...c, page: true }));
    const controls = [...outside, ...fromPage];
    return { window: found.window, controls };
  }
  const fromPage = (options) =>
    !!chrome?.connected && pageRefs.has(options?.control?.id);
  // The element as it is now, in the same form as the control.
  async function onPage(options) {
    const { window, control, signal } = options ?? {};
    const known = control && pageRefs.get(control.id);
    if (!known || !chrome?.connected) return undefined;
    const expected = item(control);
    if (!token(window) || !expected) return null;
    const [now, focus] = await Promise.all([
      chrome.at(known.ref),
      reader?.focus?.({ signal }),
    ]);
    if (signal?.aborted || !now || now.gone || !Array.isArray(now.box))
      return null;
    // Keys or a click would go to another window now.
    if (focus && focus.window !== window) return null;
    if (lastPage?.window !== window) return null;
    const box = page.toScreen(now.box, lastPage.fit);
    return closeEnough({ ...expected, ...box }, expected) ? known : null;
  }
  return {
    close: () => names?.dispose(),
    snapshot,
    matches(options) {
      if (!fromPage(options)) return run("matches", options);
      return onPage(options).then((known) => !!known);
    },
    press(options) {
      if (!fromPage(options)) return run("press", options);
      return pressOnPage(options);
    },
  };
  // A page button is clicked through the page, after the same last check
  // that a native press gets.
  async function pressOnPage(options) {
    const known = await onPage(options);
    if (!known) return false;
    if (options.check && (await options.check()) === false) return false;
    if (options.signal?.aborted) return false;
    const clicked = await chrome.click(known.ref);
    return clicked?.ok === true;
  }
}

function windowsFocus(value) {
  const focus = focusData(value, token);
  if (!focus?.frame || !value.outer || !value.visible) return focus;
  // Discard only a border Windows can account for on this exact window.
  // Never trim a field, guess an allowance or clip to the chosen display.
  const { frame, field } = focus;
  if (!Object.keys(frame).every((key) => frame[key] === value.outer[key]))
    return focus;
  const visible = focusData(
    { window: focus.window, frame: value.visible },
    token,
  ).frame;
  const inside = (a, b) =>
    a.x >= b.x &&
    a.y >= b.y &&
    a.x + a.width <= b.x + b.width &&
    a.y + a.height <= b.y + b.height;
  if (
    visible &&
    inside(visible, frame) &&
    (!value.field || (field && inside(field, visible)))
  )
    focus.frame = visible;
  return focus;
}

// One helper that stays ready between requests, because starting it takes a
// moment. It only looks when asked, and leaves after a while without work.
function createKeys(
  start = process.platform === "win32" && spawn,
  idle = 600_000,
  startup = { failures: 0 },
) {
  let helper,
    count = 0;
  function close(old = helper) {
    if (!old) return;
    if (helper === old) helper = undefined;
    clearTimeout(old.idle);
    for (const resolve of old.waiting.values()) resolve(null);
    old.waiting.clear();
    if (old.child.exitCode === null) old.child.kill();
  }
  function open() {
    if (helper) return helper;
    const current = (helper = {
      child: openHelper(start),
      waiting: new Map(),
      buffer: "",
    });
    const gone = () => {
      if (helper === current && !current.ready) startup.failures++;
      close(current);
    };
    current.gone = gone;
    const { child } = current;
    child.once("error", gone).once("close", gone);
    child.stdin.once("error", gone);
    child.stdout.once("error", gone);
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      if (helper !== current) return;
      current.buffer += chunk;
      const lines = current.buffer.split("\n");
      current.buffer = lines.pop();
      const limit = current.named ? 512 * 1024 : 4096;
      // A walk answers with up to 96 controls, more than a focus answer.
      if (
        current.buffer.length > limit ||
        lines.some((line) => line.length > limit)
      )
        return gone();
      for (const line of lines)
        try {
          const reply = JSON.parse(line);
          if (!current.ready && current.waiting.has(reply.id)) {
            current.ready = true;
            startup.failures = 0;
          }
          current.waiting.get(reply.id)?.(reply);
        } catch {
          return gone();
        }
    });
    child.unref?.();
    return current;
  }
  function ask(request, signal) {
    if (
      !start ||
      signal?.aborted ||
      (!helper && startup.failures >= maxStartupFailures)
    )
      return Promise.resolve(null);
    return new Promise((resolve) => {
      let current;
      try {
        current = open();
      } catch {
        startup.failures++;
        helper = undefined;
        return resolve(null);
      }
      // Once it has been asked for a long answer, allow long answers.
      current.named ||= request.named === true || request.walk === true;
      const id = ++count;
      // A helper that never answers is stuck, so it goes. The first answer can
      // take several seconds on a slow computer.
      const stuck = setTimeout(
        () => current.gone(),
        current.ready ? 5000 : 30_000,
      );
      stuck.unref();
      // A partially read map is never usable. Stop the slow walk as soon
      // as its owner cancels so it cannot delay a subsequent request.
      const abort = () => (request.named ? close(current) : resolve(null));
      current.waiting.set(id, (value) => {
        clearTimeout(stuck);
        current.waiting.delete(id);
        signal?.removeEventListener("abort", abort);
        resolve(value);
      });
      signal?.addEventListener("abort", abort, { once: true });
      clearTimeout(current.idle);
      current.idle = setTimeout(() => close(current), idle);
      current.idle.unref();
      current.child.stdin.write(
        JSON.stringify({ ...request, follow: true, id }) + "\n",
      );
    });
  }
  // Warming up never reads a window. A command that needs the display can
  // wait for this handshake, then ask about focus as it is at that moment.
  function warm(signal) {
    if (helper?.ready) return;
    const deadline =
      signal && AbortSignal.any([signal, AbortSignal.timeout(4800)]);
    return ask({}, deadline).then(Boolean);
  }
  return {
    // Until it's ready, the answer is unknown. Waiting would only hold up the
    // request, and by then the picture is too old for the answer.
    async focus({ signal } = {}) {
      if (helper?.ready) {
        const reply = await ask({ self: process.pid }, signal);
        return windowsFocus(reply?.focus);
      }
      if (!helper && !signal?.aborted) warm();
      return null;
    },
    async snapshot(signal) {
      const reply = await ask({ self: process.pid, named: true }, signal);
      return signal?.aborted ? null : snapshotData(reply?.view, true);
    },
    // Fix 1: the ordinary list of controls from the helper that stays
    // running. Undefined while it isn't ready yet, so the caller starts one.
    walk(signal) {
      if (!helper?.ready) return;
      return ask({ self: process.pid, walk: true }, signal).then((reply) =>
        signal?.aborted ? null : snapshotData(reply?.view, false),
      );
    },
    // Only use an already running helper. A failed probe is final.
    probe(request, signal) {
      if (helper?.ready)
        return ask(request, signal).then((reply) => reply?.view);
    },
    warm,
    // Keep the read-only process between normal requests. Stop and quit
    // also release a helper that is still starting.
    close: ({ keepWarm } = {}) => {
      if (!keepWarm) close();
    },
    dispose: () => close(),
  };
}

module.exports = {
  createAdapter,
  createKeys,
  helperFile,
  helperPath,
  ...createAdapter(),
};
