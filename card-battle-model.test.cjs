"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { makeQuestion, createDeck } = require("./card-battle-model.js");

// Exercise the actual gym generators rather than reproducing their rules here.
const app = fs.readFileSync(`${__dirname}/app.js`, "utf8");
const scope = {};
for (const name of ["makeSimpleProblems", "makeMinusProblems"]) {
  const definition = app.match(new RegExp(`function ${name}\\(\\) \\{[\\s\\S]*?\\n\\}`))[0];
  vm.runInNewContext(definition, scope);
}
const sums = scope.makeSimpleProblems();
const differences = scope.makeMinusProblems();

test("all gym questions become exact tens questions with matching HP and damage", () => {
  assert.equal(sums.length, 45);
  assert.equal(differences.length, 45);
  for (const [kind, pool] of [["simple", sums], ["minus", differences]]) {
    for (const p of pool) {
      const q = makeQuestion(kind, p);
      assert.equal(q.a, p.a * 10);
      assert.equal(q.b, p.b * 10);
      assert.equal(q.answer, (kind === "simple" ? p.a + p.b : p.a - p.b) * 10);
      assert.equal(q.answer % 10, 0);
      assert(q.answer >= 10 && q.answer <= 100);
      assert(q.hp >= q.damage);
      if (kind === "minus") assert.equal(q.hp - q.damage, q.answer);
    }
  }
});

test("30+40=70 and 90-30=60 retain the correct ten-group explanation", () => {
  const sum = makeQuestion("simple", { a: 3, b: 4 });
  assert.equal(sum.answer, 70);
  assert.equal(sum.hp - sum.damage, 30);
  assert.equal(sum.baseEquation, "3 ＋ 4 = 7");
  const difference = makeQuestion("minus", { a: 9, b: 3 });
  assert.equal(difference.answer, 60);
  assert.equal(difference.baseEquation, "9 − 3 = 6");
});

test("a 60-damage attack on 90 HP asks for 30 remaining HP", () => {
  const q = makeQuestion("minus", { a: 9, b: 6 });
  assert.equal(q.hp, 90);
  assert.equal(q.damage, 60);
  assert.equal(q.answer, 30);
  assert.equal(q.equation, "90 − 60");
  assert.equal(q.hp - q.damage, q.answer);
});

test("single-category decks use every gym question without a five-question limit", () => {
  for (const kind of ["simple", "minus"]) {
    const deck = createDeck(kind, sums, differences);
    assert.equal(deck.length, 45);
    assert(deck.every((q) => q.kind === kind));
    assert.equal(new Set(deck.map((q) => q.key)).size, 45);
  }
});

test("mixed practice covers all 90 questions while alternating both categories", () => {
  for (const random of [() => 0, () => .5, () => .999]) {
    const deck = createDeck("mixed", sums, differences, undefined, random);
    assert.equal(deck.length, 90);
    assert.equal(new Set(deck.map((q) => q.kind)).size, 2);
    for (let i = 1; i < deck.length; i += 1) assert.notEqual(deck[i].kind, deck[i - 1].kind);
    assert.equal(new Set(deck.map((q) => q.key)).size, 90);
  }
});
