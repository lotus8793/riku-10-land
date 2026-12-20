"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("./sequence-gym-model.js");

const seeded = (seed) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const diffs = (v) => v.slice(1).map((x, i) => x - v[i]);
const constantDiff = (v) => new Set(diffs(v)).size === 1;
const at = (v, parity) => v.filter((_, i) => i % 2 === parity);

// 生成のしかたとは別に、それぞれの「きまり」を確かめる
const RULES = {
  up1: (v) => diffs(v).every((d) => d === 1),
  down1: (v) => diffs(v).every((d) => d === -1),
  step2: (v) => constantDiff(v) && Math.abs(diffs(v)[0]) === 2,
  step3: (v) => constantDiff(v) && Math.abs(diffs(v)[0]) === 3,
  step5_10: (v) => constantDiff(v) && [5, 10].includes(Math.abs(diffs(v)[0])) && v.every((x) => x % Math.abs(diffs(v)[0]) === 0),
  withOne1: (v) => at(v, 1).every((x) => x === 1) && at(v, 0).every((x) => x >= 2) && constantDiff(at(v, 0)) && Math.abs(diffs(at(v, 0))[0]) === 1,
  withOne2: (v) => at(v, 1).every((x) => x === 1) && at(v, 0).every((x) => x >= 2) && constantDiff(at(v, 0)) && Math.abs(diffs(at(v, 0))[0]) === 2,
  withSep: (v) => new Set(at(v, 1)).size === 1 && !at(v, 0).includes(v[1]) && constantDiff(at(v, 0)),
  tenPairs: (v) => at(v, 1).every((x, i) => x + at(v, 0)[i] === 10) && constantDiff(at(v, 0)),
  staircase: (v) => at(v, 1).every((x, i) => x === at(v, 0)[i] + 1) && diffs(at(v, 0)).every((d) => d === 1),
  growingNum: (v) => v.every((x, i) => x === [1, 2, 2, 3, 3, 3, 4, 4, 4, 4][i]),
  twoRules: (v) => diffs(at(v, 0)).every((d) => d === 1) && constantDiff(at(v, 1)) && [5, 10].includes(diffs(at(v, 1))[0]),
  twoRulesHard: (v) => constantDiff(at(v, 0)) && diffs(at(v, 0))[0] > 0 && constantDiff(at(v, 1)) && diffs(at(v, 1))[0] < 0,
  diffUp: (v) => diffs(v).every((d, i) => d === i + 1)
};
// マスの数・あいているところを 自分で きめる種類（ステップワン「系列」の形式を参考にした問題）
const OWN_SHAPE = new Set(["pickRow", "choose2", "judgeRows", "chooseFood", "pairFood", "chooseBugs", "dotCount", "chooseAnimals", "fillMany", "dotCount2", "longStrip", "pairMarks"]);
const periodOf = (v) => {
  for (let p = 1; p <= v.length / 2; p += 1) if (v.every((x, i) => x === v[i % p])) return p;
  return 0;
};

test("every type has a label, a level 1-5 and a unique id", () => {
  assert.equal(new Set(M.TYPE_IDS).size, M.TYPES.length);
  for (const level of [1, 2, 3, 4, 5]) assert(M.TYPES.some((t) => t.level === level), `level ${level}`);
  assert(M.TYPES.length >= 15);
});

