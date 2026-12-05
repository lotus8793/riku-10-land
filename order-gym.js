"use strict";

(() => {
  const $ = (id) => document.getElementById(`order-${id}`);
  const input = (id) => document.getElementById(`set-order-${id}`);
  const SYMBOL = { circle: "○", cross: "×" };
  const WORD = { small: "ちいさい", large: "おおきい" };
  const STATS_KEY = "riku10v2-order-stats";
  let question = null;
  let selections = {};
  let activeMark = "circle";
  let locked = true;
  let number = 0;
  let stats = { c: 0, w: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(STATS_KEY) || "{}");
    for (const key of ["c", "w"]) if (Number.isSafeInteger(saved?.[key]) && saved[key] >= 0) stats[key] = saved[key];
  } catch {}

  function enter() {
    state.dojo.started = false;
    state.dojo.target = null;
    state.weakness.started = false;
    state.weakness.target = null;
    number = 0;
    next();
    const tab = document.querySelector('[data-mode="order"]');
    tab.parentElement.scrollLeft = tab.offsetLeft - tab.parentElement.offsetLeft - (tab.parentElement.clientWidth - tab.clientWidth) / 2;
  }

  function next() {
    if (state.activeMode !== "order") return;
    const previous = question?.numbers.join(",");
    for (let attempt = 0; attempt < 4; attempt += 1) {
      question = OrderGymModel.createQuestion(SETTINGS.orderGym);
      if (question.numbers.join(",") !== previous) break;
    }
    number += 1;
    locked = false;
    selections = {};
    activeMark = question.targets[0].mark;
    $("round").textContent = `${number}もんめ`;
    $("board").classList.remove("is-answered");
    $("review").classList.add("is-hidden");
    $("check").classList.remove("is-hidden");
    $("check").disabled = true;
    $("feedback").textContent = "";
    $("feedback").className = "order-feedback";
    document.querySelector(".order-selection-note").classList.toggle("is-hidden", question.targets.length === 1);
    $("targets").replaceChildren();
    for (const target of question.targets) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `order-target is-${target.mark}`;
      button.dataset.mark = target.mark;
      const symbol = document.createElement("span");
      symbol.className = "order-target-symbol";
      symbol.textContent = SYMBOL[target.mark];
      const text = document.createElement("span");
      text.className = "order-target-copy";
      const rank = document.createElement("strong");
      rank.textContent = `${target.rank}ばんめに`;
      const description = document.createElement("span");
      description.textContent = `${WORD[target.direction]} かずに ${SYMBOL[target.mark]}`;
      text.append(rank, description);
      button.append(symbol, text);
      button.addEventListener("click", () => {
        if (locked) return;
        activeMark = target.mark;
        renderSelections();
      });
      $("targets").append(button);
    }
    $("numbers").replaceChildren();
    $("numbers").dataset.count = question.numbers.length;
    $("numbers").style.setProperty("--order-columns", question.numbers.length > 6 ? 5 : question.numbers.length);
    $("numbers").style.setProperty("--order-total", question.numbers.length);
    for (const [index, value] of question.numbers.entries()) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "order-number";
      button.dataset.index = index;
      button.dataset.value = value;
      const text = document.createElement("span");
      text.className = "order-number-value";
      text.textContent = value;
      const marks = document.createElement("span");
      marks.className = "order-number-marks";
      button.append(text, marks);
      button.addEventListener("click", () => {
        if (locked) return;
        if (selections[activeMark] === index) delete selections[activeMark];
        else {
          selections[activeMark] = index;
          const unfilled = question.targets.find((t) => selections[t.mark] === undefined);
          if (unfilled) activeMark = unfilled.mark;
        }
        renderSelections();
      });
      $("numbers").append(button);
    }
    renderSelections();
    renderMissionCaps();
  }

  function renderSelections() {
    const complete = question.targets.every((t) => selections[t.mark] !== undefined);
    $("check").disabled = !complete || locked;
    $("targets").querySelectorAll("button").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.mark === activeMark));
      button.classList.toggle("has-selection", selections[button.dataset.mark] !== undefined);
      button.disabled = locked;
    });
    $("numbers").querySelectorAll("button").forEach((button, index) => {
      const marks = question.targets.filter((t) => selections[t.mark] === index);
      const holder = button.querySelector(".order-number-marks");
      holder.replaceChildren();
      for (const target of marks) {
        const symbol = document.createElement("span");
        symbol.className = `order-selected-mark is-${target.mark}`;
        symbol.textContent = SYMBOL[target.mark];
        holder.append(symbol);
      }
      button.classList.toggle("is-selected", marks.length > 0);
      button.disabled = locked;
      button.setAttribute("aria-label", `${question.numbers[index]}${marks.length ? `、${marks.map((t) => SYMBOL[t.mark]).join("と")}をつけた` : ""}`);
    });
    $("hint").textContent = locked ? "" : complete ? "しるしを かくにんして、こたえあわせ！" : `${SYMBOL[activeMark]}を つける かずを タップしてね。`;
    $("hint").classList.toggle("is-hidden", locked);
    document.querySelector(".order-selection-note").classList.toggle("is-hidden", locked || question.targets.length === 1);
  }

  function check() {
    if (locked || state.activeMode !== "order" || question.targets.some((t) => selections[t.mark] === undefined)) return;
    locked = true;
    const grade = OrderGymModel.grade(question, selections);
    stats[grade.correct ? "c" : "w"] += 1;
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    renderSelections();
    $("check").classList.add("is-hidden");
    $("feedback").textContent = grade.correct ? "せいかい！ じゅんばんが わかったね！" : "おしい！ じゅんばんに ならべて みてみよう。";
    $("feedback").classList.add(grade.correct ? "is-good" : "is-miss");
    $("explanations").replaceChildren();
    for (const target of grade.results) {
      const card = document.createElement("div");
      card.className = `order-explanation is-${target.mark}`;
      const title = document.createElement("p");
      title.textContent = `${SYMBOL[target.mark]} ${WORD[target.direction]}ほうから ${target.rank}ばんめは ${target.answer}`;
      const list = document.createElement("ol");
      list.className = "order-sorted";
      for (const [index, value] of target.sorted.entries()) {
        const item = document.createElement("li");
        const rank = document.createElement("span");
        rank.textContent = `${index + 1}ばん`;
        const text = document.createElement("strong");
        text.textContent = value;
        item.append(rank, text);
        if (index + 1 === target.rank) item.classList.add("is-answer");
        list.append(item);
      }
      card.append(title, list);
      $("explanations").append(card);
    }
    $("review").classList.remove("is-hidden");
    $("board").classList.add("is-answered");
    if (grade.correct) registerCorrect("order");
    else registerWrong("order");
    playTone(grade.correct ? "good" : "try");
  }

  function rankOptions(select, count, value) {
    select.replaceChildren();
    for (let rank = 1; rank <= count; rank += 1) select.add(new Option(`${rank}番目`, String(rank)));
    select.add(new Option("毎回ランダム", "random"));
    select.value = value === "random" ? "random" : String(Math.max(1, Math.min(count, Number(value) || 1)));
  }

  function taskInputs() {
    for (const mark of ["circle", "cross"]) {
      const disabled = input("task").value !== "both" && input("task").value !== mark;
      input(`${mark}-rank`).disabled = disabled;
      input(`${mark}-direction`).disabled = disabled;
    }
  }

  function renderSettings() {
    const settings = SETTINGS.orderGym;
    for (const key of ["min", "max", "count", "task"]) input(key).value = settings[key];
    for (const mark of ["circle", "cross"]) {
      rankOptions(input(`${mark}-rank`), settings.count, settings[`${mark}Rank`]);
      input(`${mark}-direction`).value = settings[`${mark}Direction`];
    }
    taskInputs();
  }

  input("count").addEventListener("change", () => {
    const count = Number(input("count").value);
    if (!Number.isInteger(count) || count < 3 || count > 10) return;
    for (const mark of ["circle", "cross"]) {
      const select = input(`${mark}-rank`);
      rankOptions(select, count, select.value);
    }
  });
  input("task").addEventListener("change", taskInputs);
  $("settings-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!parentLockSession.unlocked) return;
    const raw = {};
    for (const key of ["min", "max", "count", "task"]) raw[key] = input(key).value;
    for (const mark of ["circle", "cross"]) {
      raw[`${mark}Rank`] = input(`${mark}-rank`).value;
      raw[`${mark}Direction`] = input(`${mark}-direction`).value;
    }
    const error = OrderGymModel.validate(raw);
    $("settings-feedback").textContent = error || "保存しました。次のじゅんばんジムから反映します。";
    if (error) return;
    SETTINGS.orderGym = OrderGymModel.normalize(raw);
    saveSettings();
    renderSettings();
  });
  $("check").addEventListener("click", check);
  $("next").addEventListener("click", () => { if (locked && state.activeMode === "order") next(); });
  window.orderGym = { enter, leave: () => { locked = true; }, renderSettings };
  renderSettings();
  const openLinkedMode = () => { if (location.hash === "#order") switchMode("order"); };
  window.addEventListener("hashchange", openLinkedMode);
  openLinkedMode();
})();
