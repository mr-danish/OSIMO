const test = require("node:test");
const assert = require("node:assert/strict");
const { Speech } = require("../app/speech");
const { wholeSentence } = require("../app/complete");

const rate = 24000;
const block = (loud) => {
  const data = Buffer.alloc(rate / 25);
  if (loud)
    for (let i = 0; i < data.length; i += 2)
      data.writeInt16LE((i / 2) % 40 < 20 ? 9000 : -9000, i);
  return data;
};
function setup(words) {
  const events = [];
  const speech = new Speech(
    () => events.push("start"),
    (audio, pending) => events.push({ submit: pending?.text }),
    () => {},
    rate,
    () => false,
  );
  speech.useLocalTranscription(async () => words(), null);
  speech.early = true;
  const push = async (n, loud = false) => {
    for (let i = 0; i < n; i++) {
      speech.push(block(loud));
      await new Promise(setImmediate);
    }
  };
  return { speech, events, push };
}

test("whole sentences are recognized and open ones are not", () => {
  assert.equal(wholeSentence("Open the downloads folder."), true);
  assert.equal(wholeSentence("Open the downloads folder"), true);
  assert.equal(wholeSentence("What time is it?"), true);
  assert.equal(wholeSentence("Open Chrome and"), false);
  assert.equal(wholeSentence("Go to the"), false);
  assert.equal(wholeSentence("Open Chrome,"), false);
  assert.equal(wholeSentence("Thank you"), false);
  assert.equal(wholeSentence("Stop listening!"), false);
});

test("a whole request is sent after 0.3 s and its actions wait for the full pause", async () => {
  const { speech, events, push } = setup(() => "Open the downloads folder.");
  await push(20, true);
  await push(16);
  assert.deepEqual(
    events.filter((e) => e.submit),
    [{ submit: "Open the downloads folder." }],
  );
  const ready = speech.actionsReady();
  assert.ok(ready);
  let opened = false;
  ready.then(() => (opened = true));
  await push(30);
  assert.equal(opened, false);
  await push(20);
  await ready;
  assert.equal(speech.actionsReady(), undefined);
});

test("talking on cancels the early request and keeps the words in one clip", async () => {
  let said = "Open Google Chrome";
  const { speech, events, push } = setup(() => said);
  await push(20, true);
  await push(16);
  const ready = speech.actionsReady();
  assert.ok(ready);
  said = "Open Google Chrome and go to YouTube";
  await push(6, true);
  await assert.rejects(ready, /kept talking/);
  assert.equal(events.filter((e) => e === "start").length, 2);
  assert.ok(speech.parts.length > 40);
  await push(40);
  assert.deepEqual(
    events.filter((e) => e.submit).map((e) => e.submit),
    ["Open Google Chrome", "Open Google Chrome and go to YouTube"],
  );
});

// Noise: loud but crossing zero fast like hiss, taps or key clicks.
test("a clip that is only noise is dropped without a request", async () => {
  const events = [];
  const speech = new Speech(
    () => events.push("start"),
    () => events.push("submit"),
    () => {},
    rate,
    () => false,
  );
  speech.useLocalTranscription(async () => "Thank you", null);
  const hiss = Buffer.alloc(rate / 25);
  for (let i = 0; i < hiss.length; i += 2)
    hiss.writeInt16LE((i / 2) % 2 ? 9000 : -9000, i);
  for (let i = 0; i < 20; i++) {
    speech.push(hiss);
    await new Promise(setImmediate);
  }
  for (let i = 0; i < 80; i++) {
    speech.push(block(false));
    await new Promise(setImmediate);
  }
  assert.deepEqual(
    events.filter((e) => e === "submit"),
    [],
  );
  assert.equal(speech.ignored, 1);
});