test("every type follows its own rule, stays in range and is solvable", () => {
  const random = seeded(11);
  for (const type of M.TYPES) {
    for (const settings of [M.DEFAULTS, { ...M.DEFAULTS, cells: 10, max: 99 }, { ...M.DEFAULTS, cells: 7, blanks: 3, max: 30 }]) {
      for (let n = 0; n < 150; n += 1) {
        const q = M.generate(type.id, settings, random);
        if (!q) { assert(!M.available(type.id, settings) || type.id === "diffUp", type.id); continue; }
        if (OWN_SHAPE.has(type.id)) break; // 「えらぶ」形式などは下の テストで たしかめる
        assert(q.values.length >= 6 && q.values.length <= settings.cells, type.id);
        if (q.input === "number") {
          const v = q.values.map(Number);
          assert(v.every((x) => Number.isInteger(x) && x >= 0 && x <= settings.max), `${type.id} ${v}`);
          if (type.level <= 2) assert(v.every((x) => x <= 20), `${type.id} ${v}`);
          if (RULES[type.id]) assert(RULES[type.id](v), `${type.id} ${v}`);
          else assert(periodOf(q.values) >= 2, `${type.id} ${v}`);
        } else {
          assert(q.values.every((x) => q.choices.includes(x) && M.GLYPH[x]), type.id);
          if (type.id === "growingDots") assert.deepEqual(q.values.slice(0, 6), ["dot", "circle", "dot", "circle", "circle", "dot"]);
          else assert.equal(periodOf(q.values), q.check.period, `${type.id} ${q.values}`);
        }
        assert(q.explain && q.hint, type.id);
      }
    }
  }
});

test("questions place the requested blanks where the rule is still visible", () => {
  const random = seeded(3);
  const progress = M.normalizeProgress({ level: 5 });
  for (let blanks = 1; blanks <= 3; blanks += 1) {
    for (let n = 0; n < 400; n += 1) {
      const q = M.createQuestion({ ...M.DEFAULTS, blanks }, progress, random);
      assert.equal(new Set(q.blanks).size, q.blanks.length);
      if (OWN_SHAPE.has(q.type)) { assert(q.format === "rows" ? q.blanks.length === 0 : q.blanks.length >= 1, q.type); continue; }
      assert(q.blanks.length >= 1 && q.blanks.length <= blanks);
      assert(M.solvable(q, q.blanks), `${q.type} ${q.values} ${q.blanks}`);
    }
  }
});

test("the workbook examples are solvable and grade correctly", () => {
  const withOne = { check: { kind: "lines", lines: [{ indices: [0, 2, 4, 6, 8] }, { indices: [1, 3, 5, 7], constant: true }] } };
  const examples = [
    { ...withOne, values: ["2", "1", "3", "1", "4", "1", "5", "1", "6"], blanks: [2, 7] },
    { check: { kind: "cycle", period: 4 }, values: ["up", "down", "right", "left", "up", "down", "right", "left", "up"], blanks: [3, 8] },
    { ...withOne, values: ["10", "1", "8", "1", "6", "1", "4", "1", "2"], blanks: [4, 7] }
  ];
  for (const q of examples) {
    assert(M.solvable(q, q.blanks));
    const answers = Object.fromEntries(q.blanks.map((i) => [i, q.values[i]]));
    assert(M.grade(q, answers).correct);
    assert.equal(M.grade(q, { ...answers, [q.blanks[0]]: "0" }).correct, false);
    assert.equal(M.grade(q, {}).correct, false);
  }
});

test("hidden rule parts are rejected", () => {
  assert.equal(M.solvable({ check: { kind: "cycle", period: 4 }, values: Array(8).fill("up") }, [1, 5]), false);
  assert.equal(M.solvable({ check: { kind: "prefix", length: 4 }, values: Array(9).fill("1") }, [2]), false);
  assert.equal(M.solvable({ check: { kind: "lines", lines: [{ indices: [0, 1, 2, 3, 4, 5] }] }, values: Array(6).fill("1") }, [1, 3, 5]), false);
});

test("auto mode starts at level 1 and only asks types up to the current level", () => {
  const random = seeded(5);
  const progress = M.normalizeProgress();
  assert.equal(progress.level, 1);
  for (let n = 0; n < 200; n += 1) assert.equal(M.createQuestion(M.DEFAULTS, progress, random).level, 1);
  const level3 = M.normalizeProgress({ level: 3 });
  const seen = new Set();
  for (let n = 0; n < 1500; n += 1) seen.add(M.createQuestion(M.DEFAULTS, level3, random).level);
  assert.deepEqual([...seen].sort(), [1, 2, 3]);
});

