// Fix 4: talk to the Opensky page reader extension in the person's own Chrome
// (or Edge). Chrome starts the small relay in resources/chrome-host, which
// connects to this local pipe with a one-time key. Then Opensky can list the
// page's buttons, links and fields with their exact places in about 10 to 50 ms,
// and click one by its ref, instead of reading pixels.
const crypto = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");

const hostName = "com.opensky.chrome";
// Fixed by the "key" in chrome-extension/manifest.json.
const extensionId = "ganpdkjiiahpokbijijkhijnkkebcocm";

const defaultFolder = () =>
  path.join(
    process.env.LOCALAPPDATA || path.join(os.homedir(), ".local", "share"),
    "Opensky",
    "chrome",
  );
const pipeName = (id) => `opensky-chrome-${id}`;
const pipePath = (id) =>
  process.platform === "win32"
    ? `\\\\.\\pipe\\${pipeName(id)}`
    : path.join(os.tmpdir(), `${pipeName(id)}.sock`);

class ChromeBridge {
  constructor({ folder = defaultFolder(), timeout = 400 } = {}) {
    this.folder = folder;
    this.timeout = timeout;
    this.client = null;
    this.next = 0;
    this.waiting = new Map();
  }
  get connected() {
    return !!this.client && !this.client.destroyed;
  }
  start() {
    if (this.server) return this.ready;
    const id = crypto.randomBytes(8).toString("hex");
    this.token = crypto.randomBytes(24).toString("hex");
    this.pipe = pipePath(id);
    this.server = net.createServer((socket) => this.accept(socket));
    this.ready = new Promise((resolve) => {
      this.server.once("error", () => resolve(false));
      this.server.listen(this.pipe, () => {
        try {
          fs.mkdirSync(this.folder, { recursive: true });
          fs.writeFileSync(
            path.join(this.folder, "bridge.json"),
            JSON.stringify({
              pipe: this.pipe,
              name: pipeName(id),
              token: this.token,
            }),
            { mode: 0o600 },
          );
          resolve(true);
        } catch {
          resolve(false);
        }
      });
    });
    this.server.unref?.();
    return this.ready;
  }
  accept(socket) {
    socket.setEncoding("utf8");
    let buffer = "",
      trusted = false;
    const kick = setTimeout(() => !trusted && socket.destroy(), 2000);
    kick.unref?.();
    socket.on("error", () => {});
    socket.on("close", () => {
      if (this.client === socket) this.client = null;
    });
    socket.on("data", (chunk) => {
      buffer += chunk;
      if (buffer.length > 4 * 1024 * 1024) return socket.destroy();
      let i;
      while ((i = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, i);
        buffer = buffer.slice(i + 1);
        let message;
        try {
          message = JSON.parse(line);
        } catch {
          return socket.destroy();
        }
        if (!trusted) {
          const given = Buffer.from(String(message?.hello ?? ""));
          const key = Buffer.from(this.token);
          if (
            given.length !== key.length ||
            !crypto.timingSafeEqual(given, key)
          )
            return socket.destroy();
          trusted = true;
          clearTimeout(kick);
          this.client?.destroy();
          this.client = socket;
          this.connectedAt = Date.now();
          continue;
        }
        // The relay's own news about the browser side.
        if (message?.relay) continue;
        const done = this.waiting.get(message?.id);
        if (done) done(message.error ? null : (message.result ?? null));
      }
    });
  }
  // Null when the extension isn't there, can't read this page or is too slow.
  request(type, ref) {
    if (!this.connected) return Promise.resolve(null);
    const id = ++this.next;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        resolve(null);
      }, this.timeout);
      this.waiting.set(id, (value) => {
        clearTimeout(timer);
        this.waiting.delete(id);
        resolve(value);
      });
      this.client.write(JSON.stringify({ id, type, ref }) + "\n");
    });
  }
  read() {
    return this.request("read");
  }
  // For "check my computer": what works and what doesn't, in plain words.
  async status() {
    if (!this.server) return { ok: false, detail: "The page reader is off." };
    if (!(await this.ready))
      return {
        ok: false,
        detail: "Opensky couldn’t open its local connection.",
      };
    if (this.registered === false)
      return {
        ok: false,
        detail:
          "Opensky couldn’t tell Chrome where its relay is. Reinstall Opensky.",
      };
    if (!this.connected)
      return {
        ok: false,
        detail:
          "Not connected. Load the Opensky page reader in chrome://extensions, then click its icon.",
      };
    const answer = await this.request("ping");
    return answer?.pong
      ? { ok: true, detail: "Connected to Chrome." }
      : {
          ok: false,
          detail:
            "Chrome is connected but didn’t answer. Reload the extension.",
        };
  }
  at(ref) {
    return this.request("at", ref);
  }
  click(ref) {
    return this.request("click", ref);
  }
  close() {
    this.client?.destroy();
    this.server?.close();
    this.server = null;
  }
}

