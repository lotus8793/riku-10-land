"use strict";

// 効果音の土台。AudioContext は 1つだけ作って使い回す（音のたびに作ると、
// ブラウザの上限に達して音が出なくなる）。iPad / iPhone の Safari では、さいしょの
// タップの中で resume しないと音が出ないので、unlock() をタップ時に呼ぶ。
((root) => {
  // C5, E5, G5, C6, E6, G6, C7 — コンボ5ごとに1音ずつ豪華に
  const LADDER = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093];

  // 「なぞが とけた！」ジングル（オリジナル。既存のゲーム音楽のメロディは なぞらない）。ファミコンふうの 矩形波。
  // 1) ふしぎな でだし：調の はっきりしない 全音音階で ゆっくり くだる（ド ラ♯ ソ♯ ファ♯ ミ）。
  //    音を 少し のこして かさね、2つの音を ほんの少し ずらして ゆらし、ビブラートと 短い こだまを かける。
  // 2) そこから 16分音符くらいの はやさで レの長和音へ かけあがる（ファ♯ ラ レ）。
  // 3) レ・ファ♯・ラ の和音で きっぱり きまって、さいごに 高い きらきら。約1.5秒。
  const MYSTERY_STEP = 0.12;
  const MYSTERY = [1046.5, 932.33, 830.61, 739.99, 659.25]; // C6 A#5 G#5 F#5 E5（全音音階）
  const RISE_STEP = 0.065;
  const RISE = [739.99, 880, 1174.66]; // F#5 A5 D6（レの長和音を のぼる）
  const SOLVED_CHORD = [1174.66, 1479.98, 1760]; // D6 F#6 A6
  const SOLVED_SPARKLE = [2349.32, 2959.96]; // D7 F#7

  function tonePlan(kind, combo = 0) {
    const tier = Math.min(Math.floor(combo / 5), LADDER.length - 3);
    return kind === "good"
      ? LADDER.slice(0, 3 + tier)
      : kind === "sticker"
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : kind === "shiny"
          ? [659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093]
          : kind === "flee"
            ? [392, 293.66]
            : kind === "click"
              ? [987.77]
              : kind === "step"
                ? [659.25, 783.99, 1046.5]
                : kind === "flash"
                  ? [1318.5] // かみなりジムでブロックが出た合図
                  : [330, 220];
  }

  // ジングルの音符（start は秒、dur は鳴っている長さ、role は どの ぶぶんか）。
  // layers は かさねる音の ずれ（セント）、vibrato は ゆれ、echo は こだま
  function solvedPlan() {
    const notes = MYSTERY.map((freq, i) => ({
      role: "mystery", freq, start: i * MYSTERY_STEP, dur: .34, type: "square", peak: .05,
      layers: [-9, 9], vibrato: { rate: 5.5, depth: .012 }, echo: true
    }));
    const riseAt = MYSTERY.length * MYSTERY_STEP;
    RISE.forEach((freq, i) => notes.push({ role: "rise", freq, start: riseAt + i * RISE_STEP, dur: .065, type: "square", peak: .07 }));
    const chordAt = riseAt + RISE.length * RISE_STEP;
    SOLVED_CHORD.forEach((freq) => notes.push({ role: "chord", freq, start: chordAt, dur: .7, type: "square", peak: .045 }));
    SOLVED_SPARKLE.forEach((freq, i) => notes.push({ role: "sparkle", freq, start: chordAt + .08 + i * .07, dur: .4, type: "sine", peak: .045 }));
    return notes;
  }

  function createSoundEngine(win) {
    let ctx = null;
    let bus = null;
    let echo = null;
    let busyUntil = 0; // ジングルが鳴っている あいだは、ほかの正解音を かさねない

    function context() {
      const AudioContextClass = win.AudioContext || win.webkitAudioContext;
      if (!AudioContextClass) return null;
      if (!ctx || ctx.state === "closed") {
        try {
          ctx = new AudioContextClass();
        } catch {
          ctx = null;
          return null;
        }
        // 音が かさなっても われないように、ひとつの出口（コンプレッサー）に まとめる
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -12;
        comp.ratio.value = 4;
        comp.connect(ctx.destination);
        bus = ctx.createGain();
        bus.gain.value = 1;
        bus.connect(comp);
        // 短い こだま（ふしぎな でだし だけに かける）
        echo = ctx.createDelay(1);
        echo.delayTime.value = .13;
        const feedback = ctx.createGain();
        feedback.gain.value = .38;
        const wet = ctx.createGain();
        wet.gain.value = .45;
        echo.connect(feedback);
        feedback.connect(echo);
        echo.connect(wet);
        wet.connect(bus);
      }
      if (ctx.state === "suspended" || ctx.state === "interrupted") {
        const resumed = ctx.resume?.();
        if (resumed?.catch) resumed.catch(() => {});
      }
      return ctx;
    }

    function note(audio, { freq, start, dur, type, peak, layers = [0], vibrato = null, echo: withEcho = false }) {
      const gain = audio.createGain();
      gain.connect(bus);
      if (withEcho && echo) gain.connect(echo);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + Math.min(.02, dur / 4));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      let wobble = null;
      if (vibrato) {
        const lfo = audio.createOscillator();
        lfo.type = "sine";
        lfo.frequency.value = vibrato.rate;
        wobble = audio.createGain();
        wobble.gain.value = freq * vibrato.depth;
        lfo.connect(wobble);
        lfo.start(start);
        lfo.stop(start + dur + .02);
      }
      // 2つの音を ほんの少し ずらして かさねると、うなりで ゆれて きこえる
      for (const cents of layers) {
        const osc = audio.createOscillator();
        osc.type = type;
        osc.frequency.value = freq;
        if (cents && osc.detune) osc.detune.value = cents;
        if (wobble) wobble.connect(osc.frequency);
        osc.connect(gain);
        osc.start(start);
        osc.stop(start + dur + .02);
      }
    }

    function playTone(kind, combo = 0) {
      const audio = context();
      if (!audio) return;
      // ジングルの さいちゅうの 正解音は、ジングルが かわりに なるので かさねない
      if (kind === "good" && audio.currentTime < busyUntil) return;
      const base = audio.currentTime;
      tonePlan(kind, combo).forEach((freq, index) => {
        note(audio, { freq, start: base + index * 0.09, dur: .22, type: kind === "try" ? "sawtooth" : "triangle", peak: kind === "try" ? 0.12 : 0.16 });
      });
    }

    // なぞが とけた！ ジングル。delay 秒 あとに鳴らす（ほかの音の あとに つなげるとき）
    function playSolved(delay = 0) {
      const audio = context();
      if (!audio) return 0;
      const base = audio.currentTime + delay;
      const plan = solvedPlan();
      plan.forEach((n) => note(audio, { ...n, start: base + n.start }));
      const length = Math.max(...plan.map((n) => n.start + n.dur));
      busyUntil = base + length;
      return length;
    }

    // レジの「じゃららん」のあとに、余韻の長い「チーン」を鳴らす。
    function playCashRegister() {
      const audio = context();
      if (!audio) return;
      const start = audio.currentTime;
      [659.25, 783.99, 987.77, 1318.5].forEach((freq, index) => {
        note(audio, { freq, start: start + index * 0.075, dur: .14, type: index % 2 === 0 ? "triangle" : "square", peak: .11 });
      });
      [1760, 2637].forEach((freq, index) => {
        note(audio, { freq, start: start + .42, dur: .95, type: "sine", peak: index === 0 ? .22 : .08 });
      });
    }

    // さいしょの タップで 音を 出せるように する（iOS Safari）。無音を 1かい ならして ひらく
    function unlock() {
      const audio = context();
      if (!audio) return false;
      try {
        const buffer = audio.createBuffer(1, 1, 22050);
        const source = audio.createBufferSource();
        source.buffer = buffer;
        source.connect(audio.destination);
        source.start(0);
      } catch {}
      return audio.state === "running";
    }

    return { context, playTone, playSolved, playCashRegister, unlock };
  }

  const api = { createSoundEngine, tonePlan, solvedPlan, LADDER };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SoundEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
