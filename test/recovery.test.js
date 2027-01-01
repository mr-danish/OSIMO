const test = require("node:test");
const assert = require("node:assert/strict");
const { Guard, mostRecoveries, needsFocus } = require("../app/controls/guard");
const { targetChanged } = require("../app/paused");

// A check that fails before an input used to end the whole request. The AI now
// gets a new picture, a few times at most, and only for reasons it can settle.
const click = { action: "click", x: 500, y: 500 };
function setup(options = {}) {
  const guard = new Guard({
    bounds: () => ({ x: 0, y: 0, width: 1000, height: 1000 }),
    access: { close() {} },
    read: async () => "same",
    patchMatches: () => true,
    approve: assert.fail,
    showLabel() {},
    delay: async () => {},
    ...options,
  });
  return guard;
}

test("a changed target asks the AI to look again instead of stopping", () => {
  const guard = setup();
  const said = guard.recover(targetChanged(), [], { step: click });
  assert.match(said, /^The next step was not sent/);
  assert.match(said, /Remaining actions were skipped/);
  assert.equal(guard.unverified, false);
  assert.equal(guard.skipped, true);
  // The keyboard may be elsewhere now, so text waits for a click.
  assert.equal(guard.unplaced, true);
  assert.match(said, /Before any text or key, click the box/);
  // What ran already is named, so it doesn't run twice.
  const later = guard.recover(targetChanged(), [click, click], { step: click });
  assert.match(later, /^Only the first 2 steps ran/);
  assert.match(later, /Do not repeat a step that ran/);
});

test("looking again ends after a few times in a row", () => {
  const guard = setup();
  for (let i = 0; i < mostRecoveries; i++)
    assert.ok(guard.recover(targetChanged(), [], { step: click }), String(i));
  assert.equal(guard.recover(targetChanged(), [], { step: click }), null);
  guard.reset();
  assert.ok(guard.recover(targetChanged(), [], { step: click }));
});

test("taking over, a refusal, Stop and unknown problems still end it", () => {
  for (const message of [
    "Paused · You took control",
    "Cancelled",
    "Paused · You said no",
    "Windows blocked the click.",
    "helper failed",
  ])
    assert.equal(setup().recover(Error(message), [], { step: click }), null);
  const guard = setup();
  guard.controller.abort();
  assert.equal(guard.recover(targetChanged(), [], { step: click }), null);
});

test("an input that may have gone out is never called unsent", () => {
  const guard = setup();
  const said = guard.recover(targetChanged(), [], { step: click, sent: true });
  assert.match(said, /may have gone through/);
  assert.match(said, /only if the image clearly shows that it did not work/);
  assert.doesNotMatch(said, /was not sent/);
  // The request has to check it before it can say that it's done.
  assert.equal(guard.unverified, true);
  assert.equal(guard.unverifiedClick, true);
});

test("a step without an effect may run again only if it costs nothing", () => {
  const none = () => Error("Paused · That action had no visible effect.");
  for (const costly of [false, true]) {
    const guard = setup();
    const before = { action: "click", key: "same" };
    Object.assign(guard, { costly, retry: before, blocked: true });
    const said = guard.recover(none(), [], { step: click });
    assert.match(said, /had no visible effect/);
    assert.equal(guard.blocked, false);
    assert.equal(guard.unplaced, false);
    assert.equal(guard.retry, costly ? before : null);
  }
});

test("a click beside the window in use works when only Windows knows its place", async () => {
  const frame = { x: 0, y: 0, width: 400, height: 400 };
  const button = (options, step = click) => {
    const guard = setup({
      area: () => ({ x: 0, y: 0, width: 1000, height: 1000 }),
      ...options,
    });
    guard.backgroundWindow = "w";
    guard.backgroundAnchor = null;
    return guard.backgroundButton(step, null, { window: "w" });
  };
  const paused = require("../app/paused").lastPause;
  // Nothing says where the person is, so it still can't click.
  await assert.rejects(button({}), /target changed/);
  assert.match(paused().reason, /couldn't tell which window/);
  // They are in the window that it would click in.
  await assert.rejects(
    button({ windowFrame: async () => frame }, { ...click, x: 200, y: 200 }),
    /target changed/,
  );
  assert.match(paused().reason, /typing in the window/);
  // Beside it, only what's there counts: this spot has no button to press.
  await assert.rejects(button({ windowFrame: async () => frame }), {
    message: needsFocus,
  });
});
