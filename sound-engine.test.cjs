"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createSoundEngine, solvedPlan, tonePlan } = require("./sound-engine.js");

// テスト用の にせ AudioContext（作られた数と、鳴らした音を 記録する）
function fakeWindow({ state = "running" } = {}) {
  const log = { created: 0, resumed: 0, notes: [], buffers: 0 };
  class FakeContext {
    constructor() { log.created += 1; this.state = state; this.currentTime = 0; this.destination = {}; }
    resume() { log.resumed += 1; this.state = "running"; return Promise.resolve(); }
    createDynamicsCompressor() { return { threshold: {}, ratio: {}, connect() {} }; }
    createDelay() { log.delays = (log.delays || 0) + 1; return { delayTime: { value: 0 }, connect() {} }; }
    createGain() { return { gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    createOscillator() {
      const osc = { type: "", frequency: { value: 0 }, detune: { value: 0 }, connect() {}, stop() {}, start: (at) => log.notes.push({ freq: osc.frequency.value, at, type: osc.type, detune: osc.detune.value }) };
      return osc;
    }
    createBuffer() { log.buffers += 1; return {}; }
    createBufferSource() { return { connect() {}, start() {} }; }
  }
  return { win: { AudioContext: FakeContext }, log };
}

test("one AudioContext is created and reused for every sound", () => {
  const { win, log } = fakeWindow();
  const engine = createSoundEngine(win);
  for (let i = 0; i < 200; i += 1) {
    engine.playTone(["good", "try", "click", "shiny", "sticker"][i % 5], i);
    if (i % 10 === 0) engine.playSolved();
    if (i % 50 === 0) engine.playCashRegister();
  }
  assert.equal(log.created, 1);
  assert(log.notes.length > 500);
});

test("a suspended or interrupted context (iOS Safari) is resumed, and unlock plays a silent buffer", () => {
  for (const state of ["suspended", "interrupted"]) {
    const { win, log } = fakeWindow({ state });
    const engine = createSoundEngine(win);
    assert.equal(engine.unlock(), true);
    assert.equal(log.resumed, 1);
    assert.equal(log.buffers, 1);
    engine.playTone("good");
    assert.equal(log.resumed, 1, "a running context is not resumed again");
  }
});

test("a closed context is replaced, and no AudioContext means silence without errors", () => {
  const { win, log } = fakeWindow();
  const engine = createSoundEngine(win);
  engine.context().state = "closed";
  engine.playTone("good");
  assert.equal(log.created, 2);
  const silent = createSoundEngine({});
  assert.doesNotThrow(() => { silent.playTone("good"); silent.playSolved(); silent.playCashRegister(); silent.unlock(); });
  const broken = createSoundEngine({ AudioContext: class { constructor() { throw new Error("blocked"); } } });
  assert.doesNotThrow(() => broken.playTone("good"));
});

const semitones = (a, b) => Math.round(12 * Math.log2(b / a));

test("the solved jingle is the puzzle-solved melody on a square wave, ending on a held high note", () => {
  const plan = solvedPlan();
  // ソ ファ♯ レ♯ ラ ソ♯ ミ ソ♯ ド（半音での うごき）
  const freqs = plan.map((n) => n.freq);
  assert.deepEqual(freqs.slice(1).map((f, i) => semitones(freqs[i], f)), [-1, -3, -6, -1, 8, 4, 4]);
  assert.equal(semitones(440, freqs[0]), 10, "starts on G5");
  assert(plan.every((n) => n.type === "square"), "Famicom-like square wave");
  // おなじ はやさで ならんで、さいごの ドだけ のばす
  plan.forEach((n, i) => { if (i) assert(Math.abs(n.start - plan[i - 1].start - plan[1].start) < 1e-9); });
  const last = plan[plan.length - 1];
  assert(last.dur > plan[0].dur * 4);
  assert(plan.slice(0, -1).every((n, i) => n.start + n.dur <= plan[i + 1].start + 1e-9), "notes do not smear into each other");
  const length = Math.max(...plan.map((n) => n.start + n.dur));
  assert(length >= 1 && length <= 2, `length ${length}`);
  const { win, log } = fakeWindow();
  assert.equal(createSoundEngine(win).playSolved(), length);
  assert.deepEqual(log.notes.filter((n) => n.type === "square").map((n) => n.freq), freqs);
});

test("the plain correct chime is held back while the jingle plays, other sounds are not", () => {
  const { win, log } = fakeWindow();
  const engine = createSoundEngine(win);
  engine.playSolved();
  const after = log.notes.length;
  engine.playTone("good");
  assert.equal(log.notes.length, after);
  engine.playTone("try");
  assert(log.notes.length > after);
  engine.context().currentTime = 5;
  engine.playTone("good");
  assert.equal(log.notes.length, after + tonePlan("try").length + tonePlan("good").length);
});

test("existing tones keep their notes (combo ladder grows every 5)", () => {
  assert.deepEqual(tonePlan("good", 0), [523.25, 659.25, 783.99]);
  assert.equal(tonePlan("good", 10).length, 5);
  assert.deepEqual(tonePlan("try"), [330, 220]);
});
