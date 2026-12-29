const test = require("node:test");
const assert = require("node:assert/strict");
const paused = require("../app/paused");

test("a target-changed pause keeps its message and says where it came from", () => {
  function recheck() {
    throw paused.targetChanged();
  }
  assert.throws(recheck, { message: paused.message });
  const last = paused.lastPause();
  assert.match(last.where, /recheck/);
  assert.match(last.reason, /changed between the AI's picture and the click/);
  paused.noteReason("done (unfinished)", "plain words");
  assert.equal(paused.lastPause().reason, "plain words");
});