test("current level, missed and new types are weighted up; the same type is not repeated often", () => {
  let progress = M.normalizeProgress({ level: 2 });
  for (const id of M.TYPE_IDS) progress.types[id].c = 1;
  const base = M.typeWeights(M.DEFAULTS, progress);
  assert(base.down1 > base.up1);
  progress.types.up1.miss = 2;
  assert(M.typeWeights(M.DEFAULTS, progress).up1 > base.up1);
  progress.types.up1.miss = 0;
  progress.types.down1.c = 0;
  assert(M.typeWeights(M.DEFAULTS, progress).down1 > base.down1);
  assert(M.typeWeights(M.DEFAULTS, progress, "up1").up1 < base.up1);
  assert.equal(M.createQuestion(M.DEFAULTS, M.normalizeProgress(), () => 0).isNew, true);
});

test("six straight correct answers without a hint raise the level", () => {
  let progress = M.normalizeProgress();
  for (let i = 0; i < 5; i += 1) ({ progress } = M.recordResult(progress, M.DEFAULTS, "up1", true, false));
  let result = M.recordResult(progress, M.DEFAULTS, "up1", true, true);
  assert.equal(result.levelUp, false);
  assert.equal(result.progress.streak, 5);
  result = M.recordResult(result.progress, M.DEFAULTS, "up1", false, false);
  assert.equal(result.progress.streak, 0);
  assert.equal(result.progress.types.up1.miss, 1);
  progress = result.progress;
  for (let i = 0; i < 6; i += 1) result = M.recordResult(i ? result.progress : progress, M.DEFAULTS, "up1", true, false);
  assert.equal(result.levelUp, true);
  assert.equal(result.progress.level, 2);
  assert.equal(result.progress.types.up1.c, 12);
  assert.equal(result.progress.types.up1.miss, 0);
  let top = M.normalizeProgress({ level: 5, streak: 5 });
  assert.equal(M.recordResult(top, M.DEFAULTS, "step3", true, false).progress.level, 5);
  const manual = M.recordResult(M.normalizeProgress({ streak: 5 }), { ...M.DEFAULTS, mode: "manual" }, "up1", true, false);
  assert.equal(manual.levelUp, false);
});

test("manual mode only asks the chosen types", () => {
  const random = seeded(9);
  const settings = { ...M.DEFAULTS, mode: "manual", types: ["tenPairs", "arrows4"] };
  for (let n = 0; n < 200; n += 1) assert(settings.types.includes(M.createQuestion(settings, M.normalizeProgress(), random).type));
});

test("parent settings reject impossible combinations", () => {
  assert.equal(M.validate(M.DEFAULTS), "");
  for (const changes of [{ cells: 5 }, { cells: 11 }, { blanks: 0 }, { blanks: 4 }, { max: 9 }, { max: 100 }, { max: "" }, { mode: "x" }, { mode: "manual", types: [] }]) {
    assert.notEqual(M.validate({ ...M.DEFAULTS, ...changes }), "", JSON.stringify(changes));
  }
  assert.notEqual(M.validate({ ...M.DEFAULTS, mode: "manual", types: ["diffUp"], cells: 6 }), "");
  assert.equal(M.validate({ ...M.DEFAULTS, mode: "manual", types: ["arrows4"], max: 10 }), "");
});