// Tells Chrome and Edge where the relay is. Only for this Windows user.
function registerHost(
  hostPath,
  folder = defaultFolder(),
  run = execFile,
  done = () => {},
) {
  if (process.platform !== "win32" || !fs.existsSync(hostPath)) {
    done(false);
    return false;
  }
  const manifest = path.join(folder, hostName + ".json");
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(
    manifest,
    JSON.stringify(
      {
        name: hostName,
        description: "Opensky page reader",
        path: hostPath,
        type: "stdio",
        allowed_origins: [`chrome-extension://${extensionId}/`],
      },
      null,
      2,
    ),
  );
  let left = 2,
    ok = false;
  for (const browser of ["Google\\Chrome", "Microsoft\\Edge"])
    run(
      "reg.exe",
      [
        "add",
        `HKCU\\Software\\${browser}\\NativeMessagingHosts\\${hostName}`,
        "/ve",
        "/t",
        "REG_SZ",
        "/d",
        manifest,
        "/f",
      ],
      { windowsHide: true },
      (error) => {
        ok ||= !error;
        if (--left === 0) done(ok);
      },
    );
  return true;
}

const hash = (text) => crypto.createHash("sha256").update(text).digest("hex");
const close = (a, b, slack) => Math.abs(a - b) <= slack;

// Whether the Chrome window the extension describes is the one in front, by
// comparing its place with the frame Windows reports, in physical pixels.
function sameWindow(page, frame) {
  const w = page?.window,
    dpr = page?.dpr;
  if (!w?.focused || !page.focused || !frame || !(dpr > 0)) return false;
  const slack = Math.max(24, frame.width * 0.02);
  return (
    close(w.left * dpr, frame.x, slack) &&
    close(w.top * dpr, frame.y, slack) &&
    close(w.width * dpr, frame.width, slack * 2) &&
    close(w.height * dpr, frame.height, slack * 2)
  );
}

// Fix for detection: map the page with the page area that Windows itself
// reports (Chrome's document), so page zoom and display scaling can't put the
// boxes in the wrong place. The page's size must fit that area.
function fitsDocument(page, doc) {
  const [w, h] = page?.viewport ?? [];
  if (!doc || !(w > 0) || !(h > 0) || !(doc.width > 0)) return null;
  const scale = doc.width / w;
  if (!(scale > 0.25 && scale < 8)) return null;
  if (Math.abs(h * scale - doc.height) > Math.max(24, doc.height * 0.03))
    return null;
  return { origin: { x: doc.x / scale, y: doc.y / scale }, dpr: scale };
}
// Physical screen pixels of a box the page gave in its own CSS pixels.
function toScreen([x, y, width, height], { origin, dpr }) {
  return {
    x: Math.round((origin.x + x) * dpr),
    y: Math.round((origin.y + y) * dpr),
    width: Math.max(1, Math.round(width * dpr)),
    height: Math.max(1, Math.round(height * dpr)),
  };
}

// The page's elements as controls the guard understands. `refs` remembers
// which control ID is which element.
function pageControls(page, refs) {
  const controls = [];
  for (const el of page?.elements ?? []) {
    if (typeof el?.ref !== "string" || !Array.isArray(el.box)) continue;
    const id = hash(`chrome:${page.tab}:${el.ref}`);
    refs.set(id, { tab: page.tab, ref: el.ref });
    controls.push({
      id,
      role: el.role,
      name: el.name,
      ...(typeof el.state === "boolean" && { state: el.state }),
      ...toScreen(el.box, page),
    });
  }
  return controls;
}

function viewport(page) {
  const [w, h] = page.viewport ?? [0, 0];
  return toScreen([0, 0, w, h], page);
}

module.exports = {
  ChromeBridge,
  registerHost,
  sameWindow,
  fitsDocument,
  pageControls,
  toScreen,
  viewport,
  extensionId,
  hostName,
};
