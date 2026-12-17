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
    createGain() { return { gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    createOscillator() {
      const osc = { type: "", frequency: { value: 0 }, connect() {}, stop() {}, start: (at) => log.notes.push({ freq: osc.frequency.value, at, type: osc.type }) };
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

test("the solved jingle runs up an arpeggio and lands on a bright major chord within 1-2 seconds", () => {
  const plan = solvedPlan();
  const run = plan.filter((n) => n.dur < .3);
  const chord = plan.filter((n) => n.dur >= .3 && n.type === "triangle");
  assert(run.length >= 5);
  run.forEach((n, i) => { if (i) { assert(n.freq > run[i - 1].freq); assert(n.start > run[i - 1].start); } });
  assert(chord.every((n) => n.start > run[run.length - 1].start));
  const [root, third, fifth] = chord.map((n) => n.freq).sort((a, b) => a - b);
  assert(Math.abs(third / root - 5 / 4) < .01 && Math.abs(fifth / root - 3 / 2) < .01, "major triad");
  assert(chord[0].freq >= run[run.length - 1].freq, "ends at the top");
  const length = Math.max(...plan.map((n) => n.start + n.dur));
  assert(length >= 1 && length <= 2, `length ${length}`);
  const { win } = fakeWindow();
  assert.equal(createSoundEngine(win).playSolved(), length);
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