test("old or corrupt saved data recover to usable questions", () => {
  assert.deepEqual(M.normalize(), { ...M.DEFAULTS, types: [...M.DEFAULTS.types] });
  for (const saved of [null, [], { types: ["withOne", "plain"], steps: [1, 2], direction: "both", max: 20 }, { mode: "manual", types: ["bad"], cells: 99, blanks: -1, max: 5 }]) {
    const settings = M.normalize(saved);
    assert.equal(M.validate(settings), "");
    for (const progress of [undefined, null, { level: 99, streak: -3, types: { up1: { c: "x" } } }]) {
      const p = M.normalizeProgress(progress);
      assert(p.level >= 1 && p.level <= 5 && p.streak >= 0);
      const q = M.createQuestion(settings, p);
      assert(M.solvable(q, q.blanks));
    }
  }
  for (const random of [() => 0, () => .999999]) {
    const q = M.createQuestion(M.DEFAULTS, M.normalizeProgress({ level: 5 }), random);
    assert(M.solvable(q, q.blanks));
  }
});

/* ---------- ステップワン「系列」の形式を参考にした問題 ---------- */
const sample = (id, count = 300, seed = 21) => {
  const random = seeded(seed);
  return Array.from({ length: count }, () => M.generate(id, M.DEFAULTS, random)).filter(Boolean);
};
const fill = (q, map) => q.values.map((v, i) => (i in map ? map[i] : v));
const KANJI = /[一-鿿]/;
// 「1つ」「2つ」は こどもが よめない（いちつ？）ので、ひとつ・ふたつ と かく
const DIGIT_TSU = /[0-9０-９]つ/;

test("new kinds of problems are spread over every level", () => {
  const byLevel = {};
  for (const id of OWN_SHAPE) {
    const type = M.TYPES.find((t) => t.id === id);
    assert(type, id);
    byLevel[type.level] = (byLevel[type.level] || 0) + 1;
    assert.equal(sample(id, 40).length, 40, `${id} should always be generated`);
  }
  for (const level of [1, 2, 3, 4, 5]) assert(byLevel[level] >= 2, `level ${level}`);
});

test("choose questions offer 2 or 4 options and exactly one of them fits the rule", () => {
  for (const [id, count] of [["choose2", 2], ["chooseFood", 4], ["chooseBugs", 4], ["chooseAnimals", 4], ["dotCount", 4], ["dotCount2", 4]]) {
    for (const q of sample(id)) {
      assert.equal(q.format, "choose", id);
      assert.equal(q.blanks.length, 1, id);
      assert.equal(q.choices.length, count, id);
      assert.equal(new Set(q.choices).size, count, id);
      const [blank] = q.blanks;
      const fitting = q.choices.filter((c) => M.followsRule(q, fill(q, { [blank]: c })));
      assert.deepEqual(fitting, [q.values[blank]], `${id} ${q.values} ${q.choices}`);
      assert(M.solvable(q, q.blanks), id);
    }
  }
});

test("pair questions have two blanks (○ and ×) and exactly one fitting combination of three", () => {
  for (const id of ["pairFood", "pairMarks"]) {
    for (const q of sample(id)) {
      assert.equal(q.format, "pair");
      assert.equal(q.blanks.length, 2);
      assert.deepEqual(Object.values(q.labels).sort(), ["×", "○"].sort());
      assert.equal(q.choices.length, 3);
      assert.equal(new Set(q.choices.map((p) => p.join("|"))).size, 3);
      const [b1, b2] = q.blanks;
      const fitting = q.choices.filter(([x, y]) => M.followsRule(q, fill(q, { [b1]: x, [b2]: y })));
      assert.deepEqual(fitting, [[q.values[b1], q.values[b2]]], `${id} ${q.values}`);
      assert(M.solvable(q, q.blanks));
      // ○ と × の 答えを いれかえた くみあわせは、ちがう ものなら かならず まぎれこませる
      if (q.values[b1] !== q.values[b2]) assert(q.choices.some(([x, y]) => x === q.values[b2] && y === q.values[b1]));
    }
  }
});

