"use strict";

// 効果音の土台。AudioContext は 1つだけ作って使い回す（音のたびに作ると、
// ブラウザの上限に達して音が出なくなる）。iPad / iPhone の Safari では、さいしょの
// タップの中で resume しないと音が出ないので、unlock() をタップ時に呼ぶ。
((root) => {
  // C5, E5, G5, C6, E6, G6, C7 — コンボ5ごとに1音ずつ豪華に
  const LADDER = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093];

  // 「なぞが とけた！」ジングル（オリジナル。既存のゲーム音楽のメロディは なぞらない）：
  // ファミコンふうの 矩形波で、16分音符くらいの はやい つぶ。
  // ふしぎな 減七の和音で 3度ずつ くだって（ド♯ ラ♯ ソ ミ）、そこから レの長和音へ
  // かけあがり（ファ♯ ラ レ）、レ・ファ♯・ラ の和音で きっぱり きまって、さいごに きらきら。約1.2秒。
  const SOLVED_STEP = 0.07;
  const SOLVED_DOWN = [1108.73, 932.33, 783.99, 659.25]; // C#6 A#5 G5 E5（減七の和音を くだる）
  const SOLVED_UP = [739.99, 880, 1174.66]; // F#5 A5 D6（レの長和音を のぼる）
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

  // ジングルの音符（start は秒、dur は鳴っている長さ）
  function solvedPlan() {
    const melody = [...SOLVED_DOWN, ...SOLVED_UP];
    const notes = melody.map((freq, i) => ({ freq, start: i * SOLVED_STEP, dur: .065, type: "square", peak: .07 }));
    const chordAt = melody.length * SOLVED_STEP;
    SOLVED_CHORD.forEach((freq) => notes.push({ freq, start: chordAt, dur: .75, type: "square", peak: .045 }));
    SOLVED_SPARKLE.forEach((freq, i) => notes.push({ freq, start: chordAt + .08 + i * .07, dur: .4, type: "sine", peak: .045 }));
    return notes;
  }

  function createSoundEngine(win) {
    let ctx = null;
    let bus = null;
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
      }
      if (ctx.state === "suspended" || ctx.state === "interrupted") {
        const resumed = ctx.resume?.();
        if (resumed?.catch) resumed.catch(() => {});
      }
      return ctx;
    }

    function note(audio, { freq, start, dur, type, peak }) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      osc.connect(gain);
      gain.connect(bus);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + Math.min(.02, dur / 4));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.start(start);
      osc.stop(start + dur + .02);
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
