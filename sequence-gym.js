"use strict";

(() => {
  const M = SequenceGymModel;
  const $ = (id) => document.getElementById(`sequence-${id}`);
  const input = (id) => document.getElementById(`set-sequence-${id}`);
  const PROGRESS_KEY = "riku10v2-sequence-progress";
  const MAX_DIGITS = 2;
  const INSTRUCTION = {
    fill: "すうじや かたちが、ある じゅんばんで ならんでいるよ。<br>あいている ところには、なにが はいるかな？",
    choose: "やくそくどおりに ならんでいるよ。<br>□に はいるものを したから えらぼう。",
    pair: "やくそくどおりに ならんでいるよ。<br>○と×に はいる くみあわせを えらぼう。",
    pick: "やくそくどおりに ならんでいる れつを ひとつ えらぼう。",
    judge: "やくそくどおりの れつには ○、<br>ちがう れつには × を つけよう。"
  };
  let question = null;
  let plan = null;
  let answers = {};
  let kept = new Set(); // まちがえたあとも のこす、あっていた ところ
  let active = null;
  let locked = true;
  let usedHint = false;
  let peeked = false; // こたえる まえに、じぶんで「ヒントを みる」を おした（れんしゅう あつかい）
  let hintLevel = 0;
  let misses = 0;
  let firstResult = null;
  let number = 0;
  let timers = [];
  let point = null; // 3だんめの ヒント（こたえは みせずに、みる ところを しめす）
  let progress = M.normalizeProgress();
  try { progress = M.normalizeProgress(JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}")); } catch {}
  const saveProgress = () => { try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch {} };

  const isRows = () => question.format === "rows";
  const reviewing = () => Boolean(question?.review);
  const say = (value) => M.wordOf(value);
  const filled = (index) => answers[index] !== undefined && answers[index] !== "";
  const nextEmpty = (from) => {
    const order = [...question.blanks.filter((i) => i > from), ...question.blanks.filter((i) => i <= from)];
    return order.find((i) => !filled(i) && !kept.has(i)) ?? from;
  };
  const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

  // すうじ・しるし・絵文字・●のカード を かく
  function token(value) {
    const count = M.dotCount(value);
    if (count === null) return document.createTextNode(M.textOf(value));
    const dots = document.createElement("span");
    dots.className = "sequence-dots";
    dots.style.setProperty("--dot-cols", count <= 4 ? 2 : 3);
    for (let i = 0; i < count; i += 1) dots.append(document.createElement("i"));
    return dots;
  }

  function enter() {
    const session = state.dojo.started ? state.dojo : state.weakness.started ? state.weakness : null;
    let preset = null;
    if (session?.target?.mode === "sequence") {
      preset = M.bankGet(localStorage, session.target.key);
      session.target = null;
    }
    if (!session) {
      state.dojo.target = null;
      state.weakness.target = null;
      number = 0;
      const tab = document.querySelector('[data-mode="sequence"]');
      tab.parentElement.scrollLeft = tab.offsetLeft - tab.parentElement.offsetLeft - (tab.parentElement.clientWidth - tab.clientWidth) / 2;
    }
    next(preset);
  }

  function renderLevel() {
    const auto = SETTINGS.sequenceGym.mode === "auto";
    $("level").textContent = reviewing() ? "ふくしゅう" : auto ? `レベル${progress.level}` : "えらんだ もんだい";
    const stars = $("stars");
    stars.replaceChildren();
    stars.classList.toggle("is-hidden", !auto || reviewing());
    if (!auto || reviewing()) return;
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

  function next(preset = null) {
    if (state.activeMode !== "sequence") return;
    clearTimers();
    point = null;
    const previous = question;
    if (preset) question = preset;
    else {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        question = M.createQuestion(SETTINGS.sequenceGym, progress, Math.random, previous?.type);
        if (M.keyOf(question) !== (previous && M.keyOf(previous))) break;
      }
    }
    plan = M.hintPlan(question);
    number += 1;
    locked = false;
    usedHint = false;
    peeked = false;
    hintLevel = 0;
    misses = 0;
    firstResult = null;
    answers = {};
    kept = new Set();
    active = question.blanks[0] ?? null;
    state.questionAt.sequence = Date.now();
    $("round").textContent = `${number}もんめ`;
    renderLevel();
    $("instruction").innerHTML = INSTRUCTION[isRows() ? question.rowMode : question.format || "fill"];
    $("board").classList.remove("is-answered");
    $("review").classList.add("is-hidden");
    $("check").classList.remove("is-hidden");
    $("feedback").textContent = "";
    $("feedback").className = "sequence-feedback";
    $("new").classList.toggle("is-hidden", !question.isNew);
    $("hint").classList.add("is-hidden");
    $("hint-button").textContent = "ヒントを みる";
    $("hint-button").classList.remove("is-hidden");
    // はじめて出る きまりは、ヒントを さいしょから 見せる（れんぞく せいかいには かぞえない）
    if (question.isNew) showHint(1);
    renderPad();
    render();
    renderMissionCaps();
  }

  /* ---------- こたえの ボタン ---------- */
  function renderPad() {
    const pad = $("pad");
    pad.replaceChildren();
    pad.className = "sequence-pad";
    if (isRows()) return;
    if (question.input === "pair") {
      pad.classList.add("is-pair");
      question.choices.forEach((pair) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "sequence-key sequence-pair-card";
        const labels = question.blanks.map((i) => question.labels[i]);
        pair.forEach((value, k) => {
          const line = document.createElement("span");
          const mark = document.createElement("b");
          mark.textContent = labels[k];
          line.append(mark, token(value));
          button.append(line);
        });
        button.setAttribute("aria-label", pair.map((value, k) => `${labels[k] === "○" ? "まる" : "ばつ"}は ${say(value)}`).join("、"));
        button.addEventListener("click", () => press(pair));
        pad.append(button);
      });
      return;
    }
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
        button.append(token(key));
        if (picking) button.setAttribute("aria-label", say(key));
      }
      button.addEventListener("click", () => press(key));
      pad.append(button);
    }
  }

  function press(key) {
    if (locked) return;
    if (question.input === "pair") {
      question.blanks.forEach((index, k) => { answers[index] = key[k]; });
    } else if (active === null || kept.has(active)) {
      return;
    } else if (question.input === "pick") {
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

  /* ---------- ならびの ひょうじ ---------- */
  // ヒントの わく（1だんめ）・いろの まとまり（2だんめ）を マスに つける
  function decorate(cell, index, cellPlan, level, cols = Infinity, cellPoint = null) {
    const frame = cellPlan.frame || [];
    if (level >= 1 && frame.includes(index)) {
      cell.classList.add("is-frame");
      // 2だんに おった ときは、だんの はしでも わくを とじる
      if (!frame.includes(index - 1) || index % cols === 0) cell.classList.add("is-frame-start");
      if (!frame.includes(index + 1) || index % cols === cols - 1) cell.classList.add("is-frame-end");
    }
    const bands = cellPlan.bands;
    if (bands && (level >= 2 || (level >= 1 && cellPlan.lines)) && bands[index] >= 0) {
      cell.classList.add(bands[index] % 2 ? "is-band-b" : "is-band-a");
    }
    if (cellPoint?.positions) cell.dataset.pos = cellPoint.positions[index];
    if (cellPoint?.cells.includes(index)) cell.classList.add("is-point");
  }

  // 3だんめの ヒントで みる、いま えらんでいる あいている ところ
  const hintTarget = () => (active !== null && question.blanks.includes(active) && !kept.has(active) ? active : question.blanks.find((i) => !kept.has(i)));

  function hintText() {
    const texts = hintLevel >= 3 && point ? [plan.text2, point.text] : [plan.text1, hintLevel >= 2 ? plan.text2 : ""];
    $("hint").textContent = `ヒント… ${texts.filter(Boolean).join(" ")}`;
  }

  function render() {
    point = hintLevel >= 3 && !locked ? M.pointHint(question, hintTarget(), [...kept]) : null;
    if (point) hintText();
    if (isRows()) renderRows();
    else renderStrip();
    const complete = isRows()
      ? question.rowMode === "pick" ? answers.row !== undefined : question.rows.every((_, i) => answers[i] !== undefined)
      : question.blanks.every((i) => filled(i));
    $("check").disabled = locked || !complete;
    $("pad").querySelectorAll("button").forEach((button) => { button.disabled = locked; });
    $("pad").classList.toggle("is-hidden", locked || isRows());
    $("status").classList.toggle("is-hidden", locked);
    $("status").textContent = locked ? "" : complete
      ? "できたら、こたえあわせ！"
      : isRows() ? "れつを よく みて えらんでね。" : question.blanks.length > 1 && question.input !== "pair" ? "あいている ところを タップして えらべるよ。" : "したの ボタンから えらんでね。";
  }

  function renderStrip() {
    const strip = $("strip");
    strip.classList.remove("is-hidden");
    $("rows").classList.add("is-hidden");
    $("rows").replaceChildren();
    strip.replaceChildren();
    strip.classList.remove("is-split", "is-popping");
    strip.style.removeProperty("grid-template-columns");
    const n = question.values.length;
    const cols = n > 10 ? Math.ceil(n / 2) : n;
    strip.style.setProperty("--sequence-cells", cols);
    strip.classList.toggle("is-wrapped", n > 10);
    const result = locked ? M.grade(question, answers) : null;
    question.values.forEach((value, index) => {
      const cell = document.createElement("div");
      cell.className = "sequence-cell";
      cell.dataset.index = index;
      if (question.input !== "number") cell.classList.add("is-symbol");
      decorate(cell, index, plan, hintLevel, cols, point);
      strip.append(cell);
      if (!question.blanks.includes(index)) {
        cell.append(token(value));
        cell.setAttribute("aria-label", say(value));
        return;
      }
      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = "sequence-slot";
      cell.append(slot);
      const mark = question.labels?.[index];
      if (mark) slot.dataset.mark = mark;
      const shown = result || kept.has(index);
      if (shown) {
        const right = result ? result.results.find((r) => r.index === index)?.correct : true;
        slot.classList.add(right && firstResult !== false ? "is-correct" : right ? "is-fixed" : "is-wrong");
        slot.append(token(value));
        if (result && !right) {
          const given = document.createElement("span");
          given.className = "sequence-slot-given";
          given.textContent = filled(index) ? M.textOf(answers[index]) : "?";
          slot.append(given);
        }
        slot.setAttribute("aria-label", `こたえは ${say(value)}`);
        slot.disabled = true;
        return;
      }
      if (filled(index)) slot.append(token(answers[index]));
      else if (mark) slot.textContent = mark;
      slot.classList.toggle("is-active", index === active && question.input !== "pair");
      slot.setAttribute("aria-pressed", String(index === active));
      slot.setAttribute("aria-label", `${mark ? `${mark === "○" ? "まる" : "ばつ"}の ` : ""}あいている ところ${filled(index) ? `、いまは ${say(answers[index])}` : ""}`);
      slot.addEventListener("click", () => {
        if (locked) return;
        active = index;
        render();
      });
    });
  }

  function renderRows() {
    $("strip").classList.add("is-hidden");
    $("strip").replaceChildren();
    const holder = $("rows");
    holder.classList.remove("is-hidden");
    holder.replaceChildren();
    const result = locked ? M.grade(question, answers) : null;
    question.rows.forEach((row, r) => {
      const wrap = document.createElement("div");
      wrap.className = "sequence-row";
      const picked = question.rowMode === "pick" && answers.row === r;
      const strip = document.createElement(question.rowMode === "pick" ? "button" : "div");
      strip.className = "sequence-strip sequence-row-strip";
      strip.style.setProperty("--sequence-cells", row.values.length);
      if (question.rowMode === "pick") {
        strip.type = "button";
        strip.setAttribute("aria-pressed", String(picked));
        strip.setAttribute("aria-label", `${r + 1}ばんめの れつ`);
        strip.classList.toggle("is-picked", picked);
        strip.disabled = locked;
        strip.addEventListener("click", () => {
          if (locked) return;
          answers.row = r;
          render();
        });
      }
      row.values.forEach((value, index) => {
        const cell = document.createElement("span");
        cell.className = "sequence-cell is-symbol";
        decorate(cell, index, plan.rows[r], hintLevel);
        if (locked && index === row.broken) cell.classList.add("is-broken");
        cell.append(token(value));
        strip.append(cell);
      });
      wrap.append(strip);
      if (question.rowMode === "judge") {
        const marks = document.createElement("div");
        marks.className = "sequence-judge";
        for (const [value, text, word] of [[true, "○", "まる"], [false, "×", "ばつ"]]) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "sequence-judge-button";
          button.textContent = text;
          button.setAttribute("aria-label", `${r + 1}ばんめの れつに ${word}`);
          button.setAttribute("aria-pressed", String(answers[r] === value));
          button.disabled = locked;
          button.addEventListener("click", () => {
            if (locked) return;
            answers[r] = value;
            render();
          });
          marks.append(button);
        }
        wrap.append(marks);
      }
      if (result) {
        const verdict = document.createElement("span");
        verdict.className = `sequence-row-verdict ${row.ok ? "is-ok" : "is-ng"}`;
        verdict.textContent = row.ok ? "○ やくそくどおり" : "× ここが ちがう";
        wrap.append(verdict);
      }
      holder.append(wrap);
    });
  }

  /* ---------- ヒント ---------- */
  // 1だんめ：わく、2だんめ：いろわけと きまりの ことば、3だんめ（3かいめ いこう）：みる ところ。こたえは みせない
  function showHint(level) {
    hintLevel = Math.max(hintLevel, Math.min(3, level));
    usedHint = true;
    hintText();
    $("hint").classList.remove("is-hidden");
    $("hint-button").textContent = "もっと ヒント";
    $("hint-button").classList.toggle("is-hidden", hintLevel >= 2);
  }

  // 1かいめの こたえあわせの けっかを、ほかの ジムと おなじ きろく・ふくしゅうに いれる。
  // こたえる まえに じぶんで ヒントを みて せいかいした ときは れんしゅう あつかいで、
  // せいかいの かず（ミッション・コイン・ポケモン・せいせき・★）にも、ふくしゅうの「できた」にも かぞえない
  function recordFirst(correct) {
    if (correct && peeked) return false;
    const key = M.keyOf(question);
    if (!correct) M.bankPut(localStorage, question);
    const result = M.recordResult(progress, SETTINGS.sequenceGym, question.type, correct, usedHint, reviewing());
    progress = result.progress;
    saveProgress();
    recordExternalAnswer("sequence", key, correct);
    if (correct) {
      registerCorrect("sequence");
      if (state.dojo.started) queueMasterBallCelebration();
    } else {
      registerWrong("sequence");
    }
    renderStats();
    return result.levelUp;
  }

  function check() {
    if (locked || state.activeMode !== "sequence" || $("check").disabled) return;
    const grade = M.grade(question, answers);
    let levelUp = false;
    if (firstResult === null) {
      firstResult = grade.correct;
      levelUp = recordFirst(grade.correct);
    }
    if (grade.correct) {
      finish(firstResult ? "first" : "retry", levelUp);
      return;
    }
    misses += 1;
    playTone("try");
    // あっていた ところは のこし、ちがう ところだけ やりなおす
    if (isRows()) {
      if (question.rowMode === "pick") delete answers.row;
      else grade.results.forEach((r) => { if (!r.correct) delete answers[r.row]; });
    } else if (question.input === "pair" || question.format === "choose") {
      answers = {};
    } else {
      grade.results.forEach((r) => {
        if (r.correct) kept.add(r.index);
        else delete answers[r.index];
      });
      active = question.blanks.find((i) => !kept.has(i)) ?? null;
    }
    showHint(misses);
    $("feedback").className = "sequence-feedback is-miss";
    $("feedback").textContent = misses === 1
      ? "おしい！ わくの なかを よく みて、もういちど やってみよう！"
      : misses === 2
        ? "もうすこし！ おなじ いろの まとまりを くらべて みてね。もういちど！"
        : "あきらめないで！ ヒントの ところを よく みれば、きっと みつかるよ。もういちど！";
    $("strip").classList.remove("is-shake");
    void $("strip").offsetWidth;
    $("strip").classList.add("is-shake");
    renderLevel();
    render();
  }

  /* ---------- とけたとき：くっついていた マスが、まとまりごとに まえに でてきて わかれる ---------- */
  const POP_STEP_MS = 170; // まとまりごとの じかんの ずれ
  const WAVE_STEP_MS = 70; // まとまりが ない ならびは 1マスずつ

  function splitStrip(strip, groups, recolor, wrapped = false) {
    const cells = [...strip.children];
    if (!cells.length) return;
    strip.classList.add("is-popping");
    if (!groups) {
      cells.forEach((cell, i) => {
        cell.style.setProperty("--pop-delay", `${i * WAVE_STEP_MS}ms`);
        cell.classList.add("is-pop");
      });
      return;
    }
    const order = [...new Set(groups)];
    const tracks = [];
    cells.forEach((cell, i) => {
      // ヒントの わくは もう いらない（まとまりの いろが にごらないように）
      cell.classList.remove("is-frame", "is-frame-start", "is-frame-end", "is-point");
      const g = order.indexOf(groups[i]);
      const start = i > 0 && groups[i] !== groups[i - 1];
      const end = i < cells.length - 1 && groups[i] !== groups[i + 1];
      cell.classList.toggle("is-group-start", start || i === 0);
      cell.classList.toggle("is-group-end", end || i === cells.length - 1);
      if (recolor) {
        cell.classList.remove("is-band-a", "is-band-b");
        cell.classList.add(g % 2 ? "is-band-b" : "is-band-a");
      }
      cell.style.setProperty("--pop-delay", `${g * POP_STEP_MS}ms`);
      cell.classList.add("is-pop");
      if (start) tracks.push("var(--split-gap)");
      tracks.push("minmax(0, 1fr)");
      cell.style.gridColumn = String(tracks.length);
    });
    // 2だんに おった ながい ならびは、すきまを あけずに まえに でる うごき だけ
    if (wrapped) {
      cells.forEach((cell) => cell.style.removeProperty("grid-column"));
      return;
    }
    strip.style.gridTemplateColumns = tracks.join(" ");
    void strip.offsetWidth; // すきま 0 の じょうたいを いちど かいてから ひろげる
    strip.classList.add("is-split");
  }

  function splitIntoGroups() {
    const plan = M.groupsOf(question);
    if (isRows()) {
      [...$("rows").querySelectorAll(".sequence-row-strip")].forEach((strip, r) => {
        if (plan.rows[r]) splitStrip(strip, plan.rows[r], plan.recolor);
      });
      return;
    }
    splitStrip($("strip"), plan.groups, plan.recolor, question.values.length > 10);
  }

  function finish(kind, levelUp = false) {
    locked = true;
    hintLevel = Math.max(hintLevel, 2);
    render();
    renderLevel();
    $("check").classList.add("is-hidden");
    $("hint-button").classList.add("is-hidden");
    $("hint").classList.add("is-hidden");
    $("new").classList.add("is-hidden");
    let message;
    if (kind === "first") {
      message = question.isNew ? "せいかい！ あたらしい きまりも わかったね！" : "せいかい！ きまりを みつけたね！";
      if (peeked) message = "できたね！ ヒントを みたので、この もんだいは れんしゅう だよ。つぎは ヒントなしで やってみよう！";
      else if (usedHint && !reviewing() && SETTINGS.sequenceGym.mode === "auto" && !question.isNew) message += " つぎは ヒントなしで ★を あつめよう！";
      if (levelUp) message = `レベルアップ！ レベル${progress.level}に なったよ！ あたらしい きまりが でてくるよ！`;
    } else {
      message = "できたね！ ヒントで きまりが わかったね。";
    }
    if (kind !== "first" && !reviewing()) message += " まちがえた もんだいは「ふくしゅう」に はいったよ。";
    $("feedback").textContent = message;
    $("feedback").className = "sequence-feedback is-good";
    $("feedback").classList.toggle("is-levelup", levelUp);
    $("explanation").textContent = plan.text2;
    renderChips();
    $("review").classList.remove("is-hidden");
    $("board").classList.add("is-answered");
    splitIntoGroups();
    // とけたら「なぞが とけた！」ジングル（ふつうの正解音の かわり）。
    // レベルアップの キラキラは、ジングルが おわってから つなげる
    const length = playSolvedJingle();
    if (levelUp) setTimeout(() => playTone("shiny"), Math.round(length * 1000));
    if (typeof burstConfetti === "function" && (levelUp || (kind === "first" && !peeked))) burstConfetti(levelUp ? 40 : 14);
    renderMissionCaps();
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

  function goNext() {
    if (!locked || state.activeMode !== "sequence") return;
    clearTimers();
    if (state.dojo.started) nextDojoQuestion();
    else if (state.weakness.started) nextEndlessQuestion();
    else next();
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
  $("hint-button").addEventListener("click", () => {
    if (locked) return;
    if (firstResult === null && !peeked) {
      peeked = true;
      $("feedback").className = "sequence-feedback";
      $("feedback").textContent = "ヒントを みたので、この もんだいは れんしゅう だよ（せいかいの かずには はいらないよ）。";
    }
    showHint(hintLevel + 1);
    render();
  });
  $("check").addEventListener("click", check);
  $("next").addEventListener("click", goNext);
  // パソコンでは数字キー・矢印キー・Backspace・Enterでも答えられる
  document.addEventListener("keydown", (event) => {
    if (state.activeMode !== "sequence" || locked || !question || event.target.closest?.("input, select, textarea")) return;
    const arrow = { ArrowUp: "up", ArrowDown: "down", ArrowRight: "right", ArrowLeft: "left" }[event.key];
    if (question.input === "pick" && arrow && question.choices.includes(arrow)) press(arrow);
    else if (question.input === "number" && /^[0-9]$/.test(event.key)) press(event.key);
    else if (question.input === "number" && event.key === "Backspace") press("back");
    else if (event.key === "Enter" && !$("check").disabled) check();
    else return;
    event.preventDefault();
  });
  // current は いま出ている問題（ブラウザでの動作確認用）
  window.sequenceGym = { enter, leave: () => { locked = true; clearTimers(); }, renderSettings, current: () => question };
  renderSettings();
  const openLinkedMode = () => { if (location.hash === "#sequence") switchMode("sequence"); };
  window.addEventListener("hashchange", openLinkedMode);
  openLinkedMode();
})();
