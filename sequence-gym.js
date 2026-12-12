"use strict";

(() => {
  const M = SequenceGymModel;
  const $ = (id) => document.getElementById(`sequence-${id}`);
  const input = (id) => document.getElementById(`set-sequence-${id}`);
  const WORD = { up: "うえ", down: "した", right: "みぎ", left: "ひだり", circle: "まる", triangle: "さんかく", diamond: "ひしがた", star: "ほし", heart: "ハート", dot: "くろまる" };
  const PROGRESS_KEY = "riku10v2-sequence-progress";
  const MAX_DIGITS = 2;
  let question = null;
  let answers = {};
  let active = null;
  let locked = true;
  let usedHint = false;
  let number = 0;
  let progress = M.normalizeProgress();
  try { progress = M.normalizeProgress(JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}")); } catch {}
  const saveProgress = () => { try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch {} };

  const show = (value) => M.GLYPH[value] || (value ?? "");
  const say = (value) => WORD[value] || value;
  const filled = (index) => answers[index] !== undefined && answers[index] !== "";
  const nextEmpty = (from) => {
    const order = [...question.blanks.filter((i) => i > from), ...question.blanks.filter((i) => i <= from)];
    return order.find((i) => !filled(i)) ?? from;
  };

  function enter() {
    state.dojo.started = false;
    state.dojo.target = null;
    state.weakness.started = false;
    state.weakness.target = null;
    number = 0;
    next();
    const tab = document.querySelector('[data-mode="sequence"]');
    tab.parentElement.scrollLeft = tab.offsetLeft - tab.parentElement.offsetLeft - (tab.parentElement.clientWidth - tab.clientWidth) / 2;
  }

  function renderLevel() {
    const auto = SETTINGS.sequenceGym.mode === "auto";
    $("level").textContent = auto ? `レベル${progress.level}` : "えらんだ もんだい";
    const stars = $("stars");
    stars.replaceChildren();
    stars.classList.toggle("is-hidden", !auto);
    if (!auto) return;
    if (progress.level >= M.MAX_LEVEL) {
      stars.textContent = "さいこうレベル！";
      stars.setAttribute("aria-label", "さいこうレベル");
      return;
    }
    for (let i = 0; i < M.LEVEL_UP_STREAK; i += 1) {
      const star = document.createElement("span");
      star.textContent = i < progress.streak ? "★" : "☆";
      star.classList.toggle("is-on", i < progress.streak);
      stars.append(star);
    }
    stars.setAttribute("aria-label", `つぎの レベルまで あと${M.LEVEL_UP_STREAK - progress.streak}もん れんぞく せいかい`);
  }

  function next() {
    if (state.activeMode !== "sequence") return;
    const previous = question;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      question = M.createQuestion(SETTINGS.sequenceGym, progress, Math.random, previous?.type);
      if (question.values.join(",") !== previous?.values.join(",")) break;
    }
    number += 1;
    locked = false;
    usedHint = false;
    answers = {};
    active = question.blanks[0];
    $("round").textContent = `${number}もんめ`;
    renderLevel();
    $("board").classList.remove("is-answered");
    $("review").classList.add("is-hidden");
    $("check").classList.remove("is-hidden");
    $("feedback").textContent = "";
    $("feedback").className = "sequence-feedback";
    $("new").classList.toggle("is-hidden", !question.isNew);
    $("hint").classList.add("is-hidden");
    $("hint-button").classList.remove("is-hidden");
    // はじめて出る きまりは、ヒントを さいしょから 見せる（れんぞく せいかいには かぞえない）
    if (question.isNew) openHint();
    $("strip").style.setProperty("--sequence-cells", question.values.length);
    renderPad();
    render();
    renderMissionCaps();
  }

  function renderPad() {
    const pad = $("pad");
    pad.replaceChildren();
    const picking = question.input === "pick";
    pad.classList.toggle("is-pick", picking);
    pad.style.setProperty("--sequence-keys", picking ? question.choices.length : 5);
    const keys = picking ? question.choices : ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "back"];
    for (const key of keys) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "sequence-key";
      if (key === "back") {
        button.classList.add("is-back");
        button.textContent = "けす";
        button.setAttribute("aria-label", "1もじ けす");
      } else {
        button.textContent = show(key);
        if (picking) button.setAttribute("aria-label", say(key));
      }
      button.addEventListener("click", () => press(key));
      pad.append(button);
    }
  }

  function press(key) {
    if (locked || active === null) return;
    if (question.input === "pick") {
      answers[active] = key;
      active = nextEmpty(active);
    } else if (key === "back") {
      answers[active] = (answers[active] || "").slice(0, -1);
    } else {
      const current = answers[active] || "";
      // 2けたまで。0から始まる数（05など）は作らない
      const value = current === "0" || current.length >= MAX_DIGITS ? key : current + key;
      answers[active] = value;
      if (value.length >= MAX_DIGITS) active = nextEmpty(active);
    }
    render();
  }

  function render() {
    const strip = $("strip");
    strip.replaceChildren();
    const grade = locked ? M.grade(question, answers) : null;
    question.values.forEach((value, index) => {
      const cell = document.createElement("div");
      cell.className = "sequence-cell";
      if (question.input === "pick") cell.classList.add("is-symbol");
      strip.append(cell);
      if (!question.blanks.includes(index)) {
        cell.textContent = show(value);
        cell.setAttribute("aria-label", say(value));
        return;
      }
      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = "sequence-slot";
      cell.append(slot);
      const result = grade?.results.find((r) => r.index === index);
      if (result) {
        slot.classList.add(result.correct ? "is-correct" : "is-wrong");
        const right = document.createElement("span");
        right.textContent = show(value);
        slot.append(right);
        if (!result.correct) {
          const given = document.createElement("span");
          given.className = "sequence-slot-given";
          given.textContent = filled(index) ? show(answers[index]) : "?";
          slot.append(given);
        }
        slot.setAttribute("aria-label", `こたえは ${say(value)}${result.correct ? "、せいかい" : ""}`);
        slot.disabled = true;
        return;
      }
      slot.textContent = filled(index) ? show(answers[index]) : "";
      slot.classList.toggle("is-active", index === active);
      slot.setAttribute("aria-pressed", String(index === active));
      slot.setAttribute("aria-label", `${index + 1}ばんめの あいている ところ${filled(index) ? `、いまは ${say(answers[index])}` : ""}`);
      slot.addEventListener("click", () => {
        if (locked) return;
        active = index;
        render();
      });
    });
    const complete = question.blanks.every(filled);
    $("check").disabled = locked || !complete;
    $("pad").querySelectorAll("button").forEach((button) => { button.disabled = locked; });
    $("pad").classList.toggle("is-hidden", locked);
    $("status").classList.toggle("is-hidden", locked);
    $("status").textContent = locked ? "" : complete ? "ぜんぶ うまったら、こたえあわせ！" : "あいている ところを タップして えらべるよ。";
  }

  // 数が1列に ならぶ きまりは、となりとの ちがい（+2 など）を ならべて見せる
  function renderChips() {
    const chips = $("steps");
    chips.replaceChildren();
    chips.classList.toggle("is-hidden", !question.chips);
    if (!question.chips) return;
    const values = question.values.map(Number);
    values.forEach((value, index) => {
      if (index) {
        const diff = value - values[index - 1];
        const step = document.createElement("span");
        step.className = "sequence-step";
        step.textContent = diff > 0 ? `+${diff}` : `−${-diff}`;
        chips.append(step);
      }
      const term = document.createElement("strong");
      term.textContent = value;
      chips.append(term);
    });
  }

  function openHint() {
    usedHint = true;
    $("hint").textContent = `ヒント… ${question.hint}`;
    $("hint").classList.remove("is-hidden");
    $("hint-button").classList.add("is-hidden");
  }

  function check() {
    if (locked || state.activeMode !== "sequence" || !question.blanks.every(filled)) return;
    locked = true;
    const grade = M.grade(question, answers);
    const result = M.recordResult(progress, SETTINGS.sequenceGym, question.type, grade.correct, usedHint);
    progress = result.progress;
    saveProgress();
    render();
    renderLevel();
    $("check").classList.add("is-hidden");
    $("hint-button").classList.add("is-hidden");
    $("hint").classList.add("is-hidden");
    $("new").classList.add("is-hidden");
    let message = grade.correct ? "せいかい！ きまりを みつけたね！" : "おしい！ きまりを いっしょに みてみよう。";
    if (grade.correct && question.isNew) message = "せいかい！ あたらしい きまりも わかったね！";
    else if (grade.correct && usedHint && SETTINGS.sequenceGym.mode === "auto") message += " つぎは ヒントなしで ★を あつめよう！";
    if (result.levelUp) message = `レベルアップ！ レベル${progress.level}に なったよ！ あたらしい きまりが でてくるよ！`;
    $("feedback").textContent = message;
    $("feedback").classList.add(grade.correct ? "is-good" : "is-miss");
    $("feedback").classList.toggle("is-levelup", result.levelUp);
    $("explanation").textContent = question.explain;
    renderChips();
    $("review").classList.remove("is-hidden");
    $("board").classList.add("is-answered");
    if (grade.correct) registerCorrect("sequence");
    else registerWrong("sequence");
    if (result.levelUp) {
      playTone("shiny");
      if (typeof burstConfetti === "function") burstConfetti(40);
    } else playTone(grade.correct ? "good" : "try");
    renderStats();
  }

  /* ---------- 設定（保護者向け） ---------- */
  function buildTypeChoices() {
    const holder = input("types");
    holder.replaceChildren();
    for (let level = 1; level <= M.MAX_LEVEL; level += 1) {
      const group = document.createElement("div");
      group.className = "sequence-type-group";
      const title = document.createElement("strong");
      title.textContent = `レベル${level}`;
      group.append(title);
      for (const type of M.TYPES.filter((t) => t.level === level)) {
        const label = document.createElement("label");
        const box = document.createElement("input");
        box.type = "checkbox";
        box.name = "set-sequence-type";
        box.value = type.id;
        label.append(box, type.label);
        group.append(label);
      }
      holder.append(group);
    }
  }

  function renderStats() {
    const table = $("type-stats");
    table.replaceChildren();
    for (const type of M.TYPES) {
      const stat = progress.types[type.id];
      if (!stat.c && !stat.w) continue;
      const row = document.createElement("tr");
      for (const text of [`L${type.level}`, type.label, `${stat.c}`, `${stat.w}`, stat.miss ? "にがて気味" : ""]) {
        const cell = document.createElement("td");
        cell.textContent = text;
        row.append(cell);
      }
      table.append(row);
    }
    $("type-stats-empty").classList.toggle("is-hidden", table.children.length > 0);
    $("type-stats-wrap").classList.toggle("is-hidden", table.children.length === 0);
  }

  function modeInputs() {
    const manual = input("mode").value === "manual";
    input("types").classList.toggle("is-disabled", !manual);
    input("types").querySelectorAll("input").forEach((box) => { box.disabled = !manual; });
    input("level").disabled = manual;
  }

  function renderSettings() {
    const settings = SETTINGS.sequenceGym;
    for (const key of ["mode", "cells", "blanks", "max"]) input(key).value = settings[key];
    input("level").value = String(progress.level);
    input("types").querySelectorAll("input").forEach((box) => { box.checked = settings.types.includes(box.value); });
    modeInputs();
    renderStats();
  }

  buildTypeChoices();
  input("mode").addEventListener("change", modeInputs);
  $("settings-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!parentLockSession.unlocked) return;
    const raw = {};
    for (const key of ["mode", "cells", "blanks", "max"]) raw[key] = input(key).value;
    raw.types = [...input("types").querySelectorAll("input:checked")].map((box) => box.value);
    const error = M.validate(raw);
    $("settings-feedback").textContent = error || "保存しました。次の数列ジムから反映します。";
    if (error) return;
    SETTINGS.sequenceGym = M.normalize(raw);
    const level = Number(input("level").value);
    if (raw.mode === "auto" && level !== progress.level) {
      progress.level = level;
      progress.streak = 0;
      saveProgress();
    }
    saveSettings();
    renderSettings();
  });
  $("hint-button").addEventListener("click", () => { if (!locked) openHint(); });
  $("check").addEventListener("click", check);
  $("next").addEventListener("click", () => { if (locked && state.activeMode === "sequence") next(); });
  // パソコンでは数字キー・矢印キー・Backspace・Enterでも答えられる
  document.addEventListener("keydown", (event) => {
    if (state.activeMode !== "sequence" || locked || event.target.closest?.("input, select, textarea")) return;
    const arrow = { ArrowUp: "up", ArrowDown: "down", ArrowRight: "right", ArrowLeft: "left" }[event.key];
    if (question.input === "pick" && arrow && question.choices.includes(arrow)) press(arrow);
    else if (question.input === "number" && /^[0-9]$/.test(event.key)) press(event.key);
    else if (question.input === "number" && event.key === "Backspace") press("back");
    else if (event.key === "Enter" && !$("check").disabled) check();
    else return;
    event.preventDefault();
  });
  window.sequenceGym = { enter, leave: () => { locked = true; }, renderSettings };
  renderSettings();
  const openLinkedMode = () => { if (location.hash === "#sequence") switchMode("sequence"); };
  window.addEventListener("hashchange", openLinkedMode);
  openLinkedMode();
})();
