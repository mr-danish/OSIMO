// Relays messages between the Opensky page reader extension (Chrome's native
// messaging: 4-byte length + JSON on stdin and stdout) and the running Opensky
// app (one JSON message per line on a local named pipe). It reads nothing else
// and keeps nothing. Opensky writes the pipe name and a one-time key to
// %LOCALAPPDATA%\Opensky\chrome\bridge.json each time it starts.
const fs = require("node:fs");
const net = require("node:net");
const { join } = require("node:path");

const info = () =>
  JSON.parse(
    fs.readFileSync(
      process.env.OPENSKY_CHROME_BRIDGE ||
        join(
          process.env.LOCALAPPDATA || "",
          "Opensky",
          "chrome",
          "bridge.json",
        ),
      "utf8",
    ),
  );

function toChrome(message) {
  const body = Buffer.from(JSON.stringify(message), "utf8");
  const head = Buffer.alloc(4);
  head.writeUInt32LE(body.length, 0);
  process.stdout.write(Buffer.concat([head, body]));
}

let socket = null;
let queue = [];
function connect() {
  let bridge;
  try {
    bridge = info();
  } catch {
    return setTimeout(connect, 2000); // Opensky isn't running yet.
  }
  const s = net.connect(bridge.pipe);
  let buffer = "";
  s.setEncoding("utf8");
  s.on("connect", () => {
    s.write(JSON.stringify({ hello: bridge.token }) + "\n");
    socket = s;
    for (const m of queue) s.write(JSON.stringify(m) + "\n");
    queue = [];
  });
  s.on("data", (chunk) => {
    buffer += chunk;
    let i;
    while ((i = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, i);
      buffer = buffer.slice(i + 1);
      try {
        toChrome(JSON.parse(line));
      } catch {}
    }
  });
  const retry = () => {
    if (socket === s) socket = null;
    setTimeout(connect, 2000);
  };
  s.on("error", () => {});
  s.on("close", retry);
}

let pending = Buffer.alloc(0);
process.stdin.on("data", (chunk) => {
  pending = Buffer.concat([pending, chunk]);
  while (pending.length >= 4) {
    const size = pending.readUInt32LE(0);
    if (size > 4 * 1024 * 1024) process.exit(1);
    if (pending.length < 4 + size) break;
    let message;
    try {
      message = JSON.parse(pending.subarray(4, 4 + size).toString("utf8"));
    } catch {}
    pending = pending.subarray(4 + size);
    if (!message) continue;
    if (socket) socket.write(JSON.stringify(message) + "\n");
    else if (queue.length < 20) queue.push(message);
  }
});
// Chrome closes stdin when the extension stops.
process.stdin.on("end", () => process.exit(0));
connect();
