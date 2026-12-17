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

const semitones = (a, b) => Math.round(12 * Math.log2(b / a));

test("the solved jingle goes down (mysterious diminished steps), then up, and lands on a bright major chord within 1-2 seconds", () => {
  const plan = solvedPlan();
  const melody = plan.filter((n) => n.dur < .3);
  const chord = plan.filter((n) => n.dur >= .3 && n.type === "square");
  const freqs = melody.map((n) => n.freq);
  // いちど さがって、それから あがる
  const low = freqs.indexOf(Math.min(...freqs));
  assert(low > 0 && low < freqs.length - 1);
  freqs.forEach((f, i) => { if (i && i <= low) assert(f < freqs[i - 1]); if (i > low) assert(f > freqs[i - 1]); });
  assert(freqs[freqs.length - 1] > freqs[0], "ends higher than it starts");
  // くだりは 減七の和音（3はんおんずつ）で ふしぎな ひびき
  for (let i = 1; i <= low; i += 1) assert.equal(semitones(freqs[i - 1], freqs[i]), -3);
  // ファミコンふうの 矩形波・16分音符くらいの はやさ
  assert(melody.every((n) => n.type === "square"));
  melody.forEach((n, i) => { if (i) assert(n.start - melody[i - 1].start <= .1); });
  // さいごは 長和音（ね・3ど・5ど）で、メロディの さいごの音が ね
  const [root, third, fifth] = chord.map((n) => n.freq).sort((a, b) => a - b);
  assert.equal(semitones(root, third), 4);
  assert.equal(semitones(root, fifth), 7);
  assert.equal(root, freqs[freqs.length - 1]);
  assert(chord.every((n) => n.start > melody[melody.length - 1].start));
  assert(plan.some((n) => n.type === "sine" && n.freq > fifth), "short sparkle on top");
  const length = Math.max(...plan.map((n) => n.start + n.dur));
  assert(length >= 1 && length <= 2, `length ${length}`);
  const { win } = fakeWindow();
  assert.equal(createSoundEngine(win).playSolved(), length);
});

test("the jingle does not trace a well-known game's secret-found melody", () => {
  // よく知られた「なぞを といた」音の 音程の ならび（半音）。2つ続けて おなじ うごきに ならないこと
  const reference = [-1, -3, -6, -1, 8, 4, 4];
  const freqs = solvedPlan().filter((n) => n.dur < .3).map((n) => n.freq);
  const mine = freqs.slice(1).map((f, i) => semitones(freqs[i], f));
  for (let i = 0; i + 1 < mine.length; i += 1) {
    for (let j = 0; j + 1 < reference.length; j += 1) {
      assert(!(mine[i] === reference[j] && mine[i + 1] === reference[j + 1]), `${mine} vs reference at ${i}/${j}`);
    }
  }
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