test("row questions: the right rows repeat, the wrong rows break after an intact first unit", () => {
  for (const id of ["pickRow", "judgeRows"]) {
    for (const q of sample(id)) {
      assert.equal(q.format, "rows");
      const ok = q.rows.filter((r) => r.ok).length;
      if (q.rowMode === "pick") assert.equal(ok, 1);
      else assert(ok >= 1 && ok < q.rows.length);
      for (const row of q.rows) {
        assert.deepEqual(row.values.slice(0, row.period), row.unit);
        assert.equal(periodOf(row.values) > 0, row.ok, `${id} ${row.values}`);
        if (!row.ok) assert(row.broken >= row.period);
      }
      const right = q.rows.findIndex((r) => r.ok);
      if (q.rowMode === "pick") {
        assert(M.grade(q, { row: right }).correct);
        assert.equal(M.grade(q, { row: (right + 1) % q.rows.length }).correct, false);
      } else {
        const answers = Object.fromEntries(q.rows.map((r, i) => [i, r.ok]));
        assert(M.grade(q, answers).correct);
        assert.equal(M.grade(q, { ...answers, 0: !answers[0] }).correct, false);
        assert.equal(M.grade(q, {}).correct, false);
      }
    }
  }
});

test("fill-many questions hide parts of the first and last units but keep one whole unit visible", () => {
  for (const id of ["fillMany", "longStrip"]) {
    for (const q of sample(id)) {
      assert(q.blanks.length >= 4, id);
      assert(periodOf(q.values) === q.check.period);
      assert(M.solvable(q, q.blanks));
      assert(q.blanks.every((i) => q.choices.includes(q.values[i])), id);
      if (id === "fillMany") assert.deepEqual(q.blanks, [2, 3, 8, 9, 10]);
    }
  }
});

test("●-count cards change by the same number each time and stay between 1 and 10", () => {
  for (const [id, step] of [["dotCount", 1], ["dotCount2", 2]]) {
    for (const q of sample(id)) {
      const counts = q.values.map(M.dotCount);
      assert(counts.every((c) => c >= 1 && c <= 10));
      assert(diffs(counts).every((d) => Math.abs(d) === step && d === counts[1] - counts[0]), `${id} ${counts}`);
    }
  }
});

test("hints: the frame shows a whole visible unit, colour bands follow the unit, and child text has no kanji", () => {
  const random = seeded(17);
  for (const type of M.TYPES) {
    for (let n = 0; n < 60; n += 1) {
      const q = M.createQuestion({ ...M.DEFAULTS, mode: "manual", types: [type.id] }, M.normalizeProgress({ level: 5 }), random);
      const plan = M.hintPlan(q);
      for (const text of [plan.text1, plan.text2, q.explain, q.hint]) assert(text && !KANJI.test(text) && !DIGIT_TSU.test(text), `${type.id}: ${text}`);
      if (q.format === "rows") {
        assert.equal(plan.rows.length, q.rows.length);
        continue;
      }
      assert(plan.frame.every((i) => !q.blanks.includes(i)), `${type.id} frame covers a blank`);
      if (q.check.kind === "cycle") {
        const p = q.check.period;
        assert.equal(plan.frame.length, p);
        assert.equal(plan.bands.length, q.values.length);
        // おなじ いろの まとまりの なかの おなじ ばしょは、おなじ もの
        q.values.forEach((v, i) => q.values.forEach((w, j) => {
          if (((i - plan.frame[0]) % p + p) % p === ((j - plan.frame[0]) % p + p) % p) assert.equal(v, w);
        }));
        assert(plan.text2.includes("じゅんばんで くりかえして"), plan.text2);
      }
    }
  }
});

