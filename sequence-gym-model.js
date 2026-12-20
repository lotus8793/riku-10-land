"use strict";

// 数列ジム：すうじや かたちが ある じゅんばんで ならんでいる。あいている ところを うめる。
// しちだ教材のプリント（2 1 3 1 4 1 5 1 6 / ↑↓→←… / 10 1 8 1 6 1 4 1 2）を出発点に、
// レベル1〜5へ少しずつ「きまり」の種類を広げる。
((root) => {
  const GLYPH = Object.freeze({ up: "↑", down: "↓", right: "→", left: "←", circle: "○", triangle: "△", diamond: "◇", star: "☆", heart: "♡", dot: "●", cross: "×", ring: "◎" });
  const ARROWS = Object.freeze(["up", "down", "right", "left"]);
  // □ は「あいているところ」と見まちがえるので使わない
  const SHAPES = Object.freeze(["circle", "triangle", "diamond", "star", "heart"]);
  const MARKS = Object.freeze(["circle", "triangle", "diamond", "star", "heart", "dot", "cross", "ring"]);
  // 絵は絵文字で（教材の絵は使わない）
  const THEMES = Object.freeze({
    fruits: Object.freeze(["🍎", "🍌", "🍇", "🍊", "🍓", "🍑"]),
    veggies: Object.freeze(["🥕", "🍆", "🌽", "🥦", "🍅", "🧅"]),
    bugs: Object.freeze(["🐞", "🦋", "🐝", "🐜", "🐛", "🦗"]),
    animals: Object.freeze(["🐶", "🐱", "🐰", "🐻", "🐼", "🐸"])
  });
  const WORD = Object.freeze({
    up: "うえ", down: "した", right: "みぎ", left: "ひだり",
    circle: "まる", triangle: "さんかく", diamond: "ひしがた", star: "ほし", heart: "ハート", dot: "くろまる", cross: "ばつ", ring: "にじゅうまる",
    "🍎": "りんご", "🍌": "バナナ", "🍇": "ぶどう", "🍊": "みかん", "🍓": "いちご", "🍑": "もも",
    "🥕": "にんじん", "🍆": "なす", "🌽": "とうもろこし", "🥦": "ブロッコリー", "🍅": "トマト", "🧅": "たまねぎ",
    "🐞": "てんとうむし", "🦋": "ちょうちょ", "🐝": "はち", "🐜": "あり", "🐛": "いもむし", "🦗": "こおろぎ",
    "🐶": "いぬ", "🐱": "ねこ", "🐰": "うさぎ", "🐻": "くま", "🐼": "パンダ", "🐸": "かえる"
  });
  // 「d3」は ●が3こ の カード
  const dotCount = (v) => /^d\d+$/.test(String(v)) ? Number(String(v).slice(1)) : null;
  const textOf = (v) => GLYPH[v] || (dotCount(v) !== null ? `●${dotCount(v)}こ` : String(v));
  const wordOf = (v) => WORD[v] || (dotCount(v) !== null ? `${dotCount(v)}こ` : String(v));
  const LEVEL_UP_STREAK = 6;
  const MAX_LEVEL = 5;
  const MIN_CELLS = 6;
  const LEVEL_MAX = Object.freeze({ 1: 20, 2: 20, 3: 50, 4: 50 });

  const HINTS = {
    step: "となりの すうじと くらべて、いくつずつ かわって いるかな？",
    withOne: "1は ほかの すうじの あとに かならず つくよ。1の まえの すうじは いくつずつ かわって いるかな？",
    withSep: "おなじ すうじが ひとつおきに でて くるよ。ほかの すうじは どう かわって いるかな？",
    cycle: "こえに だして いって みよう。どこから また おなじに なるかな？",
    tenPairs: "となりどうしの ふたつの すうじを たして みよう。",
    staircase: "ふたつずつ くぎって みよう。",
    twoRules: "ひとつおきに ゆびで おさえて みよう。ふたつの ならびが まざって いるよ。",
    growingNum: "おなじ すうじが いくつ ならんで いるか かぞえて みよう。",
    growingDots: "●と ●の あいだの ○を かぞえて みよう。",
    diffUp: "となりとの ちがいを ならべて みよう。ちがいは どう かわって いるかな？",
    rows: "ひとつの れつずつ、はじめの まとまりが ずっと おなじ じゅんばんで つづいて いるか みてみよう。",
    dots: "●の かずを かぞえて みよう。いくつずつ かわって いるかな？"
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
      return { ...cycleParts(unit, values), input, choices: input === "pick" ? [...alphabet] : undefined };
    };
  }

  const cycleExplain = (unit) => `${unit.map(textOf).join("、")} の じゅんばんで くりかえして いるよ。`;
  function cycleParts(unit, values) {
    return { values: str(values), unit: str(unit), rule: "cycle", check: { kind: "cycle", period: unit.length }, explain: cycleExplain(unit), hint: HINTS.cycle };
  }
  function cycleValues(alphabet, patterns, n, random) {
    const pattern = pick(patterns, random);
    const letters = [...new Set(pattern)];
    const chosen = shuffle(alphabet, random).slice(0, letters.length);
    const unit = [...pattern].map((ch) => chosen[letters.indexOf(ch)]);
    return { unit, values: Array.from({ length: n }, (_, i) => unit[i % unit.length]) };
  }

  /* ---------- 「えらぶ」かたちの問題（ステップワン「系列」の形式を参考に、絵は絵文字で新しく作る） ---------- */
  // きまりに あうか：くりかえしの問題は「2回以上 くりかえして見える まとまり」が あるか、
  // ●の かずの問題は いつも同じ数ずつ かわるか
  function periodOf(values) {
    for (let p = 1; p * 2 <= values.length; p += 1) {
      if (values.every((v, i) => v === values[i % p])) return p;
    }
    return 0;
  }
  function followsRule(question, values) {
    if (question.rule === "arith") {
      const nums = values.map((v) => dotCount(v) ?? Number(v));
      if (nums.some((v) => !Number.isFinite(v))) return false;
      return nums.every((v, i) => i < 2 || v - nums[i - 1] === nums[1] - nums[0]);
    }
    return periodOf(values) > 0;
  }
  const completed = (question, fill) => question.values.map((v, i) => fill[i] ?? v);

  // あいているところ1つに、こたえと「きまりに あわない まちがい」を あわせて count こ ならべる
  function withOptions(question, pool, count, random) {
    const [blank] = question.blanks;
    const answer = question.values[blank];
    const inUnit = shuffle([...new Set(question.values)].filter((v) => v !== answer), random);
    const others = shuffle(pool.filter((v) => v !== answer && !inUnit.includes(v)), random);
    const wrong = [...inUnit, ...others].filter((v) => !followsRule(question, completed(question, { [blank]: v }))).slice(0, count - 1);
    if (wrong.length < count - 1) return null;
    return { ...question, input: "pick", format: "choose", choices: shuffle([answer, ...wrong], random) };
  }

  const alphabetOf = (theme) => theme === "marks" ? MARKS : THEMES[theme];

  function chooseType(themeNames, patterns, n, count) {
    return (_, s, random) => {
      const alphabet = alphabetOf(pick(themeNames, random));
      const { unit, values } = cycleValues(alphabet, patterns, n, random);
      const base = cycleParts(unit, values);
      base.blanks = placeBlanks(base, 1, random);
      return withOptions(base, alphabet, count, random);
    };
  }

  // あいているところ2つ（○と×）。正しい くみあわせを 3つから えらぶ
  function pairType(themeNames, patterns, n) {
    return (_, s, random) => {
      const alphabet = alphabetOf(pick(themeNames, random));
      const { unit, values } = cycleValues(alphabet, patterns, n, random);
      const base = cycleParts(unit, values);
      base.blanks = placeBlanks(base, 2, random);
      if (base.blanks.length !== 2) return null;
      const [b1, b2] = base.blanks;
      const right = [base.values[b1], base.values[b2]];
      const members = [...new Set(base.unit)];
      // いれかえた くみあわせ（○と×が ぎゃく）は かならず まぜる
      const swapped = right[0] !== right[1] ? [[right[1], right[0]]] : [];
      const others = [];
      for (const x of members) for (const y of members) others.push([x, y]);
      const seen = new Set([right.join("|")]);
      const wrong = [];
      for (const pair of [...swapped, ...shuffle(others, random)]) {
        if (seen.has(pair.join("|"))) continue;
        seen.add(pair.join("|"));
        if (!followsRule(base, completed(base, { [b1]: pair[0], [b2]: pair[1] }))) wrong.push(pair);
        if (wrong.length === 2) break;
      }
      if (wrong.length < 2) return null;
      return { ...base, input: "pair", format: "pair", choices: shuffle([right, ...wrong], random), labels: { [b1]: "○", [b2]: "×" } };
    };
  }

  // いくつかの れつから、やくそくどおりの れつを えらぶ（pick）／ れつごとに ○× を つける（judge）
  function rowsType(rowMode, count, patterns, n) {
    return (_, s, random) => {
      let oks;
      if (rowMode === "pick") {
        const right = Math.floor(random() * count);
        oks = Array.from({ length: count }, (_, i) => i === right);
      } else {
        oks = Array.from({ length: count }, () => random() < .5);
        if (oks.every(Boolean)) oks[Math.floor(random() * count)] = false;
        if (!oks.some(Boolean)) oks[Math.floor(random() * count)] = true;
      }
      const rows = oks.map((ok) => {
        const { unit, values } = cycleValues(MARKS, patterns, n, random);
        const row = { values: str(values), ok, period: unit.length, unit: str(unit), broken: null };
        if (ok) return row;
        // はじめの まとまりは そのままにして、あとの 1マスだけ くずす
        const members = [...new Set(unit)];
        for (let attempt = 0; attempt < 30; attempt += 1) {
          const index = unit.length + Math.floor(random() * (n - unit.length));
          const others = members.filter((v) => v !== row.values[index]);
          const replacement = others.length ? pick(others, random) : pick(MARKS.filter((v) => v !== row.values[index]), random);
          const broken = [...row.values];
          broken[index] = replacement;
          if (!periodOf(broken)) return { ...row, values: broken, broken: index };
        }
        return null;
      });
      if (rows.some((row) => !row)) return null;
      return {
        format: "rows", rowMode, rows, values: [], blanks: [], rule: "cycle", check: { kind: "rows" },
        explain: "やくそくどおりの れつは、はじめの まとまりが さいごまで おなじ じゅんばんで くりかえして いるよ。",
        hint: HINTS.rows
      };
    };
  }

  // ●の かずが いくつずつ かわる（さいころの目のような カード）
  function dotsType(step) {
    return (_, s, random) => {
      // ●は 10こまで。2こずつ のときは 5まいに する
      const n = step === 1 ? 6 : 5;
      const dir = pick([1, -1], random);
      const start = fitStart(1, 10, (n - 1) * step, random);
      if (start === null) return null;
      const counts = arith(start, step, n);
      if (dir < 0) counts.reverse();
      const values = counts.map((c) => `d${c}`);
      const base = { values, rule: "arith", check: { kind: "lines", lines: [{ indices: values.map((_, i) => i) }] }, explain: `●が ${step}こずつ ${dir > 0 ? "ふえて" : "へって"} いるよ。`, hint: HINTS.dots };
      base.blanks = placeBlanks(base, 1, random);
      const pool = Array.from({ length: 10 }, (_, i) => `d${i + 1}`);
      return withOptions(base, pool, 4, random);
    };
  }

  // まとまりの まえや うしろが ぬけている（いくつも うめる）
  function fillManyType(patterns, n, blanksFn) {
    return (_, s, random) => {
      const { unit, values } = cycleValues(MARKS, patterns, n, random);
      const base = cycleParts(unit, values);
      base.blanks = blanksFn(base, unit.length, random);
      if (!solvable(base, base.blanks)) return null;
      const members = [...new Set(base.unit)];
      const extra = shuffle(MARKS.filter((v) => !members.includes(v)), random).slice(0, Math.max(1, 5 - members.length));
      return { ...base, input: "pick", choices: shuffle([...members, ...extra], random) };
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
    { id: "pickRow", level: 1, label: "やくそくどおりの れつを えらぶ（3れつから）", make: rowsType("pick", 3, ["AB"], 8) },
    { id: "choose2", level: 1, label: "□に はいる しるしを 2つから えらぶ", make: chooseType(["marks"], ["AB", "ABC"], 8, 2) },

    { id: "down1", level: 2, label: "1ずつ へる（9 8 7 6 …）", make: arithmetic([1], [-1]) },
    { id: "withOne1", level: 2, label: "1を はさむ（2 1 3 1 4 …）", make: withSeparator([1], [1]) },
    { id: "arrows4", level: 2, label: "やじるし 4こ の くりかえし（↑↓→← …）", make: cycle(ARROWS, ["ABCD"], "pick") },
    { id: "shapesAAB", level: 2, label: "かたち ○○△ の くりかえし", make: cycle(SHAPES, ["AAB", "ABB", "ABA"], "pick") },
    { id: "numCycle", level: 2, label: "すうじの くりかえし（1 2 3 1 2 3 …）", make: cycle(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"], ["AB", "ABC", "ABCD"], "number") },
    { id: "judgeRows", level: 2, label: "れつごとに ○× を つける", make: rowsType("judge", 4, ["AB", "ABC", "AAB", "ABB"], 8) },
    { id: "chooseFood", level: 2, label: "くだもの・やさいの くりかえし（4つから えらぶ）", make: chooseType(["fruits", "veggies"], ["AB", "ABC", "AAB", "ABB"], 8, 4) },

    { id: "step2", level: 3, label: "2ずつ ふえる・へる", make: arithmetic([2], [1, -1]) },
    { id: "withOne2", level: 3, label: "1を はさむ・2ずつ（10 1 8 1 6 …）", make: withSeparator([1], [2]) },
    { id: "shapesAABB", level: 3, label: "かたち ○○△△ の くりかえし", make: cycle(SHAPES, ["AABB", "ABCC", "AABC"], "pick") },
    { id: "arrowsMix", level: 3, label: "やじるし ↑↑↓ の くりかえし", make: cycle(ARROWS, ["AAB", "ABB", "AABB"], "pick") },
    { id: "step5_10", level: 3, label: "5ずつ・10ずつ", make: arithmetic([5, 10], [1, -1], true) },
    { id: "pairFood", level: 3, label: "○と× の くみあわせを えらぶ（くだもの・やさい）", make: pairType(["fruits", "veggies"], ["ABC", "AAB", "ABB", "ABBC"], 10) },
    { id: "chooseBugs", level: 3, label: "むしの くりかえし（4つから えらぶ）", make: chooseType(["bugs"], ["ABC", "ABAC", "AABC", "ABCB"], 10, 4) },
    { id: "dotCount", level: 3, label: "●の かずが 1こずつ かわる", make: dotsType(1) },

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
        return twoLines(n, a, a.map((v) => v + 1), `ふたつずつの くみ（${a[0]} ${a[0] + 1}、${a[1]} ${a[1] + 1}…）が ひとつずつ ずれて いるよ。`, HINTS.staircase);
      }
    },
    {
      id: "growingNum", level: 4, label: "ふえる くりかえし（1 2 2 3 3 3 …）",
      make: (n) => {
        const values = [];
        for (let k = 1; values.length < n; k += 1) for (let j = 0; j < k && values.length < n; j += 1) values.push(k);
        return { values: str(values), groups: values.map((v) => v - 1), input: "number", check: { kind: "prefix", length: 4 }, explain: "1が 1こ、2が 2こ、3が 3こ… と ふえて いるよ。", hint: HINTS.growingNum };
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
        return twoLines(n, arith(startA, 1, terms), arith(big, big, terms), `ひとつおきに みると、1ずつ ふえる かずと、${big}ずつ ふえる かずが まざって いるよ。`, HINTS.twoRules);
      }
    },
    { id: "chooseAnimals", level: 4, label: "どうぶつの くりかえし・4こ ひとまとまり", make: chooseType(["animals"], ["ABCD", "ABAC", "AABB", "ABCB", "AABC"], 10, 4) },
    {
      id: "fillMany", level: 4, label: "まとまりの まえと うしろを うめる（いくつも）",
      make: fillManyType(["ABCD", "ABAC", "AABC", "ABCC"], 11, (q, p) => [2, 3, ...Array.from({ length: q.values.length - 2 * p }, (_, i) => 2 * p + i)])
    },
    { id: "dotCount2", level: 4, label: "●の かずが 2こずつ かわる", make: dotsType(2) },

    {
      id: "growingDots", level: 5, label: "●と ふえる○（● ○ ● ○ ○ …）",
      make: (n) => {
        const values = [];
        const groups = [];
        for (let k = 1; values.length < n; k += 1) {
          values.push("dot");
          groups.push(k - 1);
          for (let j = 0; j < k && values.length < n; j += 1) {
            values.push("circle");
            groups.push(k - 1);
          }
        }
        return { values, groups, input: "pick", choices: ["dot", "circle"], check: { kind: "prefix", length: 5 }, explain: "●の あとの ○が 1こ、2こ、3こ… と ふえて いるよ。", hint: HINTS.growingDots };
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
        return { values: str(values), input: "number", check: { kind: "prefix", length: 4 }, explain: "ふえかたが +1、+2、+3… と ひとつずつ おおきく なって いるよ。", chips: true, hint: HINTS.diffUp };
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
        return twoLines(n, a, b, `ひとつおきに みると、${way(stepA)} いる かずと、${way(-stepB)} いる かずが まざって いるよ。`, HINTS.twoRules);
      }
    },
    {
      id: "longStrip", level: 5, label: "ながい れつ・5こ ひとまとまり（12マス）",
      make: fillManyType(["ABCDE", "AABCD", "ABACD", "ABCDD"], 12, (q, p, random) => placeBlanks(q, 4, random))
    },
    { id: "pairMarks", level: 5, label: "○と× の くみあわせを えらぶ（4〜5こ ひとまとまり）", make: pairType(["marks"], ["ABCD", "AABC", "ABCDE", "ABACD"], 12) }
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
    if (check.kind === "rows") return true;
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
    if (!question.blanks) question.blanks = placeBlanks(question, settings.blanks, random);
    question.isNew = progress.types[question.type].c + progress.types[question.type].w === 0;
    return question;
  }

  function grade(question, answers) {
    if (question.format === "rows") {
      const results = question.rowMode === "pick"
        ? [{ row: answers.row, correct: answers.row !== undefined && Boolean(question.rows[answers.row]?.ok) }]
        : question.rows.map((row, index) => ({ row: index, given: answers[index], correct: answers[index] === row.ok }));
      return { correct: results.every((r) => r.correct), results };
    }
    const results = question.blanks.map((index) => ({ index, answer: question.values[index], given: answers[index], correct: answers[index] !== undefined && String(answers[index]) === question.values[index] }));
    return { correct: results.every((r) => r.correct), results };
  }

  // 1問の結果を記録する。ヒントを見て正解したときは、レベルアップの れんぞく には数えない。
  // ふくしゅう（復習）で出た問題は、種類ごとの成績だけ記録し、れんぞく・レベルは動かさない
  function recordResult(progressRaw, settingsRaw, typeId, correct, usedHint, review = false) {
    const progress = normalizeProgress(progressRaw);
    const settings = normalize(settingsRaw);
    const stat = progress.types[typeId];
    let levelUp = false;
    if (stat) {
      stat[correct ? "c" : "w"] += 1;
      stat.miss = correct ? Math.max(0, stat.miss - 1) : Math.min(3, stat.miss + 1);
    }
    if (review) return { progress, levelUp };
    if (!correct) progress.streak = 0;
    else if (!usedHint) progress.streak += 1;
    if (settings.mode === "auto" && progress.streak >= LEVEL_UP_STREAK && progress.level < MAX_LEVEL) {
      progress.level += 1;
      progress.streak = 0;
      levelUp = true;
    }
    return { progress, levelUp };
  }

  /* ---------- まちがえたときの手助け（ヒントの だんかい） ---------- */
  // 1だんめ：まとまりを わくで しめす（数の問題は となりどうしの ちがい）
  // 2だんめ：まとまりごとに いろを ぬって、きまりを ことばで いう
  // 3だんめ（3かいめ いこう）：こたえは みせずに、さがしかたを しめす（pointHint）
  function visibleWindow(values, hidden, period) {
    // まとまりの くぎりに そろった ところを さきに さがす
    for (const aligned of [true, false]) {
      for (let start = 0; start + period <= values.length; start += aligned ? period : 1) {
        let ok = true;
        for (let i = start; i < start + period; i += 1) if (hidden.has(i)) ok = false;
        if (ok) return start;
      }
    }
    return 0;
  }
  const bandsFrom = (n, period, offset) => Array.from({ length: n }, (_, i) => Math.floor((i - offset) / period));

  function hintPlan(question) {
    if (question.format === "rows") {
      return {
        rows: question.rows.map((row) => ({ frame: Array.from({ length: row.period }, (_, i) => i), bands: bandsFrom(row.values.length, row.period, 0) })),
        text1: "どの れつも、さいしょの わくの なかが ひとつの まとまり だよ。そのあとも おなじ じゅんばんかな？",
        text2: question.explain
      };
    }
    const n = question.values.length;
    const hidden = new Set(question.blanks);
    const shown = (i) => i >= 0 && i < n && !hidden.has(i);
    const check = question.check;
    if (check.kind === "cycle") {
      const period = check.period;
      const start = visibleWindow(question.values, hidden, period);
      const frame = Array.from({ length: period }, (_, i) => start + i);
      const unitText = frame.map((i) => textOf(question.values[i])).join(" ");
      return {
        frame,
        bands: bandsFrom(n, period, start % period),
        text1: `わくの なかの「${unitText}」が ひとつの まとまり だよ。この あとも おなじ じゅんばんで ならんで いるかな？`,
        text2: question.explain
      };
    }
    if (check.kind === "prefix") {
      return {
        frame: Array.from({ length: check.length }, (_, i) => i),
        bands: question.groups || null,
        text1: question.hint,
        text2: question.explain
      };
    }
    if (check.lines.length > 1) {
      const lineOf = Array(n).fill(0);
      check.lines.forEach((line, k) => line.indices.forEach((i) => { lineOf[i] = k; }));
      return { frame: [], bands: lineOf, lines: true, text1: "ひとつおきに いろを わけたよ。おなじ いろの かずどうしを くらべて みよう。", text2: question.explain };
    }
    // 1れつの 数：見えている となりどうしの ちがいを しめす
    for (let i = 0; i + 1 < n; i += 1) {
      if (!shown(i) || !shown(i + 1)) continue;
      const a = dotCount(question.values[i]) ?? Number(question.values[i]);
      const b = dotCount(question.values[i + 1]) ?? Number(question.values[i + 1]);
      const diff = b - a;
      const unit = question.rule === "arith" && dotCount(question.values[i]) !== null ? "こ" : "";
      return {
        frame: [i, i + 1],
        bands: null,
        text1: `わくの ${a}${unit} から ${b}${unit} は ${diff >= 0 ? `${diff} ふえて` : `${-diff} へって`} いるね。ほかの ところも おなじかな？`,
        text2: question.explain
      };
    }
    return { frame: [], bands: null, text1: question.hint, text2: question.explain };
  }

  // 3だんめの ヒント。こたえは いわずに、どこを みれば よいかだけ しめす。
  //   くりかえし：まとまりの なかの ばんごう（1、2、3…）を ぜんぶの マスに つける
  //   すうじの ならび：□の となりの おなじ いろの かずと、いくつ かわるかを いう（けいさんは こども）
  // blank は いま えらんでいる あいている ところ。known は もう あっている（のこした）あいている ところ
  function pointHint(question, blank, known = []) {
    if (question.format === "rows") {
      return { cells: [], positions: null, text: "ひとつの れつずつ、わくの まとまりを ゆびで おさえて、つぎの まとまりと ひとつずつ くらべて みよう。" };
    }
    const n = question.values.length;
    const hidden = new Set(question.blanks.filter((i) => !known.includes(i)));
    const shown = (i) => i >= 0 && i < n && !hidden.has(i);
    const check = question.check;
    if (check.kind === "cycle") {
      const period = check.period;
      const start = hintPlan(question).frame[0] ?? 0;
      const positions = question.values.map((_, i) => ((i - start) % period + period) % period + 1);
      // ○と× の くみあわせ問題は、それぞれの しるしで いう
      const where = question.labels
        ? question.blanks.map((i) => `${question.labels[i]}は ${positions[i]}ばんめ`).join("、")
        : `□は ${positions[blank] ?? "なん"}ばんめ`;
      return {
        cells: [],
        positions,
        text: `まとまりの なかの ばんごうを つけたよ。${where}。わくの なかの おなじ ばんごうを みてみよう。`
      };
    }
    if (check.kind === "lines") {
      const line = check.lines.find((l) => l.indices.includes(blank));
      if (!line) return { cells: [], positions: null, text: question.hint };
      const order = line.indices;
      const at = order.indexOf(blank);
      const num = (i) => dotCount(question.values[i]) ?? Number(question.values[i]);
      const isDots = dotCount(question.values[order.find(shown) ?? blank]) !== null;
      const say = (i) => isDots ? `●${num(i)}こ` : textOf(question.values[i]);
      let step = null;
      for (let k = 0; k + 1 < order.length; k += 1) {
        if (shown(order[k]) && shown(order[k + 1])) { step = num(order[k + 1]) - num(order[k]); break; }
      }
      const prev = order[at - 1];
      const next = order[at + 1];
      const many = check.lines.length > 1 ? "おなじ いろの " : "";
      if (step === null || !Number.isFinite(step)) return { cells: [], positions: null, text: question.hint };
      if (step === 0 && (shown(prev) || shown(next))) {
        return { cells: [shown(prev) ? prev : next], positions: null, text: `${many}ところは、ずっと おなじ だよ。ひかって いる ところを みてね。` };
      }
      const size = `${Math.abs(step)}${isDots ? "こ" : ""}`;
      if (shown(prev)) {
        return { cells: [prev], positions: null, text: `□の まえの ${many}かずは ${say(prev)}。そこから ${size} ${step > 0 ? "ふやすと" : "へらすと"} いくつ かな？` };
      }
      if (shown(next)) {
        return { cells: [next], positions: null, text: `□の つぎの ${many}かずは ${say(next)}。□から ${size} ${step > 0 ? "ふやすと" : "へらすと"} ${say(next)} に なるよ。` };
      }
      return { cells: [], positions: null, text: question.hint };
    }
    // ふえかたが かわる ならび（prefix）
    const before = blank - 1;
    if (question.chips) {
      const diffs = [];
      for (let i = 1; i <= before; i += 1) if (shown(i) && shown(i - 1)) diffs.push(Number(question.values[i]) - Number(question.values[i - 1]));
      if (diffs.length >= 2 && diffs.every(Number.isFinite)) {
        return { cells: shown(before) ? [before] : [], positions: null, text: `となりとの ちがいは ${diffs.map((d) => (d >= 0 ? `+${d}` : `−${-d}`)).join("、")} と かわって いるね。そのつぎの ちがいは いくつ かな？` };
      }
    }
    if (shown(before)) {
      const v = question.values[before];
      let run = 0;
      for (let i = before; i >= 0 && shown(i) && question.values[i] === v; i -= 1) run += 1;
      return { cells: [before], positions: null, text: `□の まえには ${textOf(v)} が ${run}こ ならんで いるね。${textOf(v)} は ぜんぶで なんこ ならぶ かな？` };
    }
    if (hidden.has(before)) return { cells: [], positions: null, text: "まず ひだりの □から かんがえて みよう。さいしょから ひとつずつ ゆびで さして、こえに だして よんで みよう。" };
    return { cells: [], positions: null, text: "さいしょから ひとつずつ ゆびで さして、こえに だして よんで みよう。□の まえまで よんだら、つぎは なにかな？" };
  }

  // とけたときに「まとまりごとに わかれる」アニメーションで つかう、マスの まとまり。
  //   groups[i] は i ばんめの マスが はいる まとまりの ばんごう（null は 1マスずつ じゅんに うごかす）。
  //   recolor は、まとまりごとに いろを ぬりなおすか（ふたつの ならびが まざる問題は、ならびの いろを のこす）
  //   ならびの えらぶ問題は、やくそくどおりの れつだけ わける
  function groupsOf(question) {
    if (question.format === "rows") {
      return { rows: question.rows.map((row) => (row.ok ? row.values.map((_, i) => Math.floor(i / row.period)) : null)), recolor: true };
    }
    const check = question.check;
    if (check.kind === "cycle") return { groups: question.values.map((_, i) => Math.floor(i / check.period)), recolor: true };
    if (check.kind === "prefix") return { groups: question.groups || null, recolor: Boolean(question.groups) };
    if (check.lines.length > 1) return { groups: question.values.map((_, i) => Math.floor(i / check.lines.length)), recolor: false };
    return { groups: null, recolor: false };
  }

  /* ---------- ふくしゅう（復習）用：問題を そのまま もういちど だせるように しまっておく ---------- */
  const BANK_KEY = "riku10v2-sequence-bank";
  const BANK_MAX = 150;
  const BANK_FIELDS = ["type", "level", "format", "rowMode", "rows", "values", "blanks", "unit", "groups", "rule", "check", "input", "choices", "labels", "explain", "hint", "chips"];

  function keyOf(question) {
    const text = JSON.stringify([question.type, question.values, question.blanks, question.rows?.map((r) => [r.values, r.ok]), question.choices]);
    let hash = 5381;
    for (let i = 0; i < text.length; i += 1) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
    return `${question.type}.${hash.toString(36)}`;
  }

  // おうちの人向けの せいせき表示（□は あいているところ）
  function describe(question) {
    const label = byId[question.type]?.label || question.type;
    if (!question) return "";
    if (question.format === "rows") return `${label}（${question.rows.length}れつ）`;
    const cells = question.values.map((v, i) => question.blanks.includes(i) ? "□" : textOf(v));
    return `${cells.join(" ")}（${label}）`;
  }

  function bankRead(storage) {
    try {
      const parsed = JSON.parse(storage.getItem(BANK_KEY) || "{}");
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  function bankPut(storage, question, now = Date.now()) {
    const bank = bankRead(storage);
    const key = keyOf(question);
    const slim = {};
    for (const field of BANK_FIELDS) if (question[field] !== undefined) slim[field] = question[field];
    bank[key] = { q: slim, at: now };
    const keys = Object.keys(bank);
    if (keys.length > BANK_MAX) {
      keys.sort((a, b) => (bank[a].at || 0) - (bank[b].at || 0)).slice(0, keys.length - BANK_MAX).forEach((old) => { delete bank[old]; });
    }
    try { storage.setItem(BANK_KEY, JSON.stringify(bank)); } catch {}
    return key;
  }

  function bankGet(storage, key) {
    const entry = bankRead(storage)[key];
    const q = entry?.q;
    if (!q || !byId[q.type] || !Array.isArray(q.values) || !Array.isArray(q.blanks)) return null;
    if (q.format === "rows" ? !Array.isArray(q.rows) || !q.rows.length : !q.values.length || !q.blanks.length) return null;
    return { ...q, isNew: false, review: true };
  }

  const model = {
    TYPES, TYPE_IDS, GLYPH, ARROWS, SHAPES, DEFAULTS, LEVEL_UP_STREAK, MAX_LEVEL,
    MARKS, THEMES, WORD, BANK_KEY, textOf, wordOf, dotCount, periodOf, followsRule, hintPlan, pointHint, groupsOf, keyOf, describe, bankRead, bankPut, bankGet,
    normalize, validate, generate, available, solvable, createQuestion, grade, normalizeProgress, typeWeights, recordResult
  };
  if (typeof module !== "undefined" && module.exports) module.exports = model;
  else root.SequenceGymModel = model;
})(typeof window !== "undefined" ? window : globalThis);
