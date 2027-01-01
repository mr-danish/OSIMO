// Fix 10: one line per request with how long each stage took, so it's clear
// which part is slow on this computer. Written to turns.jsonl in OSIMO's own
// settings folder. Only times and counts are kept: no words, no pictures.
const fs = require("node:fs");
const { join } = require("node:path");

const maxBytes = 1024 * 1024;

class Timing {
  constructor(folder, now = () => performance.now(), clock = Date.now) {
    this.file = folder && join(folder, "turns.jsonl");
    this.now = now;
    this.clock = clock;
    this.current = null;
  }
  get active() {
    return !!this.current;
  }
  // A request is being worked on. A second call while one runs does nothing.
  begin(kind = "request") {
    if (this.current) return;
    this.current = {
      at: this.clock(),
      kind,
      t0: this.now(),
      times: {},
      counts: {},
      retried: [],
    };
  }
  // The first time a stage finished, in milliseconds since the request began.
  mark(stage) {
    const c = this.current;
    if (!c) return;
    c.times[stage] ??= Math.round(this.now() - c.t0);
    c.counts[stage] = (c.counts[stage] ?? 0) + 1;
  }
  // Why a step wasn't sent and the AI had to look again. Always OSIMO's own
  // words, never what's on the screen.
  retry(why, where) {
    const list = this.current?.retried;
    if (list && list.length < 10) list.push({ why, ...(where && { where }) });
  }
  end(outcome = "done", extra = null) {
    const c = this.current;
    this.current = null;
    if (!c || !this.file) return null;
    const line = {
      at: new Date(c.at).toISOString(),
      kind: c.kind,
      outcome,
      ...c.times,
      total: Math.round(this.now() - c.t0),
      looks: c.counts.picture ?? 0,
      actions: c.counts.action ?? 0,
      ...(c.retried.length && { retried: c.retried }),
      ...extra,
    };
    try {
      if (fs.statSync(this.file, { throwIfNoEntry: false })?.size > maxBytes)
        fs.renameSync(this.file, this.file + ".old");
      fs.appendFileSync(this.file, JSON.stringify(line) + "\n");
    } catch {
      // A log must never stop a request.
    }
    return line;
  }
}
module.exports = { Timing };
