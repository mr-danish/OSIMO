// OSIMO 1.1.0 started with nothing on screen because the top widget hooked
// into the bar before the bar existed. Startup code at the top level of the
// ready handler must create the bar before it uses it.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

test("startup creates the bar before using it", () => {
  const main = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  const start = main.search(/app\s*\.whenReady\(\)\s*\.then\(/);
  assert.ok(start > 0);
  const lines = main.slice(start).split("\n");
  const made = lines.findIndex((line) =>
    /^\s+bar = windowFor\("bar"/.test(line),
  );
  assert.ok(made > 0, "the ready handler creates the bar");
  const indent = lines[made].match(/^\s+/)[0];
  const early = lines
    .slice(0, made)
    .filter(
      (line) =>
        line.startsWith(indent + "bar.") || line.startsWith(indent + "bar?."),
    );
  assert.deepEqual(early, []);
});

test("a failed start is reported, not silent", () => {
  const main = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  assert.match(main, /\.catch\(startupFailed\)/);
  assert.match(main, /startup-error\.log/);
});
