const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Recall } = require("../app/recall");

test("recent requests are kept, trimmed and saved for a follow-up", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recall-"));
  const file = path.join(dir, "recall.json");
  let now = 1000;
  const recall = new Recall(file, () => now);
  assert.equal(recall.text(), "");
  recall.add("open Notepad", "Done");
  recall.add("type hello", "Done");
  assert.match(recall.text(), /1\. User: open Notepad → OSIMO: Done/);
  assert.match(recall.text(), /2\. User: type hello/);
  const again = new Recall(file, () => now);
  assert.equal(again.recent().length, 2);
  now += 3 * 60 * 60 * 1000;
  assert.equal(again.text(), "");
  for (let i = 0; i < 12; i++) again.add("request " + i, "ok");
  assert.equal(again.recent().length, 8);
  again.clear();
  assert.equal(new Recall(file, () => now).recent().length, 0);
});
