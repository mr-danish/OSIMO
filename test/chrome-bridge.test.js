const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const { join } = require("node:path");
const {
  ChromeBridge,
  fitsDocument,
  pageControls,
  sameWindow,
  toScreen,
} = require("../app/chrome-bridge");
const { createAdapter } = require("../app/controls/windows");

const page = {
  tab: 7,
  dpr: 1.5,
  origin: { x: 100, y: 180 },
  viewport: [1200, 700],
  focused: true,
  window: { focused: true, left: 92, top: 92, width: 1216, height: 800 },
  elements: [
    { ref: "e1", role: "button", name: "Sign in", box: [10, 20, 80, 30] },
    {
      ref: "e2",
      role: "checkbox",
      name: "Remember me",
      state: false,
      box: [10, 60, 20, 20],
    },
  ],
};

test("page boxes become physical screen pixels and stable control IDs", () => {
  assert.deepEqual(toScreen([10, 20, 80, 30], page), {
    x: 165,
    y: 300,
    width: 120,
    height: 45,
  });
  const refs = new Map();
  const [first, second] = pageControls(page, refs);
  assert.match(first.id, /^[a-f0-9]{64}$/);
  assert.equal(refs.get(first.id).ref, "e1");
  assert.equal(second.state, false);
  assert.equal(pageControls(page, new Map())[0].id, first.id);
});

test("the extension's window must be the one Windows has in front", () => {
  const frame = { x: 138, y: 138, width: 1824, height: 1200 };
  assert.equal(sameWindow(page, frame), true);
  assert.equal(sameWindow(page, { ...frame, x: 900 }), false);
  assert.equal(sameWindow({ ...page, focused: false }, frame), false);
});

test("the bridge only answers a relay that knows the key", async () => {
  const folder = fs.mkdtempSync(join(os.tmpdir(), "bridge-"));
  const bridge = new ChromeBridge({ folder, timeout: 300 });
  assert.equal(await bridge.start(), true);
  const { pipe, token } = JSON.parse(
    fs.readFileSync(join(folder, "bridge.json"), "utf8"),
  );
  // A stranger is dropped.
  const stranger = net.connect(pipe);
  stranger.write(JSON.stringify({ hello: "nope" }) + "\n");
  await new Promise((r) => stranger.on("close", r));
  assert.equal(bridge.connected, false);
  assert.equal(await bridge.read(), null);
  // The relay says hello, then answers each request by its ID.
  const relay = net.connect(pipe);
  relay.setEncoding("utf8");
  relay.write(JSON.stringify({ hello: token }) + "\n");
  relay.on("data", (chunk) => {
    for (const line of chunk.split("\n").filter(Boolean)) {
      const { id, type, ref } = JSON.parse(line);
      relay.write(JSON.stringify({ id, result: { type, ref } }) + "\n");
    }
  });
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(bridge.connected, true);
  assert.deepEqual(await bridge.click("e1"), { type: "click", ref: "e1" });
  relay.destroy();
  bridge.close();
});

test("a Chrome page's controls come from the page and its buttons are clicked by ref", async () => {
  const window = "a".repeat(64);
  const toolbar = {
    id: "b".repeat(64),
    role: "button",
    name: "Back",
    x: 150,
    y: 150,
    width: 40,
    height: 40,
  };
  const inPage = {
    id: "c".repeat(64),
    role: "link",
    name: "Old page link",
    x: 400,
    y: 400,
    width: 60,
    height: 20,
  };
  const clicks = [];
  const chrome = {
    connected: true,
    read: async () => page,
    at: async () => ({
      box: [10, 20, 80, 30],
      dpr: 1.5,
      origin: page.origin,
      focused: true,
    }),
    click: async (ref) => (clicks.push(ref), { ok: true }),
  };
  const reader = {
    walk: async () => ({
      window,
      controls: [toolbar, inPage],
      // Chrome's page area as Windows reports it, in physical pixels.
      document: { x: 150, y: 270, width: 1800, height: 1050 },
    }),
    focus: async () => ({
      window,
      frame: { x: 138, y: 138, width: 1824, height: 1200 },
    }),
  };
  const adapter = createAdapter(() => assert.fail("no new helper"), {
    reader,
    chrome,
  });
  const found = await adapter.snapshot();
  assert.equal(found.window, window);
  assert.deepEqual(
    found.controls.map((c) => c.name),
    ["Back", "Sign in", "Remember me"],
  );
  const button = found.controls[1];
  assert.equal(await adapter.matches({ window, control: button }), true);
  let checked = false;
  const pressed = await adapter.press({
    window,
    control: button,
    check: async () => (checked = true),
  });
  assert.equal(pressed, true);
  assert.equal(checked, true);
  assert.deepEqual(clicks, ["e1"]);
  // Moved far away: not the same any more, and nothing is clicked.
  chrome.at = async () => ({
    box: [600, 500, 80, 30],
    dpr: 1.5,
    origin: page.origin,
    focused: true,
  });
  assert.equal(await adapter.press({ window, control: button }), false);
  assert.deepEqual(clicks, ["e1"]);
});

test("page zoom and display scaling come from the page area Windows reports", () => {
  // 125% display scaling and 110% page zoom: 1200 CSS pixels fill 1650.
  const doc = { x: 10, y: 120, width: 1650, height: 962.5 };
  const fit = fitsDocument({ viewport: [1200, 700] }, doc);
  assert.equal(fit.dpr, 1.375);
  assert.deepEqual(toScreen([0, 0, 100, 40], { ...fit }), {
    x: 10,
    y: 120,
    width: 138,
    height: 55,
  });
  // Another app's document, or another tab size, doesn't fit.
  assert.equal(fitsDocument({ viewport: [1200, 300] }, doc), null);
  assert.equal(fitsDocument({ viewport: [1200, 700] }, null), null);
});
