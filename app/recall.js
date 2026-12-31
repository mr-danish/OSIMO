// OSIMO's short memory of recent requests, so a follow-up like "now close
// it" or "do the same for the other file" still makes sense after a pause,
// a restart of the AI connection or a restart of OSIMO. Only the words of
// each request and OSIMO's last answer are kept, never pictures or keys.
const fs = require("node:fs");
const path = require("node:path");

const keep = 8;
const fresh = 2 * 60 * 60 * 1000;
const longest = 400;

class Recall {
  constructor(file, now = () => Date.now()) {
    this.file = file;
    this.now = now;
    this.turns = [];
    try {
      const saved = file && JSON.parse(fs.readFileSync(file, "utf8"));
      if (Array.isArray(saved))
        this.turns = saved.filter(
          (t) =>
            t &&
            typeof t.asked === "string" &&
            typeof t.answer === "string" &&
            Number.isFinite(t.at),
        );
    } catch {}
  }
  recent() {
    const since = this.now() - fresh;
    return this.turns.filter((t) => t.at >= since).slice(-keep);
  }
  add(asked, answer) {
    const clip = (text) =>
      String(text ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, longest);
    asked = clip(asked);
    answer = clip(answer);
    if (!asked) return;
    this.turns = [...this.recent(), { asked, answer, at: this.now() }].slice(
      -keep,
    );
    this.save();
  }
  clear() {
    this.turns = [];
    this.save();
  }
  save() {
    if (!this.file) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.turns));
    } catch {}
  }
  // Words for the AI's instructions, oldest first.
  text() {
    const turns = this.recent();
    if (!turns.length) return "";
    return [
      "Earlier requests in this conversation, oldest first. Use them to understand follow-ups such as “it”, “that”, “again” or “the other one”, but act only on the newest request and always look at the current screen first:",
      ...turns.map(
        (t, i) =>
          `${i + 1}. User: ${t.asked}` +
          (t.answer ? ` → OSIMO: ${t.answer}` : ""),
      ),
    ].join("\n");
  }
}
module.exports = { Recall };