test("wrong answers are kept in the review bank and come back as the very same question", () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  const random = seeded(29);
  for (const type of M.TYPES) {
    const q = M.createQuestion({ ...M.DEFAULTS, mode: "manual", types: [type.id] }, M.normalizeProgress({ level: 5 }), random);
    const key = M.bankPut(storage, q, 1000);
    assert.equal(key, M.keyOf(q));
    const again = M.bankGet(storage, key);
    assert(again && again.review && !again.isNew, type.id);
    assert.equal(M.keyOf(again), key, `${type.id} key must be stable`);
    for (const field of ["values", "blanks", "choices", "rows", "labels", "explain"]) assert.deepEqual(again[field], q[field], `${type.id} ${field}`);
    if (q.format === "rows") {
      const answers = q.rowMode === "pick" ? { row: q.rows.findIndex((r) => r.ok) } : Object.fromEntries(q.rows.map((r, i) => [i, r.ok]));
      assert(M.grade(again, answers).correct);
    } else {
      const answers = Object.fromEntries(q.blanks.map((i) => [i, q.values[i]]));
      assert(M.grade(again, answers).correct, type.id);
      assert.equal(M.grade(again, {}).correct, false);
      assert.deepEqual(M.hintPlan(again), M.hintPlan(q));
    }
    assert(M.describe(again).length > 0);
  }
  assert.equal(M.bankGet(storage, "nope.1"), null);
  // いっぱいに なったら ふるい ものから けす
  for (let i = 0; i < 200; i += 1) M.bankPut(storage, M.createQuestion(M.DEFAULTS, M.normalizeProgress({ level: 5 }), random), 2000 + i);
  assert(Object.keys(M.bankRead(storage)).length <= 150);
  const broken = { getItem: () => "{not json", setItem: () => { throw new Error("full"); } };
  assert.deepEqual(M.bankRead(broken), {});
  assert.doesNotThrow(() => M.bankPut(broken, M.createQuestion(M.DEFAULTS, M.normalizeProgress())));
});

test("review answers update the type record but never the streak or the level", () => {
  const before = M.normalizeProgress({ level: 2, streak: 5 });
  const right = M.recordResult(before, M.DEFAULTS, "pickRow", true, false, true);
  assert.equal(right.levelUp, false);
  assert.equal(right.progress.streak, 5);
  assert.equal(right.progress.types.pickRow.c, 1);
  const wrong = M.recordResult(before, M.DEFAULTS, "pickRow", false, false, true);
  assert.equal(wrong.progress.streak, 5);
  assert.equal(wrong.progress.types.pickRow.miss, 1);
});

test("child-facing strings in the sequence gym screen write ひとつ/ふたつ, not 1つ/2つ", () => {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "sequence-gym.js"), "utf8");
  const lines = source.split("\n").filter((line) => !line.trim().startsWith("//"));
  const strings = lines.join("\n").match(/"[^"\n]*"|`[^`]*`/g) || [];
  assert(strings.length > 50);
  assert.deepEqual(strings.filter((text) => DIGIT_TSU.test(text)), []);
  assert(!DIGIT_TSU.test("ひとつ ふたつ"));
  assert(DIGIT_TSU.test("1つ えらぼう"));
});

test("the third hint never shows the answer: it numbers the places in the unit or points at a visible neighbour", () => {
  const random = seeded(41);
  for (const type of M.TYPES) {
    for (let n = 0; n < 40; n += 1) {
      const q = M.createQuestion({ ...M.DEFAULTS, mode: "manual", types: [type.id] }, M.normalizeProgress({ level: 5 }), random);
      const targets = q.format === "rows" ? [undefined] : q.blanks;
      for (const blank of targets) {
        const point = M.pointHint(q, blank);
        assert(point && point.text, `${type.id} has a third hint`);
        assert(!KANJI.test(point.text) && !DIGIT_TSU.test(point.text), `${type.id}: ${point.text}`);
        assert(point.text !== M.hintPlan(q).text2, `${type.id} third hint adds something new`);
        if (q.format === "rows") continue;
        // ひかる ところは みえている マスだけ（あいている ところの こたえは うめない）
        assert(point.cells.every((i) => !q.blanks.includes(i)), `${type.id} points at a blank`);
        if (q.check.kind === "cycle") {
          // くりかえしでは、こたえの もの・かずを ことばで いわない（ばんごうだけ）
          if (M.GLYPH[q.values[blank]] || Object.values(M.THEMES).some((t) => t.includes(q.values[blank]))) assert(!point.text.replace(/[○×]は /g, "").includes(M.textOf(q.values[blank])), `${type.id}: ${point.text}`);
          assert.equal(point.positions.length, q.values.length);
          // おなじ ばんごうの マスには おなじ ものが ある（ばんごうを たよりに、じぶんで みつけられる）
          q.values.forEach((v, i) => q.values.forEach((w, j) => { if (point.positions[i] === point.positions[j]) assert.equal(v, w); }));
          assert(point.text.includes(`${point.positions[blank]}ばんめ`));
        }
        if (q.check.kind === "lines" && q.rule === "arith" && point.cells.length) {
          const [cell] = point.cells;
          assert(Math.abs(cell - blank) <= 2, `${type.id} neighbour is close`);
        }
      }
    }
  }
});

