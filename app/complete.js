const { navigation, spoken } = require("./commands");
const { numberCommand } = require("./controls/numbers");

// Are these words a whole built-in command, so Opensky can act after a short
// pause? This only decides how long to wait. It never runs anything.
// “Click” can go on with “the second tab”, and typed words or a pressed key
// may be only the start. Those wait, and so does anything for the AI.
function complete(text, shortcuts, language) {
  if (["show", "hide"].includes(numberCommand(text, false, language)))
    return true;
  const step = shortcuts.peek(text, language);
  if (["scroll", "open", "copy_region"].includes(step?.action)) return true;
  return (
    step?.action === "press" &&
    (navigation(step) || !/^press\b/.test(spoken(text)))
  );
}
// Fix 11: whether these words are a whole sentence, so the turn can end after
// a short pause instead of the full one. Whisper ends a sentence with a full
// stop, question or exclamation mark. One word isn't a request, and words that
// end on a joining word ("and", "the", "to") are still going on.
const openEnd =
  /\b(and|then|the|a|an|to|of|or|but|so|with|in|on|at|for|my|this|that|from|into|please|um|uh|also|plus)$/i;
function wholeSentence(text) {
  const t = String(text || "").trim();
  // A spoken Stop keeps its own, longer wait, so it is only ever the last word.
  if (require("./languages").spokenStop(t)) return false;
  if (t.split(/\s+/).filter(Boolean).length < 2) return false;
  const bare = t.replace(/[.!?。！？]+$/u, "");
  if (openEnd.test(bare)) return false;
  return /[.!?。！？]$/u.test(t);
}
module.exports = { complete, wholeSentence };
