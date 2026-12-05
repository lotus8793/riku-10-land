"use strict";

// Keep the gym pools as the source of truth; only the unit changes to tens.
((root) => {
  function makeQuestion(kind, problem) {
    const a = problem.a * 10;
    const b = problem.b * 10;
    const answer = kind === "simple" ? a + b : a - b;
    return {
      kind, a, b, answer,
      key: `${kind}:${a}-${b}`,
      hp: kind === "simple" ? 100 : a,
      damage: kind === "simple" ? answer : b,
      equation: `${a} ${kind === "simple" ? "＋" : "−"} ${b}`,
      baseEquation: `${problem.a} ${kind === "simple" ? "＋" : "−"} ${problem.b} = ${answer / 10}`
    };
  }

  function shuffled(items, random) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function createDeck(kind, simplePool, minusPool, count = Infinity, random = Math.random) {
    const pools = {
      simple: shuffled(simplePool.map((p) => makeQuestion("simple", p)), random),
      minus: shuffled(minusPool.map((p) => makeQuestion("minus", p)), random)
    };
    if (kind !== "mixed") return pools[kind].slice(0, count);
    const first = random() < .5 ? "simple" : "minus";
    const other = first === "simple" ? "minus" : "simple";
    return Array.from({ length: Math.min(count, pools.simple.length + pools.minus.length) }, (_, i) => {
      const preferred = i % 2 ? other : first;
      return pools[preferred].shift() || pools[preferred === first ? other : first].shift();
    });
  }

  const model = { makeQuestion, createDeck };
  if (typeof module !== "undefined" && module.exports) module.exports = model;
  else root.CardBattleModel = model;
})(typeof window !== "undefined" ? window : globalThis);