test("the third hint uses blanks that are already right as known cells", () => {
  const q = { ...M.generate("growingNum", M.DEFAULTS, seeded(5)), blanks: [7, 8] };
  const [first, second] = q.blanks;
  assert.match(M.pointHint(q, second).text, /ひだりの □/);
  assert.deepEqual(M.pointHint(q, second, [first]).cells, [first]);
});

test("the screen no longer fills in the answer after many mistakes", () => {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "sequence-gym.js"), "utf8");
  assert(!/function reveal\b/.test(source));
  assert(!/MAX_TRIES/.test(source));
  assert(!/こたえは これだよ/.test(source));
});

test("when solved, cells split into the units of the rule (one unit = cells that repeat together)", () => {
  const random = seeded(53);
  for (const type of M.TYPES) {
    for (let n = 0; n < 20; n += 1) {
      const q = M.createQuestion({ ...M.DEFAULTS, mode: "manual", types: [type.id] }, M.normalizeProgress({ level: 5 }), random);
      const plan = M.groupsOf(q);
      if (q.format === "rows") {
        assert.equal(plan.rows.length, q.rows.length);
        q.rows.forEach((row, r) => {
          if (!row.ok) return assert.equal(plan.rows[r], null, "only rows that follow the rule split");
          plan.rows[r].forEach((g, i) => assert.equal(row.values[i], row.unit[i % row.period]));
          assert.equal(new Set(plan.rows[r]).size, Math.ceil(row.values.length / row.period));
        });
        continue;
      }
      if (!plan.groups) continue; // 1マスずつ じゅんに うごく（まとまりの ない かずの ならび）
      assert.equal(plan.groups.length, q.values.length, type.id);
      // まとまりは となりあった マスで できていて、ばんごうは まえから じゅんばん
      plan.groups.forEach((g, i) => { if (i) assert(g >= plan.groups[i - 1], type.id); });
      if (q.check.kind === "cycle") {
        const p = q.check.period;
        plan.groups.forEach((g, i) => assert.equal(q.values[i], q.values[g * p + (i % p)], type.id));
        assert(plan.groups.every((g, i) => g === Math.floor(i / p)));
      }
    }
  }
  assert.equal(M.groupsOf(M.createQuestion({ ...M.DEFAULTS, mode: "manual", types: ["up1"] }, M.normalizeProgress())).groups, null);
  assert.deepEqual(M.groupsOf({ format: "fill", values: ["2", "1", "3", "1"], check: { kind: "lines", lines: [{ indices: [0, 2] }, { indices: [1, 3] }] } }).groups, [0, 0, 1, 1]);
});

test("a question starts without any hint: no frame or colours until a mistake or the hint button", () => {
  const source = require("node:fs").readFileSync(require("node:path").join(__dirname, "sequence-gym.js"), "utf8");
  const next = source.slice(source.indexOf("function next("), source.indexOf("function renderStrip"));
  assert(!/showHint\(/.test(next.slice(0, next.indexOf("renderPad();"))), "next() must not open a hint");
  assert(/hintLevel = 0;/.test(next));
});
