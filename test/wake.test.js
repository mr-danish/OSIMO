const test = require("node:test");
const assert = require("node:assert/strict");
const wake = require("../app/wake");
const { Speech } = require("../app/speech");

test.afterEach(() => wake.setWakeName(""));

test("only words after the wake word count, and the name alone wakes it", () => {
  wake.setWakeName("OSIMO");
  const isStop = (t) => /^stop\b/i.test(t);
  assert.equal(
    wake.afterWake("OSIMO, open my downloads", { now: 0 }),
    "open my downloads",
  );
  assert.equal(
    wake.afterWake("Hey Osimo open Chrome.", { now: 0 }),
    "open Chrome.",
  );
  assert.equal(
    wake.afterWake("Oh Simo, scroll down", { now: 0 }),
    "scroll down",
  );
  assert.equal(wake.afterWake("open Chrome", { now: 0 }), null);
  assert.equal(wake.afterWake("Stop", { now: 0, isStop }), "Stop");
  // The name alone: the next words within a few seconds count.
  assert.equal(wake.afterWake("OSIMO.", { now: 0 }), "");
  assert.equal(wake.afterWake("open Chrome", { now: 3000 }), "open Chrome");
  assert.equal(wake.afterWake("open Chrome", { now: 4000 }), null);
  assert.equal(wake.afterWake("Osimo?", { now: 0 }), "");
  assert.equal(wake.afterWake("open Chrome", { now: 20_000 }), null);
});

test("another name can be chosen, and an empty one turns it off", () => {
  wake.setWakeName("Jarvis");
  assert.equal(
    wake.afterWake("Jarvis, open Notepad", { now: 0 }),
    "open Notepad",
  );
  assert.equal(
    wake.afterWake("Jarviss open Notepad", { now: 0 }),
    "open Notepad",
  );
  assert.equal(wake.afterWake("OSIMO open Notepad", { now: 0 }), null);
  wake.setWakeName("");
  assert.equal(wake.afterWake("open Notepad", { now: 0 }), "open Notepad");
});

test("speech without the wake word ends quietly with no request", async () => {
  wake.setWakeName("OSIMO");
  const done = [];
  const client = {
    missed: (brief) => done.push(["missed", brief]),
  };
  const speech = new Speech(
    () => {},
    () => {},
    () => {},
    24000,
    () => false,
  );
  speech.useLocalTranscription(async () => "open Chrome", null);
  client.speech = speech;
  speech.sound = 20;
  speech.parts = [Buffer.alloc(960)];
  const text = await speech.transcript("x", new AbortController().signal, null);
  assert.equal(text, "");
  require("../app/speech").noTranscript(client, null);
  assert.deepEqual(done, [["missed", true]]);
});
