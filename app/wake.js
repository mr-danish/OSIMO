// The wake word (OSIMO). With it on, OSIMO keeps listening all the time but
// only acts on what comes after its name: "OSIMO, open my downloads". Saying
// the name alone wakes it for the next few seconds. The name can be changed in
// Settings; an empty name turns the wake word off.
const defaultName = "OSIMO";
// Off until the app sets it from Settings (on by default there).
let name = "";
let awakeUntil = 0;
const awakeFor = 8000;

const plain = (text) =>
  String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

// How Whisper tends to write a made-up name: "Osimo", "Oh Simo", "Asimo".
function variants(wake) {
  const base = plain(wake);
  if (!base) return [];
  const joined = base.replace(/\s+/g, "");
  const out = new Set([base, joined]);
  if (joined === "osimo")
    for (const v of [
      "o simo",
      "oh simo",
      "asimo",
      "osimo",
      "ozimo",
      "oseemo",
      "o seemo",
      "osemo",
      "isimo",
      "a simo",
      "awesome o",
    ])
      out.add(v);
  return [...out];
}
// Letters apart, for a near miss of one or two letters in a longer name.
function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        last + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      last = keep;
    }
  }
  return row[b.length];
}

function setWakeName(value) {
  name = typeof value === "string" ? value.trim().slice(0, 40) : defaultName;
  awakeUntil = 0;
}
const wakeName = () => name;
const wakeOn = () => !!plain(name);

// Where the name is in the first words, and how many words it took.
function findName(words, wake = name) {
  const forms = variants(wake);
  if (!forms.length) return null;
  const longest = Math.max(...forms.map((f) => f.split(" ").length));
  for (let start = 0; start < Math.min(words.length, 3); start++)
    for (
      let size = 1;
      size <= longest && start + size <= words.length;
      size++
    ) {
      const piece = words.slice(start, start + size).join(" ");
      const joined = piece.replace(/\s+/g, "");
      if (
        forms.some(
          (f) =>
            f === piece ||
            f.replace(/\s+/g, "") === joined ||
            (joined.length >= 5 &&
              distance(f.replace(/\s+/g, ""), joined) <= 1),
        )
      )
        return { start, size };
    }
  return null;
}

// What to do with a transcript: the words after the name, or null to ignore
// it. "Hey OSIMO, open Chrome" gives "open Chrome". "OSIMO" alone wakes it and
// gives "". A Stop always gets through.
function afterWake(text, { now = Date.now(), isStop = () => false } = {}) {
  if (!wakeOn()) return text;
  const raw = String(text || "").trim();
  if (!raw) return raw;
  if (isStop(raw)) return raw;
  const original = raw.split(/\s+/);
  const words = original.map(plain);
  const at = findName(words);
  if (!at) {
    if (now < awakeUntil) {
      awakeUntil = 0;
      return raw;
    }
    return null;
  }
  const rest = original
    .slice(at.start + at.size)
    .join(" ")
    .replace(/^[\s,.!?:;-]+/u, "");
  if (!rest) {
    awakeUntil = now + awakeFor;
    return "";
  }
  awakeUntil = 0;
  return rest;
}
// Wake for a while without the name, for a spoken answer to a question
// OSIMO just asked, such as "yes" or "carry on".
function wakeFor(ms, now = Date.now()) {
  awakeUntil = Math.max(awakeUntil, now + ms);
}
// For the command parser: drop a leading name the way "please" is dropped.
function stripName(text) {
  const words = String(text).split(/\s+/);
  const at = findName(words.map(plain), name || defaultName);
  if (!at || at.start > 1) return text;
  if (at.start === 1 && !/^hey,?$/i.test(words[0])) return text;
  return words
    .slice(at.start + at.size)
    .join(" ")
    .replace(/^[\s,.!?:;-]+/u, "");
}
// Whether these words call OSIMO, or it was just woken, without changing
// anything. Used for speech during work and for the early send.
function calls(text, now = Date.now()) {
  if (!wakeOn() || now < awakeUntil) return true;
  const words = String(text || "")
    .split(/\s+/)
    .map(plain);
  return !!findName(words);
}
module.exports = {
  wakeFor,
  calls,
  afterWake,
  setWakeName,
  wakeName,
  wakeOn,
  stripName,
  defaultName,
};
