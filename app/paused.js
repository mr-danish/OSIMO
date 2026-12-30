// Where "The target changed" came from (OSIMO). The message stays the same,
// but the place and a plain reason are kept for "check my computer" and the
// timing log, so a pause can be explained instead of guessed at.
const message = "Paused · The target changed. Ask again.";
let last = null;

const reasons = [
  [
    /findAgain|bind|referenceStep/,
    "The button the AI chose had gone or moved a lot when OSIMO checked it again.",
  ],
  [
    /recheck|painted|watchPlace|lively|before|redrawn/,
    "The screen around the click changed between the AI's picture and the click.",
  ],
  [
    /keyboardTarget|typeWindowsText|inFront|checkKeys/,
    "Another window had the keyboard when OSIMO was about to type.",
  ],
  [
    /cursorPixels|pin|click/,
    "The mouse pointer moved while OSIMO was clicking.",
  ],
  [
    /backgroundButton|otherScreen/,
    "The window moved to another screen or behind another window.",
  ],
  [
    /bindScreen|ensureDisplay|zoom/,
    "The screen or display changed while the AI was looking.",
  ],
];

// The first lines of the stack that aren't this file.
function origin(stack) {
  return String(stack || "")
    .split("\n")
    .slice(1)
    .map((line) => line.trim().replace(/^at /, ""))
    .filter((line) => !/paused\.js|stale \(|redrawn \(/.test(line))
    .slice(0, 2)
    .map((line) =>
      line.replace(/\(.*[\\/]app[\\/]/, "(").replace(/:\d+\)$/, ")"),
    )
    .join(" < ");
}
function note(stack = new Error().stack, why) {
  const where = origin(stack);
  const reason =
    why ??
    reasons.find(([pattern]) => pattern.test(where))?.[1] ??
    "Something on screen changed before OSIMO could act.";
  last = { at: Date.now(), where, reason };
  return last;
}
function targetChanged(why) {
  const error = Error(message);
  note(error.stack, why);
  return error;
}
function noteReason(where, reason) {
  last = { at: Date.now(), where, reason };
  return last;
}
const lastPause = () => last;
module.exports = {
  message,
  note,
  noteReason,
  targetChanged,
  lastPause,
  origin,
};
