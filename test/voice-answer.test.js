const test = require("node:test");
const assert = require("node:assert/strict");
const { answer, question } = require("../app/voice-answer");

const paused = {
  title: "Paused",
  text: "The target changed. Ask again.",
  left: { act: "dismiss" },
  right: { act: "carry" },
};
const unsure = {
  id: "unsure",
  title: "Did that work?",
  text: "OSIMO couldn’t confirm the result.",
  left: { act: "dismiss" },
  right: { act: "carry" },
};
const retry = {
  title: "That didn’t work",
  left: { act: "dismiss" },
  right: { act: "retry" },
};

test("a paused card takes yes or stop by voice", () => {
  for (const said of ["Yes.", "yeah go ahead", "Carry on", "continue please"])
    assert.equal(answer(paused, said), "carry", said);
  for (const said of ["No.", "stop", "cancel that", "never mind"])
    assert.equal(answer(paused, said), "dismiss", said);
  assert.equal(
    answer(paused, "open the downloads folder in chrome now please"),
    null,
  );
  assert.match(question(paused), /carry on\? Say yes or stop/);
});

test("“Did that work?” takes yes for worked and no for look again", () => {
  for (const said of ["yes", "yes it worked", "that worked", "it did"])
    assert.equal(answer(unsure, said), "dismiss", said);
  for (const said of ["no", "no it didn't", "look again", "try again"])
    assert.equal(answer(unsure, said), "carry", said);
  assert.equal(answer(unsure, "open notepad"), null);
});

test("a failed step takes yes to try again", () => {
  assert.equal(answer(retry, "yes"), "retry");
  assert.equal(answer(retry, "no"), "dismiss");
  assert.equal(
    answer({ title: "Note", right: { act: "dismiss" } }, "yes"),
    null,
  );
});
