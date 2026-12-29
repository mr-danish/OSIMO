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
// Fix 11: whether these words are a whole request, so the turn can end after
// a short pause instead of the full one. Local Whisper's full stop is removed
// before the words get here, so this goes by the words themselves: at least
// three of them, not ending on a joining word ("and", "the", "to") or a comma,
// and not a spoken Stop, which keeps its own longer wait.
const openEnd =
  /\b(and|then|the|a|an|to|of|or|but|so|with|in|on|at|for|my|this|that|from|into|please|um|uh|also|plus|is|are|can|could|would|will)$/i;
function wholeSentence(text) {
  const t = String(text || "").trim();
  if (require("./languages").spokenStop(t)) return false;
  if (t.split(/\s+/).filter(Boolean).length < 3) return false;
  if (/[,;:\-–—…]$/u.test(t) || /\.\.\.$/.test(t)) return false;
  const bare = t.replace(/[.!?。！？]+$/u, "");
  return !openEnd.test(bare);
}
module.exports = { complete, wholeSentence };
