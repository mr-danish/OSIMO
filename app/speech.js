const { canPreviewSpeech } = require("./local-services");
const { wholeSentence } = require("./complete");
const wake = require("./wake");
const isStop = (text) => require("./languages").spokenStop(text);

// The renderer sends 20 ms mono PCM16 blocks at the provider’s native rate.
function wave(data, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write("RIFF");
  h.writeUInt32LE(data.length + 36, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return "data:audio/wav;base64," + Buffer.concat([h, data]).toString("base64");
}
const audible = 380 ** 2;
function power(data, ceiling = Infinity) {
  let sum = 0;
  for (let i = 0; i < data.length; i += 2)
    sum += Math.min(data.readInt16LE(i) ** 2, ceiling);
  return sum / (data.length / 2);
}
function isLoud(data) {
  return power(data) > audible;
}
// How often the signal crosses zero, per sample. A voice's vowels cross slowly
// (under about 0.3); hiss, key clicks, taps and most noises cross fast.
function crossings(data) {
  let count = 0,
    last = 0;
  const samples = data.length / 2;
  for (let i = 0; i < data.length; i += 2) {
    const value = data.readInt16LE(i);
    if (value !== 0) {
      if (last !== 0 && value < 0 !== last < 0) count++;
      last = value;
    }
  }
  return samples ? count / samples : 0;
}
// A loud block that sounds like a vowel: the part of speech noise rarely has.
const voicedBlock = (data, loud) => loud && crossings(data) < 0.3;
// A clip with less voiced sound than this (0.08 s) is noise, not a command,
// whatever Whisper makes of it. OSIMO ignores it without a word.
const voicedBlocks = 4;
// A fan or a hissing headset can stay above the fixed limit all day, and then
// no request ever seems to end. Speech always has gaps, so the quietest moments
// of the last three seconds are the room itself.
class Room {
  levels = [];
  floor = 0;
  limit = audible;
  // A single hit on a key can carry more energy than a whole vowel. When
  // waiting for speech to begin, cap what its peak counts for. The audio itself
  // stays the same.
  loud(data, limitPeaks) {
    const level = power(data);
    this.levels.push(level);
    if (this.levels.length > 150) {
      this.levels.shift();
      this.floor = this.levels.toSorted((a, b) => a - b)[7];
      // Three times the room, but never more than clear speech, or nobody
      // could make a spoken “stop” heard. A room that is about as loud as
      // clear speech needs a little more than itself, or no request would end.
      this.limit = Math.max(
        audible,
        Math.min(
          this.floor * 3 ** 2,
          Math.max(4096 ** 2, this.floor * 1.7 ** 2),
        ),
      );
    }
    const { limit } = this;
    return (limitPeaks ? power(data, limit * 4 ** 2) : level) > limit;
  }
}
function noTranscript(client, pending) {
  // Said without the wake word, or only the wake word: nothing to say.
  if (client.speech?.takeQuiet?.()) {
    client.partial?.("");
    return client.missed ? client.missed(true) : client.done?.("");
  }
  // Clear any provisional words so they don't look like an accepted command.
  client.partial?.("");
  if (client.missed) return client.missed(!!pending?.brief);
  const message = "Whisper didn’t recognize a command. Try again or type it.";
  client.done(client.tr?.(message) ?? message);
}
// How long somebody can think in the middle of a sentence, in 20 ms blocks.
// Give a speaker a full second to pick up the sentence, plus a little room
// for the beginning of the next word to register.
const thinkingBlocks = 60;
const onsetBlocks = 4;
const previewBlocks = 15;
// Less sound than this, without any words in it, wasn't somebody speaking.
const briefBlocks = 15;
// Fix 11: a whole request is sent to the AI after 0.3 s of quiet instead of
// 1.2 s. Its clicks and keys still wait until the person stayed quiet for the
// full pause, and if they go on talking the early request is cancelled.
const earlyBlocks = 15;
// A computer that needs this many milliseconds for a clip has none to spare for
// guesses that the next word throws away.
const slow = 600;
// What belongs to the clip being spoken now.
const clipState = [
  ...["parts", "active", "loud", "quiet", "attempts", "partialBlocks", "sound"],
  "voiced",
  "limit",
  ...["pending", "partialRequest", "held", "wordless", "late", "skipPreviews"],
];
class Speech {
  // `working` says whether an earlier request is still under way.
  constructor(start, submit, prepare, rate = 24000, working = () => false) {
    this.working = working;
    this.room = new Room();
    this.rate = rate;
    // With direct audio there are no words yet to tell if this is a whole
    // command. Only a known local shortcut can take the shorter path.
    this.pauseBlocks = thinkingBlocks;
    this.prepare = prepare;
    this.start = start;
    this.submit = submit;
    this.late = [];
    this.reset();
  }
  // `complete` says whether these words are a whole built-in command. It must
  // not act on them.
  useLocalTranscription(recognize, onPartial, complete = () => false) {
    this.pauseBlocks = 13;
    // Send a whole sentence early and hold its actions (fix 11, step B).
    this.early = process.env.OPENSKY_EARLY_TURN !== "0";
    this.recognize = recognize;
    this.onPartial = onPartial;
    this.complete = complete;
  }
  discardTranscript() {
    this.pending?.controller.abort();
    this.pending = null;
  }
  discardPartial() {
    if (!this.partialRequest) return;
    // Cancelling the response doesn't guarantee the server stopped working.
    // Give the rest of this utterance to the final transcript.
    this.skipPreviews = true;
    this.partialRequest.controller.abort();
    this.partialRequest = null;
  }
  // Turn what was said so far into text, and note how long that took.
  async read(signal) {
    // Whisper can make up words for a clip that is only the room.
    if (!this.sound) return "";
    const started = performance.now();
    const audio = wave(Buffer.concat(this.parts), this.rate);
    const text = await this.recognize(audio, signal);
    this.took = performance.now() - started;
    return text?.trim();
  }
  // Whether there's time to transcribe words while they're still being said.
  get quick() {
    const every = previewBlocks * 20;
    return !(this.took >= every) && canPreviewSpeech(every);
  }
  startPartial() {
    if (!this.onPartial || this.parts.length < 12) return;
    // The work under way waits for this one, so it's worth the time anywhere.
    if (
      !this.undecided &&
      (this.skipPreviews || this.parts.length > 150 || !this.quick)
    )
      return;
    const controller = new AbortController();
    const request = { controller };
    this.partialRequest = request;
    this.read(controller.signal)
      .then((text) => {
        if (this.partialRequest !== request) return;
        this.heard(text);
        if (text) this.onPartial(text);
      })
      .catch(() => {})
      .finally(() => {
        if (this.partialRequest === request) this.partialRequest = null;
      });
  }
  // The words after the wake word, or "" when they weren't for OSIMO.
  woken(text) {
    if (!this.recognize || !text || !wake.wakeOn()) return text;
    const rest = wake.afterWake(text, { isStop });
    if (rest) return rest;
    this.quiet_ = true;
    return "";
  }
  takeQuiet() {
    const quiet = !!this.quiet_;
    this.quiet_ = false;
    return quiet;
  }
  async transcript(audio, signal, pending) {
    return this.woken(await this.heardText(audio, signal, pending));
  }
  async heardText(audio, signal, pending) {
    if (signal.aborted) {
      pending?.controller.abort(signal.reason);
      signal.throwIfAborted();
    }
    if (pending) {
      // A voice trial owns its own signal. Once end() hands off the clip,
      // reset() can no longer stop that local request.
      const caller = signal === pending.controller.signal ? null : signal;
      const cancel = () => pending.controller.abort(signal.reason);
      caller?.addEventListener("abort", cancel, { once: true });
      let text;
      try {
        text = await pending.result;
      } finally {
        caller?.removeEventListener("abort", cancel);
      }
      signal.throwIfAborted();
      const { error, last } = pending;
      // A timed-out clip already used the full Whisper budget. Other failures
      // get one more try.
      if (error && (last || error.cause?.name === "TimeoutError")) throw error;
      if (text || last) return text;
    }
    return this.recognize(audio, signal);
  }
  // Turn what was said so far into text, on this computer only.
  hear(last) {
    const controller = new AbortController();
    const pending = { controller, last };
    this.pending = pending;
    pending.result = this.read(controller.signal)
      .then(
        (text) => (pending.text = text),
        (error) => (pending.error = error),
      )
      .then(() => {
        pending.settled = true;
        if (this.pending === pending) {
          this.heard(pending.text);
          this.decide();
        }
        const clip = this.late.find((late) => late.pending === pending);
        if (clip) this.arrive(clip);
        return pending.text;
      });
  }
  // A sound during a request could be a door or a new instruction. The work
  // goes on until there are words, but no new step starts before that.
  get unclear() {
    return this.undecided || this.late.some(({ wordless }) => !wordless);
  }
  get undecided() {
    return this.held && !this.wordless;
  }
  heard(text) {
    if (!this.held) return;
    // Noise can't stop the work under way, even if Whisper heard words in it.
    this.wordless =
      !text ||
      !this.speaking ||
      (!!this.recognize && !wake.calls(text) && !isStop(text));
    if (!text) return;
    this.held = false;
    this.interject();
  }
  // The new instruction takes over. start() forgets every clip, and the person
  // may still be speaking.
  interject() {
    const { ...clip } = this;
    this.pending = this.partialRequest = null;
    this.late = [];
    this.start();
    for (const name of clipState) this[name] = clip[name];
  }
  // A clip that ended before it was turned into text. If that failed, nobody
  // knows what was said. It could have been “stop”.
  arrive(clip) {
    this.late = this.late.filter((late) => late !== clip);
    if (!clip.pending.text && !clip.pending.error) return;
    this.interject();
    this.submit(clip.audio, clip.pending);
  }
  // The shortest pause is over. A whole command ends the request. Anything
  // else gives the speaker time to go on.
  decide() {
    if (this.quiet < this.pauseBlocks || this.loud) return;
    const { pending } = this;
    if (!pending) return this.hear(true);
    if (!pending.settled || pending.stale) return;
    const { text, error, last } = pending;
    if (text) {
      if (this.complete(text)) this.end();
      else if (
        this.early &&
        !this.held &&
        this.quiet >= earlyBlocks &&
        wake.calls(text) &&
        wholeSentence(require("./wake").stripName(text))
      )
        this.endEarly();
    } else if (last || error?.cause?.name === "TimeoutError") this.end();
    else this.hear(true);
  }
  // Whether this clip had enough voice in it to be somebody talking.
  get speaking() {
    return (this.voiced ?? voicedBlocks) >= voicedBlocks;
  }
  end() {
    if (this.pending?.stale) this.discardTranscript();
    // Only noise: a fan, typing, a door, music. Drop it quietly and keep
    // listening, so it never becomes a request (fix for noisy rooms).
    if (!this.speaking && !this.held && this.voiced !== undefined) {
      this.clear();
      this.ignored = (this.ignored ?? 0) + 1;
      return;
    }
    const { held, wordless } = this;
    if (held && !this.pending) this.hear(true);
    // The submitted turn now owns cancellation of the local request.
    const { pending } = this;
    this.pending = null;
    const audio = wave(Buffer.concat(this.parts), this.rate);
    if (pending) pending.brief = this.sound < briefBlocks;
    this.clear();
    if (held) {
      const clip = { audio, pending, wordless };
      this.late.push(clip);
      if (pending.settled) this.arrive(clip);
      return;
    }
    // Local transcription may still be running and may never need a picture.
    // Leave Stop in reach until the request actually asks for the screen.
    if (!this.recognize) this.prepare?.();
    this.submit(audio, pending);
  }
  // Fix 11, step B: send the sentence now, but keep every click and key
  // behind actionsReady() until the person stayed quiet a moment longer. If
  // they go on talking, the early request is cancelled and the words so far
  // stay at the start of the same clip, so nothing happens twice.
  endEarly() {
    // Noise is dropped by end() and never gets this far.
    if (!this.speaking) return;
    const gate = { quiet: 0, loud: 0, parts: [] };
    gate.promise = new Promise((open, shut) =>
      Object.assign(gate, { open, shut }),
    );
    gate.promise.catch(() => {});
    gate.clip = { parts: this.parts, sound: this.sound, voiced: this.voiced };
    this.end();
    this.gate = gate;
  }
  // Undefined when nothing waits. A rejection means the person kept talking.
  actionsReady() {
    return this.gate?.promise;
  }
  // One 20 ms block while an early request waits. True if it was used.
  gated(data, loud) {
    const { gate } = this;
    if (!gate) return false;
    gate.parts.push(data);
    gate.loud = loud ? gate.loud + 1 : 0;
    if (!loud) gate.quiet++;
    if (gate.loud >= onsetBlocks) {
      this.gate = null;
      gate.shut(Error("The person kept talking"));
      // The early request ends here. Carry on with one clip.
      this.start();
      this.clear();
      this.parts = [...gate.clip.parts, ...gate.parts];
      this.sound = gate.clip.sound + gate.loud;
      this.voiced = gate.clip.voiced;
      this.loud = gate.loud;
      this.active = true;
      this.limit = this.room.limit;
      return true;
    }
    // Clicks and keys wait for the same pause as before (1.2 s), so a pause
    // for thought never splits a request. Only the picture and the AI's
    // thinking start early.
    if (gate.quiet >= thinkingBlocks - earlyBlocks) {
      this.gate = null;
      gate.open();
      return true;
    }
    return true;
  }
  reset() {
    if (this.gate) {
      const { gate } = this;
      this.gate = null;
      gate.shut(Error("Cancelled"));
    }
    this.clear();
    for (const { pending } of this.late) pending.controller.abort();
    this.late = [];
  }
  clear() {
    this.discardTranscript();
    this.discardPartial();
    this.held = this.wordless = false;
    this.partialBlocks = 0;
    this.sound = 0;
    this.voiced = undefined;
    this.skipPreviews = false;
    this.attempts = 0;
    this.parts = [];
    this.loud = 0;
    this.quiet = 0;
    this.active = false;
  }
  // The noise of a room starts a clip before anyone knows that it's the room.
  // Then keep only what stands out from it, and a moment before that. Twice the
  // level of the room is enough here, so that a soft first word stays.
  settle() {
    this.limit = this.room.limit;
    const clear = this.parts.map((data) => power(data) > this.room.floor * 4);
    const first = clear.findIndex((loud, i) => loud && clear[i + 1]);
    this.parts = this.parts.slice(first < 0 ? -14 : Math.max(0, first - 14));
    this.sound = first < 0 ? 0 : clear.filter(Boolean).length;
  }
  push(bytes) {
    const data = Buffer.from(bytes);
    if (data.length !== this.rate / 25) return;
    const loud = this.room.loud(data, !this.active && !!this.recognize);
    if (this.gated(data, loud)) return;
    this.parts.push(data);
    if (!this.active) {
      if (this.parts.length > 14) this.parts.shift();
      this.loud = loud ? this.loud + 1 : 0;
      if (this.loud >= onsetBlocks) {
        const prefix = this.parts;
        // The work can end while its last interruption is still being read.
        this.held =
          !!this.recognize && (this.working() || this.late.length > 0);
        if (!this.held) this.start();
        this.parts = prefix;
        this.active = true;
        this.partialBlocks = 0;
        this.sound = onsetBlocks;
        this.voiced = prefix.filter((block) =>
          voicedBlock(block, power(block) > this.room.limit),
        ).length;
        this.limit = this.room.limit;
      }
    } else {
      if (this.room.limit > 2 * this.limit) this.settle();
      this.loud = loud ? this.loud + 1 : 0;
      if (loud) this.sound++;
      if (voicedBlock(data, loud)) this.voiced = (this.voiced ?? 0) + 1;
      const limit = this.recognize ? thinkingBlocks : this.pauseBlocks;
      // Ignore brief noises in the middle of a pause. Near the end there
      // isn't time to distinguish a noise from the start of the next word,
      // so give the speaker the full pause again.
      const talking =
        loud &&
        (this.quiet < this.pauseBlocks ||
          this.loud >= onsetBlocks ||
          this.quiet >= limit - onsetBlocks);
      if (talking) this.discardTranscript();
      else if (loud && this.pending) this.pending.stale = true;
      if (!loud && !this.undecided) this.discardPartial();
      if (talking && !this.partialRequest) {
        this.partialBlocks++;
        // Find out sooner whether to stop the work under way.
        const enough = this.undecided && this.quick ? 8 : previewBlocks;
        if (this.partialBlocks >= enough) {
          this.partialBlocks = 0;
          this.startPartial();
        }
      }
      this.quiet = talking ? 0 : this.quiet + 1;
      // Only Whisper can start early. Keep every action, screenshot and remote
      // request behind the end of speech. Limit repeat work on the local
      // server during longer dictation.
      if (
        this.recognize &&
        this.quiet === this.pauseBlocks - 7 &&
        this.parts.length <= 150 &&
        this.attempts < (this.took > slow ? 1 : 2)
      ) {
        this.attempts++;
        this.hear(false);
      }
      if ((!loud && this.quiet >= limit) || this.parts.length >= 1500)
        this.end();
      else if (this.recognize) this.decide();
    }
  }
}
module.exports = { Speech, wave, isLoud, noTranscript, crossings };
