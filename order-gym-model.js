"use strict";

((root) => {
  const DEFAULTS = Object.freeze({ min: 1, max: 20, count: 6, task: "both", circleRank: 2, circleDirection: "small", crossRank: 3, crossDirection: "large" });
  const integer = (n, min, max, fallback) => Number.isInteger(Number(n)) ? Math.max(min, Math.min(max, Number(n))) : fallback;
  function normalize(raw = {}) {
    if (!raw || typeof raw !== "object") raw = {};
    const count = integer(raw.count, 3, 10, DEFAULTS.count);
    const min = integer(raw.min, 0, 1000 - count, DEFAULTS.min);
    const max = integer(raw.max, min + count - 1, 999, Math.max(DEFAULTS.max, min + count - 1));
    const settings = { min, max, count, task: ["both", "circle", "cross"].includes(raw.task) ? raw.task : DEFAULTS.task };
    for (const mark of ["circle", "cross"]) {
      settings[`${mark}Rank`] = raw[`${mark}Rank`] === "random" ? "random" : integer(raw[`${mark}Rank`], 1, count, Math.min(DEFAULTS[`${mark}Rank`], count));
      settings[`${mark}Direction`] = ["small", "large", "random"].includes(raw[`${mark}Direction`]) ? raw[`${mark}Direction`] : DEFAULTS[`${mark}Direction`];
    }
    return settings;
  }

  function validate(raw) {
    for (const [key, min, max, label] of [["min", 0, 999, "最小の数"], ["max", 0, 999, "最大の数"], ["count", 3, 10, "カード枚数"]]) {
      if (raw[key] === "" || !Number.isInteger(Number(raw[key])) || Number(raw[key]) < min || Number(raw[key]) > max) return `${label}は${min}〜${max}の整数で入力してください。`;
    }
    if (Number(raw.max) - Number(raw.min) + 1 < Number(raw.count)) return "数の範囲を広げてください。カードの枚数ぶん、重ならない数が必要です。";
    for (const mark of ["circle", "cross"]) {
      const rank = raw[`${mark}Rank`];
      if (rank !== "random" && (!Number.isInteger(Number(rank)) || Number(rank) < 1 || Number(rank) > Number(raw.count))) return "何番目かは、カードの枚数以内で選んでください。";
    }
    return "";
  }

  function targetsFor(numbers, settings, random = Math.random) {
    const marks = settings.task === "both" ? ["circle", "cross"] : [settings.task];
    return marks.map((mark) => {
      const direction = settings[`${mark}Direction`] === "random" ? (random() < .5 ? "small" : "large") : settings[`${mark}Direction`];
      const rank = settings[`${mark}Rank`] === "random" ? Math.floor(random() * numbers.length) + 1 : Number(settings[`${mark}Rank`]);
      const sorted = [...numbers].sort((a, b) => direction === "small" ? a - b : b - a);
      return { mark, direction, rank, answer: sorted[rank - 1], index: numbers.indexOf(sorted[rank - 1]), sorted };
    });
  }

  function createQuestion(raw, random = Math.random) {
    const settings = normalize(raw);
    const pool = Array.from({ length: settings.max - settings.min + 1 }, (_, i) => settings.min + i);
    const numbers = [];
    while (numbers.length < settings.count) numbers.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
    return { numbers, targets: targetsFor(numbers, settings, random) };
  }

  function grade(question, selections) {
    const results = question.targets.map((t) => ({ ...t, correct: selections[t.mark] === t.index }));
    return { correct: results.every((r) => r.correct), results };
  }

  const model = { DEFAULTS, normalize, validate, targetsFor, createQuestion, grade };
  if (typeof module !== "undefined" && module.exports) module.exports = model;
  else root.OrderGymModel = model;
})(typeof window !== "undefined" ? window : globalThis);
