const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const { join } = require("node:path");
const { Timing } = require("../app/timing");

test("the timing log writes one line per request with first times and counts", () => {
  const folder = fs.mkdtempSync(join(os.tmpdir(), "timing-"));
  let t = 0;
  const timing = new Timing(
    folder,
    () => t,
    () => 0,
  );
  timing.mark("picture"); // nothing is running yet
  timing.begin();
  t = 120;
  timing.mark("transcript");
  t = 300;
  timing.mark("picture");
  t = 340;
  timing.mark("elements");
  t = 1900;
  timing.mark("ai");
  t = 2000;
  timing.mark("action");
  timing.mark("picture");
  timing.retry("The window moved.", "check (main.js:1)");
  timing.retry("Something changed.");
  t = 2500;
  const line = timing.end("done");
  assert.deepEqual(line, {
    at: new Date(0).toISOString(),
    kind: "request",
    outcome: "done",
    transcript: 120,
    picture: 300,
    elements: 340,
    ai: 1900,
    action: 2000,
    total: 2500,
    looks: 2,
    actions: 1,
    retried: [
      { why: "The window moved.", where: "check (main.js:1)" },
      { why: "Something changed." },
    ],
  });
  const written = fs.readFileSync(join(folder, "turns.jsonl"), "utf8");
  assert.deepEqual(JSON.parse(written), line);
  assert.equal(timing.end(), null);
});
