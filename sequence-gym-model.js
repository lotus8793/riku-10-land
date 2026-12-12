"use strict";

// 数列ジム：すうじや かたちが ある じゅんばんで ならんでいる。あいている ところを うめる。
// しちだ教材のプリント（2 1 3 1 4 1 5 1 6 / ↑↓→←… / 10 1 8 1 6 1 4 1 2）を出発点に、
// レベル1〜5へ少しずつ「きまり」の種類を広げる。
((root) => {
  const GLYPH = Object.freeze({ up: "↑", down: "↓", right: "→", left: "←", circle: "○", triangle: "△", diamond: "◇", star: "☆", heart: "♡", dot: "●" });
  const ARROWS = Object.freeze(["up", "down", "right", "left"]);
  // □ は「あいているところ」と見まちがえるので使わない
  const SHAPES = Object.freeze(["circle", "triangle", "diamond", "star", "heart"]);
  const LEVEL_UP_STREAK = 6;
  const MAX_LEVEL = 5;
  const MIN_CELLS = 6;
  const LEVEL_MAX = Object.freeze({ 1: 20, 2: 20, 3: 50, 4: 50 });

  const HINTS = {
    step: "となりの すうじと くらべて、いくつずつ かわって いるかな？",
    withOne: "1は ほかの すうじの あとに かならず つくよ。1の まえの すうじは いくつずつ かわって いるかな？",
    withSep: "おなじ すうじが 1つおきに でて くるよ。ほかの すうじは どう かわって いるかな？",
    cycle: "こえに だして いって みよう。どこから また おなじに なるかな？",
    tenPairs: "となりどうしの 2つの すうじを たして みよう。",
    staircase: "2つずつ くぎって みよう。",
    twoRules: "1つおきに ゆびで おさえて みよう。2つの ならびが まざって いるよ。",
    growingNum: "おなじ すうじが いくつ ならんで いるか かぞえて みよう。",
    growingDots: "●と ●の あいだの ○を かぞえて みよう。",
    diffUp: "となりとの ちがいを ならべて みよう。ちがいは どう かわって いるかな？"
  };

  /* ---------- 小さな道具 ---------- */
  const pick = (list, random) => list[Math.floor(random() * list.length)];
  const shuffle = (list, random) => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const arith = (start, step, n) => Array.from({ length: n }, (_, i) => start + i * step);
  // lo〜hi に span ぶんの はばが おさまる はじめの数（おさまらなければ null）
  const fitStart = (lo, hi, span, random, multiple = 1) => {
    const first = Math.ceil(lo / multiple);
    const last = Math.floor((hi - span) / multiple);
    return last < first ? null : (first + Math.floor(random() * (last - first + 1))) * multiple;
  };
  const evens = (n) => Array.from({ length: Math.ceil(n / 2) }, (_, i) => i * 2);
  const odds = (n) => Array.from({ length: Math.floor(n / 2) }, (_, i) => i * 2 + 1);
  const interleave = (a, b, n) => Array.from({ length: n }, (_, i) => (i % 2 ? b : a)[Math.floor(i / 2)]);
  const way = (step) => `${Math.abs(step)}ずつ ${step > 0 ? "ふえて" : "へって"}`;
  const str = (list) => list.map(String);

  /* ---------- もんだいの種類 ---------- */
  // make(n, settings, random) は n マスの問題を作る。作れないときは null。
  // check: 空欄を決めても きまりが見つけられるかの条件
  //   cycle  … くりかえしの1回ぶん（period）が どこかで続けて見える
  //   lines  … それぞれの ならび（indices）で、となりどうしが見える（constant なら1つ見えればよい）
  //   prefix … はじめの length マスが見える
  function arithmetic(steps, dirs, multiple = false) {
    return (n, s, random) => {
      const fitting = steps.filter((step) => (n - 1) * step <= s.max);
      if (!fitting.length) return null;
      const step = pick(fitting, random);
      const dir = pick(dirs, random);
      const start = fitStart(0, s.max, (n - 1) * step, random, multiple ? step : 1);
      if (start === null) return null;
      const values = arith(start, step, n);
      if (dir < 0) values.reverse();
      return { values: str(values), input: "number", check: { kind: "lines", lines: [{ indices: values.map((_, i) => i) }] }, explain: `${way(step * dir)} いるよ。`, chips: true, hint: HINTS.step };
    };
  }

  function withSeparator(sepChoices, steps) {
    return (n, s, random) => {
      const sep = pick(sepChoices, random);
      const step = pick(steps, random);
      const dir = pick([1, -1], random);
      const terms = Math.ceil(n / 2);
      // 本体の数が はさむ数と まざらないように、はさむ数より上か下の はんいだけを使う
      const ranges = [[sep + 1, s.max], [0, sep - 1]].filter(([lo, hi]) => hi - lo >= (terms - 1) * step);
      if (!ranges.length) return null;
      const [lo, hi] = sep === 1 ? [2, s.max] : pick(ranges, random);
      const start = fitStart(lo, hi, (terms - 1) * step, random);
      if (start === null) return null;
      const main = arith(start, step, terms);
      if (dir < 0) main.reverse();
      const values = interleave(main, Array(terms).fill(sep), n);
      return {
        values: str(values),
        input: "number",
        check: { kind: "lines", lines: [{ indices: evens(n) }, { indices: odds(n), constant: true }] },
        explain: `${sep}を あいだに はさんで、${way(step * dir)} いるよ。`,
        hint: sep === 1 ? HINTS.withOne : HINTS.withSep
      };
    };
  }

  function cycle(alphabet, patterns, input) {
    return (n, s, random) => {
      const usable = patterns.filter((p) => p.length * 2 <= n);
      if (!usable.length) return null;
      const pattern = pick(usable, random);
      const letters = [...new Set(pattern)];
      const chosen = shuffle(alphabet, random).slice(0, letters.length);
      const unit = [...pattern].map((ch) => chosen[letters.indexOf(ch)]);
      const values = Array.from({ length: n }, (_, i) => unit[i % unit.length]);
      const say = unit.map((v) => GLYPH[v] || v).join(" ");
      return { values: str(values), input, choices: input === "pick" ? [...alphabet] : undefined, check: { kind: "cycle", period: unit.length }, explain: `「${say}」の くりかえし だよ。`, hint: HINTS.cycle };
    };
  }

  // 2つの ならびが 1つおきに まざる（a が先）
  function twoLines(n, a, b, explain, hint) {
    return { values: str(interleave(a, b, n)), input: "number", check: { kind: "lines", lines: [{ indices: evens(n) }, { indices: odds(n) }] }, explain, hint };
  }

  const TYPES = [
    { id: "up1", level: 1, label: "1ずつ ふえる（3 4 5 6 …）", make: arithmetic([1], [1]) },
    { id: "shapesAB", level: 1, label: "かたちの くりかえし（○△○△ …）", make: cycle(SHAPES, ["AB", "ABC"], "pick") },
    { id: "arrowsShort", level: 1, label: "やじるし 2〜3こ の くりかえし", make: cycle(ARROWS, ["AB", "ABC"], "pick") },

    { id: "down1", level: 2, label: "1ずつ へる（9 8 7 6 …）", make: arithmetic([1], [-1]) },
    { id: "withOne1", level: 2, label: "1を はさむ（2 1 3 1 4 …）", make: withSeparator([1], [1]) },
    { id: "arrows4", level: 2, label: "やじるし 4こ の くりかえし（↑↓→← …）", make: cycle(ARROWS, ["ABCD"], "pick") },
    { id: "shapesAAB", level: 2, label: "かたち ○○△ の くりかえし", make: cycle(SHAPES, ["AAB", "ABB", "ABA"], "pick") },
    { id: "numCycle", level: 2, label: "すうじの くりかえし（1 2 3 1 2 3 …）", make: cycle(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"], ["AB", "ABC", "ABCD"], "number") },

    { id: "step2", level: 3, label: "2ずつ ふえる・へる", make: arithmetic([2], [1, -1]) },
    { id: "withOne2", level: 3, label: "1を はさむ・2ずつ（10 1 8 1 6 …）", make: withSeparator([1], [2]) },
    { id: "shapesAABB", level: 3, label: "かたち ○○△△ の くりかえし", make: cycle(SHAPES, ["AABB", "ABCC", "AABC"], "pick") },
    { id: "arrowsMix", level: 3, label: "やじるし ↑↑↓ の くりかえし", make: cycle(ARROWS, ["AAB", "ABB", "AABB"], "pick") },
    { id: "step5_10", level: 3, label: "5ずつ・10ずつ", make: arithmetic([5, 10], [1, -1], true) },

    { id: "withSep", level: 4, label: "ほかの数を はさむ（5 0 6 0 7 …）", make: withSeparator([0, 2, 3, 5, 9], [1, 2]) },
    {
      id: "tenPairs", level: 4, label: "あわせて10（1 9 2 8 3 7 …）",
      make: (n, s, random) => {
        const terms = Math.ceil(n / 2);
        const dir = pick([1, -1], random);
        const start = dir > 0 ? fitStart(0, 10, terms - 1, random) : 10 - fitStart(0, 10, terms - 1, random);
        const a = arith(start, dir, terms);
        return twoLines(n, a, a.map((v) => 10 - v), "となりどうしを たすと 10 に なるよ。", HINTS.tenPairs);
      }
    },
    {
      id: "staircase", level: 4, label: "かいだん（1 2 2 3 3 4 …）",
      make: (n, s, random) => {
        const terms = Math.ceil(n / 2);
        const start = fitStart(0, s.max, terms, random);
        if (start === null) return null;
        const a = arith(start, 1, terms);
        return twoLines(n, a, a.map((v) => v + 1), `2つずつの くみ（${a[0]} ${a[0] + 1}、${a[1]} ${a[1] + 1}…）が 1つずつ ずれて いるよ。`, HINTS.staircase);
      }
    },
    {
      id: "growingNum", level: 4, label: "ふえる くりかえし（1 2 2 3 3 3 …）",
      make: (n) => {
        const values = [];
        for (let k = 1; values.length < n; k += 1) for (let j = 0; j < k && values.length < n; j += 1) values.push(k);
        return { values: str(values), input: "number", check: { kind: "prefix", length: 4 }, explain: "1が 1こ、2が 2こ、3が 3こ… と ふえて いるよ。", hint: HINTS.growingNum };
      }
    },
    {
      id: "twoRules", level: 4, label: "2つの きまり（1 10 2 20 3 30 …）",
      make: (n, s, random) => {
        const terms = Math.ceil(n / 2);
        const big = pick([5, 10], random);
        if (big * Math.floor(n / 2) > s.max) return null;
        const startA = fitStart(1, Math.min(9, s.max), terms - 1, random);
        if (startA === null) return null;
        return twoLines(n, arith(startA, 1, terms), arith(big, big, terms), `1つおきに 見ると、1ずつ ふえる かずと、${big}ずつ ふえる かずが まざって いるよ。`, HINTS.twoRules);
      }
    },

    {
      id: "growingDots", level: 5, label: "●と ふえる○（● ○ ● ○ ○ …）",
      make: (n) => {
        const values = [];
        for (let k = 1; values.length < n; k += 1) {
          values.push("dot");
          for (let j = 0; j < k && values.length < n; j += 1) values.push("circle");
        }
        return { values, input: "pick", choices: ["dot", "circle"], check: { kind: "prefix", length: 5 }, explain: "●の あとの ○が 1こ、2こ、3こ… と ふえて いるよ。", hint: HINTS.growingDots };
      }
    },
    {
      id: "diffUp", level: 5, label: "ふえかたが ふえる（1 2 4 7 11 …）",
      make: (n, s, random) => {
        if (n < 7) return null;
        const span = (n - 1) * n / 2;
        const start = fitStart(1, s.max, span, random);
        if (start === null) return null;
        const values = Array.from({ length: n }, (_, i) => start + i * (i + 1) / 2);
        return { values: str(values), input: "number", check: { kind: "prefix", length: 4 }, explain: "ふえかたが +1、+2、+3… と 1つずつ 大きく なって いるよ。", chips: true, hint: HINTS.diffUp };
      }
    },
    { id: "step3", level: 5, label: "3ずつ ふえる・へる", make: arithmetic([3], [1, -1]) },
    {
      id: "twoRulesHard", level: 5, label: "2つの きまり・ふえると へる（2 9 4 8 6 7 …）",
      make: (n, s, random) => {
        const termsA = Math.ceil(n / 2);
        const termsB = Math.floor(n / 2);
        const stepA = pick([1, 2, 3], random);
        const stepB = pick([1, 2], random);
        const a0 = fitStart(0, s.max, (termsA - 1) * stepA, random);
        const bLow = fitStart(0, s.max, (termsB - 1) * stepB, random);
        if (a0 === null || bLow === null) return null;
        const a = arith(a0, stepA, termsA);
        const b = arith(bLow, stepB, termsB).reverse();
        return twoLines(n, a, b, `1つおきに 見ると、${way(stepA)} いる かずと、${way(-stepB)} いる かずが まざって いるよ。`, HINTS.twoRules);
      }
    }
  ].map((type) => Object.freeze(type));
  const TYPE_IDS = TYPES.map((t) => t.id);
  const byId = Object.fromEntries(TYPES.map((t) => [t.id, t]));

  /* ---------- 設定 ---------- */
  const DEFAULTS = Object.freeze({ mode: "auto", types: Object.freeze([...TYPE_IDS]), cells: 9, blanks: 2, max: 50 });
  const isInt = (n) => n !== "" && n !== null && n !== undefined && Number.isInteger(Number(n));
  const clamp = (n, min, max, fallback) => isInt(n) ? Math.max(min, Math.min(max, Number(n))) : fallback;
  const pickIds = (raw) => {
    const list = Array.isArray(raw) ? raw.map(String) : [];
    return TYPE_IDS.filter((id) => list.includes(id));
  };

  // その設定で その種類の問題が作れるか（いちばん小さい はじめの数で ためす）
  const available = (id, settings) => generate(id, settings, () => 0) !== null;

  function normalize(raw = {}) {
    if (!raw || typeof raw !== "object") raw = {};
    const settings = {
      mode: raw.mode === "manual" ? "manual" : "auto",
      types: pickIds(raw.types),
      cells: clamp(raw.cells, MIN_CELLS, 10, DEFAULTS.cells),
      blanks: clamp(raw.blanks, 1, 3, DEFAULTS.blanks),
      max: clamp(raw.max, 10, 99, DEFAULTS.max)
    };
    if (!settings.types.length) settings.types = [...TYPE_IDS];
    return settings;
  }

  function validate(raw) {
    for (const [key, min, max, label] of [["cells", MIN_CELLS, 10, "ならべるマスの数"], ["blanks", 1, 3, "あいているところ"], ["max", 10, 99, "いちばん大きい数"]]) {
      if (!isInt(raw[key]) || Number(raw[key]) < min || Number(raw[key]) > max) return `${label}は${min}〜${max}の整数で入力してください。`;
    }
    if (!["auto", "manual"].includes(raw.mode)) return "出題のしかたを選んでください。";
    if (raw.mode === "manual") {
      const ids = pickIds(raw.types);
      if (!ids.length) return "もんだいの種類を1つ以上えらんでください。";
      const settings = normalize(raw);
      const missing = ids.filter((id) => !available(id, settings));
      if (missing.length === ids.length) return "いちばん大きい数が小さすぎて、えらんだ問題が作れません。";
    }
    return "";
  }

  /* ---------- 出題 ---------- */
  function generate(id, raw, random = Math.random) {
    const settings = normalize(raw);
    const type = byId[id];
    if (!type) return null;
    // はじめの レベルでは 大きな数を出さない（プリントと同じくらいの数から）
    if (LEVEL_MAX[type.level]) settings.max = Math.min(settings.max, LEVEL_MAX[type.level]);
    // 数が大きくなりすぎるときは、マスを へらして（6マスまで）おさめる
    for (let n = settings.cells; n >= MIN_CELLS; n -= 1) {
      const made = type.make(n, settings, random);
      if (made) return { type: id, level: type.level, ...made };
    }
    return null;
  }

  function solvable(question, blanks) {
    const hidden = new Set(blanks);
    const shown = (i) => i >= 0 && i < question.values.length && !hidden.has(i);
    const check = question.check;
    if (check.kind === "cycle") {
      let run = 0;
      for (let i = 0; i < question.values.length; i += 1) {
        run = shown(i) ? run + 1 : 0;
        if (run >= check.period) return true;
      }
      return false;
    }
    if (check.kind === "prefix") {
      for (let i = 0; i < check.length; i += 1) if (!shown(i)) return false;
      return true;
    }
    return check.lines.every((line) => {
      if (line.constant) return line.indices.some(shown);
      return line.indices.some((index, k) => k + 1 < line.indices.length && shown(index) && shown(line.indices[k + 1]));
    });
  }

  function placeBlanks(question, wanted, random) {
    const n = question.values.length;
    for (let count = Math.min(wanted, n - 3); count >= 1; count -= 1) {
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const blanks = shuffle(question.values.map((_, i) => i), random).slice(0, count).sort((a, b) => a - b);
        if (solvable(question, blanks)) return blanks;
      }
      // 乱数が かたよっても止まらないように、うしろから あける
      const tail = Array.from({ length: count }, (_, i) => n - count + i);
      if (solvable(question, tail)) return tail;
    }
    return [n - 1];
  }

  /* ---------- 成長の記録（レベル・種類ごとの成績） ---------- */
  function normalizeProgress(raw) {
    if (!raw || typeof raw !== "object") raw = {};
    const progress = { level: clamp(raw.level, 1, MAX_LEVEL, 1), streak: clamp(raw.streak, 0, 999, 0), types: {} };
    for (const id of TYPE_IDS) {
      const t = raw.types?.[id];
      progress.types[id] = { c: clamp(t?.c, 0, 1e9, 0), w: clamp(t?.w, 0, 1e9, 0), miss: clamp(t?.miss, 0, 3, 0) };
    }
    return progress;
  }

  // 出題する種類の くじびき。いまのレベルを多めに、前のレベルも ふくしゅうで まぜる。
  // まちがえた種類・まだ やったことのない種類は 出やすくする。同じ種類は続けにくくする。
  function typeWeights(settings, progress, lastType = null) {
    const ids = settings.mode === "manual" ? settings.types : TYPE_IDS.filter((id) => byId[id].level <= progress.level);
    const weights = {};
    for (const id of ids) {
      if (!available(id, settings)) continue;
      const stat = progress.types[id];
      let weight = settings.mode === "manual" || byId[id].level === progress.level ? 3 : 1;
      weight += stat.miss * 2;
      if (stat.c + stat.w === 0) weight += 2;
      if (id === lastType) weight *= .25;
      weights[id] = weight;
    }
    if (!Object.keys(weights).length) weights.up1 = 1;
    return weights;
  }

  function createQuestion(raw, progressRaw, random = Math.random, lastType = null) {
    const settings = normalize(raw);
    const progress = normalizeProgress(progressRaw);
    const weights = typeWeights(settings, progress, lastType);
    const ids = Object.keys(weights);
    const total = ids.reduce((sum, id) => sum + weights[id], 0);
    let roll = random() * total;
    let id = ids[ids.length - 1];
    for (const candidate of ids) {
      roll -= weights[candidate];
      if (roll < 0) { id = candidate; break; }
    }
    const question = generate(id, settings, random) || generate("up1", { ...settings, max: 99 }, random);
    question.blanks = placeBlanks(question, settings.blanks, random);
    question.isNew = progress.types[question.type].c + progress.types[question.type].w === 0;
    return question;
  }

  function grade(question, answers) {
    const results = question.blanks.map((index) => ({ index, answer: question.values[index], given: answers[index], correct: answers[index] !== undefined && String(answers[index]) === question.values[index] }));
    return { correct: results.every((r) => r.correct), results };
  }

  // 1問の結果を記録する。ヒントを見て正解したときは、レベルアップの れんぞく には数えない
  function recordResult(progressRaw, settingsRaw, typeId, correct, usedHint) {
    const progress = normalizeProgress(progressRaw);
    const settings = normalize(settingsRaw);
    const stat = progress.types[typeId];
    let levelUp = false;
    if (stat) {
      stat[correct ? "c" : "w"] += 1;
      stat.miss = correct ? Math.max(0, stat.miss - 1) : Math.min(3, stat.miss + 1);
    }
    if (!correct) progress.streak = 0;
    else if (!usedHint) progress.streak += 1;
    if (settings.mode === "auto" && progress.streak >= LEVEL_UP_STREAK && progress.level < MAX_LEVEL) {
      progress.level += 1;
      progress.streak = 0;
      levelUp = true;
    }
    return { progress, levelUp };
  }

  const model = {
    TYPES, TYPE_IDS, GLYPH, ARROWS, SHAPES, DEFAULTS, LEVEL_UP_STREAK, MAX_LEVEL,
    normalize, validate, generate, available, solvable, createQuestion, grade, normalizeProgress, typeWeights, recordResult
  };
  if (typeof module !== "undefined" && module.exports) module.exports = model;
  else root.SequenceGymModel = model;
})(typeof window !== "undefined" ? window : globalThis);
