"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { DEFAULTS, normalize, validate, targetsFor, createQuestion, grade } = require("./order-gym-model.js");

test("the workbook examples select the second-smallest and third-largest numbers", () => {
  for (const [numbers, circle, cross] of [
    [[1, 6, 2, 3, 5, 4], 2, 4],
    [[3, 8, 6, 2, 7, 9], 3, 7],
    [[2, 1, 4, 5, 10, 8], 2, 5],
    [[11, 10, 9, 12, 18, 13], 10, 12],
    [[13, 14, 12, 16, 15, 17], 13, 15]
  ]) {
    const targets = targetsFor(numbers, DEFAULTS);
    assert.deepEqual(targets.map((t) => t.answer), [circle, cross]);
    assert(grade({ numbers, targets }, { circle: numbers.indexOf(circle), cross: numbers.indexOf(cross) }).correct);
  }
});

test("third-smallest and fourth-largest can deliberately share one number", () => {
  const numbers = [8, 2, 9, 1, 4, 6];
  const targets = targetsFor(numbers, { ...DEFAULTS, circleRank: 3, crossRank: 4 });
  assert.deepEqual(targets.map((t) => t.answer), [4, 4]);
  assert(grade({ numbers, targets }, { circle: 4, cross: 4 }).correct);
  assert.equal(grade({ numbers, targets }, { circle: 4, cross: 3 }).correct, false);
});

test("all ranks and both directions identify the numeric order, including 0 and three digits", () => {
  const numbers = [99, 2, 999, 0, 10, 100, 1, 800, 12, 77];
  for (let rank = 1; rank <= numbers.length; rank += 1) {
    for (const direction of ["small", "large"]) {
      const [target] = targetsFor(numbers, { ...DEFAULTS, task: "circle", circleRank: rank, circleDirection: direction });
      assert.equal(target.answer, [...numbers].sort((a, b) => direction === "small" ? a - b : b - a)[rank - 1]);
    }
  }
});

test("sampling stays within the selected range and never produces ties", () => {
  for (const count of [3, 6, 10]) {
    for (let i = 0; i < 100; i += 1) {
      const q = createQuestion({ ...DEFAULTS, count, min: 90, max: 99 });
      assert.equal(q.numbers.length, count);
      assert.equal(new Set(q.numbers).size, count);
      assert(q.numbers.every((n) => n >= 90 && n <= 99));
      assert(q.targets.every((t) => q.numbers[t.index] === t.answer));
    }
  }
});

test("single-mark and random-rank/direction settings work at either random boundary", () => {
  for (const random of [() => 0, () => .999999]) {
    for (const task of ["circle", "cross", "both"]) {
      const q = createQuestion({ ...DEFAULTS, task, circleRank: "random", crossRank: "random", circleDirection: "random", crossDirection: "random" }, random);
      assert.equal(q.targets.length, task === "both" ? 2 : 1);
      assert(q.targets.every((t) => t.rank >= 1 && t.rank <= 6 && ["small", "large"].includes(t.direction)));
    }
  }
});

test("incomplete and incorrect markings do not pass", () => {
  const q = { numbers: [1, 6, 2, 3, 5, 4] };
  q.targets = targetsFor(q.numbers, DEFAULTS);
  assert.equal(grade(q, {}).correct, false);
  assert.equal(grade(q, { circle: 2 }).correct, false);
  assert.equal(grade(q, { circle: 2, cross: 0 }).correct, false);
});

test("parent settings reject impossible ranges, invalid counts and ranks", () => {
  assert.equal(validate(DEFAULTS), "");
  for (const changes of [{ min: 20, max: 10 }, { min: 1, max: 5, count: 6 }, { min: "" }, { count: 11 }, { max: 1000 }, { count: 3.5 }, { circleRank: 7 }]) {
    assert.notEqual(validate({ ...DEFAULTS, ...changes }), "");
  }
  assert.equal(validate({ ...DEFAULTS, min: 0, max: 9, count: 10, circleRank: "random" }), "");
});

test("older or corrupt saved settings recover to usable questions", () => {
  assert.deepEqual(normalize(), DEFAULTS);
  for (const saved of [null, [], { min: 999, max: -20, count: 50, circleRank: 100 }, { task: "unknown", crossDirection: "bad" }]) {
    const settings = normalize(saved);
    assert.equal(validate(settings), "");
    assert.equal(new Set(createQuestion(settings).numbers).size, settings.count);
  }
});
