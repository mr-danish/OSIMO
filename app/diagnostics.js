const { withoutCommandPrefix } = require("./commands");
function desktopCommand(input) {
  const line = withoutCommandPrefix(input.trim().replace(/\s+/g, " "))
    .replace(/[.!?]+$/, "")
    .trim()
    .toLowerCase();
  if (line === "use this window") return "window";
  if (line === "check my computer") return "check";
  if (/^(?:use this window|check my computer)\b/.test(line)) return "invalid";
}

// Probe errors, window identities, coordinates and image bytes never cross IPC.
// Check cancellation between probes, including when an OS call fails.
async function computerCheck({
  platform = process.platform,
  permissions,
  restricted,
  capture,
  display,
  focus,
  pointer,
  voice,
  speech,
  chrome,
  signal,
}) {
  const rows = [];
  async function probe(read) {
    signal?.throwIfAborted();
    let result;
    try {
      result = await read();
    } catch {}
    signal?.throwIfAborted();
    return result;
  }
  function add(name, ok, yes, no) {
    rows.push({ name, ok: !!ok, detail: ok ? yes : no });
  }
  const available = (value) => value === "ready" || value === "test";
  const screen =
    !restricted && available(permissions.screen) && (await probe(capture));
  add(
    "Screen capture",
    screen,
    "The test picture was discarded.",
    restricted
      ? "One window only is on. Screen test skipped."
      : platform === "win32"
        ? "OSIMO couldn’t see the screen. Check screen capture in Windows Settings."
        : platform === "linux" && available(permissions.screen)
          ? "OSIMO couldn’t see the screen."
          : "Turn on screen access and reopen OSIMO.",
  );
  if (restricted) rows[0].skipped = true;
  const monitor = await probe(display);
  const { x, y, width, height } = monitor?.bounds || {};
  const scale = monitor?.scaleFactor;
  const valid =
    [x, y, width, height, scale].every(Number.isFinite) &&
    width > 0 &&
    height > 0 &&
    scale > 0;
  add(
    "Display",
    valid,
    width + " × " + height + " · " + Math.round(scale * 100) + "%",
    "Check your display selection in More.",
  );
  add(
    "Keyboard focus",
    available(permissions.input) && (await probe(focus)),
    "The active window was identified.",
    !focus && available(permissions.input)
      ? "This desktop can’t report keyboard focus."
      : "Check input access and focus a window.",
  );
  if (!focus && available(permissions.input)) rows.at(-1).skipped = true;
  const point = await probe(pointer);
  add(
    "Pointer",
    valid &&
      point &&
      Number.isFinite(point.x) &&
      Number.isFinite(point.y) &&
      point.x >= x &&
      point.x < x + width &&
      point.y >= y &&
      point.y < y + height,
    "Position checked without clicking.",
    "Move the pointer onto the selected display.",
  );
  if (voice === "off") add("Voice", true, "Voice is off.");
  else if (!available(permissions.mic))
    add("Voice", false, null, "Check microphone access.");
  else if (voice === "remote")
    add("Voice", true, "Online voice was not tested.");
  else
    add(
      "Voice",
      await probe(speech),
      "Local speech is ready.",
      "Check local speech setup.",
    );
  if (voice === "off" || (voice === "remote" && available(permissions.mic)))
    rows.at(-1).skipped = true;
  // OSIMO: the last "The target changed" pause and why, in plain words.
  const pause = require("./paused").lastPause();
  if (pause)
    rows.push({
      name: "Last pause",
      ok: true,
      detail: pause.reason,
    });
  // Where in OSIMO it came from, so a screenshot of this list is enough.
  if (pause?.where)
    rows.push({ name: "Pause code", ok: true, detail: pause.where });
  // opensky-fast: whether the OSIMO page reader in Chrome is connected.
  if (chrome) {
    const state = await probe(chrome);
    add(
      "Chrome page reader",
      state?.ok,
      state?.detail,
      state?.detail || "Couldn’t check the Chrome page reader.",
    );
  }
  return rows;
}
module.exports = { computerCheck, desktopCommand };
