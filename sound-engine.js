"use strict";

// 効果音の土台。AudioContext は 1つだけ作って使い回す（音のたびに作ると、
// ブラウザの上限に達して音が出なくなる）。iPad / iPhone の Safari では、さいしょの
// タップの中で resume しないと音が出ないので、unlock() をタップ時に呼ぶ。
((root) => {
  // C5, E5, G5, C6, E6, G6, C7 — コンボ5ごとに1音ずつ豪華に
  const LADDER = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093];

  // 「なぞが とけた！」ジングル：ゼルダの伝説の なぞときの音（任天堂）。
  // 家の中だけで使う 非公開アプリなので、オーナーの希望で そのまま使う（公開・配布するときは さしかえること）。
  // ソ ファ♯ レ♯ ラ ソ♯ ミ ソ♯ ド を ファミコンふうの 矩形波で。さいごの ドを のばす
  const SOLVED_STEP = 0.11;
  const SOLVED_MELODY = [783.99, 739.99, 622.25, 440, 415.3, 659.25, 830.61, 1046.5]; // G5 F#5 D#5 A4 G#4 E5 G#5 C6
  const SOLVED_LAST = 0.75;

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

  // ジングルの音符（start は秒、dur は鳴っている長さ）。layers（ずらして かさねる）・vibrato（ゆれ）は note() の おまけ機能
  function solvedPlan() {
    const last = SOLVED_MELODY.length - 1;
    return SOLVED_MELODY.map((freq, i) => ({
      role: i === last ? "last" : "melody",
      freq,
      start: i * SOLVED_STEP,
      dur: i === last ? SOLVED_LAST : SOLVED_STEP * .95,
      type: "square",
      peak: i === last ? .06 : .055,
      ...(i === last ? { vibrato: { rate: 6, depth: .006 } } : {})
    }));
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

    function note(audio, { freq, start, dur, type, peak, layers = [0], vibrato = null }) {
      const gain = audio.createGain();
      gain.connect(bus);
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
