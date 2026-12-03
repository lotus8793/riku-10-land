"use strict";

(() => {
  const $ = (id) => document.getElementById(`battle-${id}`);
  const STORAGE_KEY = "riku10v2-cardbattle-stats";
  const POKEMON = [
    { id: 25, name: "ピカチュウ", color: "#e7b941", tint: "#fff1a5" },
    { id: 7, name: "ゼニガメ", color: "#64a6cc", tint: "#d4edf3" },
    { id: 4, name: "ヒトカゲ", color: "#db9160", tint: "#ffe0b5" },
    { id: 1, name: "フシギダネ", color: "#7aab70", tint: "#e1efbe" },
    { id: 133, name: "イーブイ", color: "#ba9c72", tint: "#eee0bf" }
  ];
  // Card frame colours by type: [accent, tint].
  const TYPE_COLORS = {
    electric: ["#e7b941", "#fff1a5"], fire: ["#db9160", "#ffe0b5"], water: ["#64a6cc", "#d4edf3"],
    grass: ["#7aab70", "#e1efbe"], normal: ["#ba9c72", "#eee0bf"], psychic: ["#c87aa8", "#f6dcea"],
    ice: ["#7cc4cf", "#e0f5f6"], fighting: ["#c0765a", "#f3d9cc"], flying: ["#8fa7d6", "#e3eaf8"],
    poison: ["#9a72b4", "#eadcf2"], ground: ["#c4a05a", "#f2e4c0"], bug: ["#9cb04a", "#ebf0c8"],
    rock: ["#a89668", "#ece4cc"], ghost: ["#7a6fa8", "#dfdaf0"], dragon: ["#6f7fc8", "#dde2f6"],
    dark: ["#7a6a5e", "#e2dad3"], steel: ["#8fa3ad", "#e3eaee"], fairy: ["#de92b4", "#fbe2ee"]
  };
  // Bright colours for the attack effect by the partner's type.
  const FX_COLORS = {
    electric: "#ffe14d", fire: "#ff7a3d", water: "#4fb6ff", grass: "#5fd35a", normal: "#ffd9a0",
    psychic: "#ff7ac8", ice: "#8ff0ff", fighting: "#ff8a5c", flying: "#a9c4ff", poison: "#c77dff",
    ground: "#e8b75a", bug: "#b8dc3c", rock: "#d9c080", ghost: "#a58cff", dragon: "#8a9cff",
    dark: "#b08a78", steel: "#cfe0ea", fairy: "#ffa8d4"
  };
  const HIT_AT = 420;
  const TYPE_MOVES = {
    electric: "10まんボルト", fire: "かえんほうしゃ", water: "みずでっぽう",
    grass: "はっぱカッター", normal: "たいあたり", psychic: "サイコキネシス",
    ice: "れいとうビーム", fighting: "はどうだん", flying: "つばさでうつ",
    poison: "ヘドロばくだん", ground: "じしん", bug: "シザークロス",
    rock: "いわおとし", ghost: "シャドーボール", dragon: "りゅうのいぶき",
    dark: "あくのはどう", steel: "アイアンヘッド", fairy: "ムーンフォース"
  };
  // Only subtraction for now: on real cards, adding to HP is only healing.
  // The addition paths stay so a healing mode can bring them back.
  const kind = "minus";
  let moveName = "10まんボルト";
  let deck = [];
  let index = 0;
  let correct = 0;
  let missed = [];
  let results = [];
  let phase = "idle";
  let lastOpponent = null;
  let upcoming = null;
  let playerId = 25;
  let hitTimer = null;
  let progress = {};
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) progress = saved;
  } catch {}

  function typeOf(id) {
    return typeof RUN_FORMS !== "undefined" ? RUN_FORMS[id]?.[3] : null;
  }

  function cardSpecies(id) {
    const bundled = POKEMON.find((p) => p.id === id);
    if (bundled) return bundled;
    const [color, tint] = TYPE_COLORS[typeOf(id)] || [];
    return { id, name: STICKERS.find((s) => s.id === id)?.name || "ポケモン", color, tint };
  }

  function cardImage(id, shiny = false) {
    if (shiny) return stickerImageUrl(id, true);
    return POKEMON.some((p) => p.id === id) ? `battle-art/${id}.png` : stickerImageUrl(id);
  }

  // Any Pokémon from the zukan can be the opponent. Offline, stick to the
  // bundled five so the card never shows a missing picture.
  function pickOpponent() {
    const pool = (navigator.onLine ? STICKERS : POKEMON).filter((p) => p.id !== lastOpponent && p.id !== playerId);
    const id = pool[Math.floor(Math.random() * pool.length)].id;
    new Image().src = cardImage(id);
    return id;
  }

  function pokemonCard(side, species, shiny = false) {
    const card = $(`${side}-card`);
    card.style.setProperty("--card-accent", species.color || "#c5a950");
    card.style.setProperty("--card-tint", species.tint || "#f1e7c1");
    $(`${side}-name`).textContent = species.name;
    const img = $(`${side}-image`);
    img.alt = species.name;
    img.onerror = () => {
      img.onerror = null;
      img.src = "icon-192.png";
    };
    img.src = cardImage(species.id, shiny);
  }

  // The left card is always the partner chosen in the zukan (shiny if that
  // one was caught shiny); Pikachu until a partner is chosen.
  function setupPlayer() {
    const caught = state.caught[state.partner];
    const owned = STICKERS.some((s) => s.id === state.partner) && (caught?.n || 0) + (caught?.s || 0) > 0;
    playerId = owned ? state.partner : 25;
    pokemonCard("player", cardSpecies(playerId), owned && (caught.s || 0) > 0);
    moveName = TYPE_MOVES[typeOf(playerId)] || (playerId === 25 ? "10まんボルト" : "たいあたり");
  }

  // Damage counters (ダメカン) come in 100, 50 and 10, so 60 damage is a
  // 50 and a 10 dropped onto the opponent's card.
  const COUNTER_VALUES = [100, 50, 10];
  function counterSet(amount) {
    return COUNTER_VALUES.flatMap((value) => {
      const n = Math.floor(amount / value);
      amount -= n * value;
      return Array(n).fill(value);
    });
  }

  // "50と10", "10が4こ", "50と10が4こ", "10が1こ"
  function describeCounters(amount) {
    const set = counterSet(amount);
    if (set.length === 1) return `${set[0]}が1こ`;
    return COUNTER_VALUES.filter((v) => set.includes(v)).map((v) => {
      const n = set.filter((x) => x === v).length;
      return n > 1 ? `${v}が${n}こ` : `${v}`;
    }).join("と");
  }

  // Each attack is its own wave; a second attack lands after a short pause.
  function placeCounters(waves, delay = 0) {
    const damage = $("damage");
    damage.replaceChildren();
    let i = 0;
    waves.forEach((amount, wave) => {
      if (wave) {
        const plus = document.createElement("span");
        plus.className = "battle-dmg-plus";
        plus.textContent = "＋";
        plus.style.setProperty("--delay", `${delay + i * 90 + 150}ms`);
        damage.append(plus);
      }
      counterSet(amount).forEach((value) => {
        const counter = document.createElement("span");
        counter.className = "battle-dmg";
        counter.dataset.value = value;
        counter.textContent = value;
        counter.style.setProperty("--r", `${(i * 37 % 25) - 12}deg`);
        counter.style.setProperty("--delay", `${delay + i * 120 + wave * 250}ms`);
        damage.append(counter);
        i += 1;
      });
    });
    const total = waves.reduce((sum, amount) => sum + amount, 0);
    damage.setAttribute("aria-label", total ? `ダメカン ${waves.map(describeCounters).join("、さらに ")}（${total}ダメージ）` : "ダメカン なし");
  }

  // The partner lunges, the move name flashes across the field, the move
  // flies to the opponent (a bolt from the sky for electric types) and the
  // hit fills the field with light, rings and sparks as the counters land.
  function attackEffect(damage) {
    const color = FX_COLORS[typeOf(playerId)] || "#ffe14d";
    const arena = $("arena");
    const layer = $("arena-fx");
    const art = $("fx");
    [layer, art].forEach((el) => {
      el.replaceChildren();
      el.style.setProperty("--fx", color);
    });
    const box = arena.getBoundingClientRect();
    const from = $("player-card").getBoundingClientRect();
    const to = $("opponent-image").parentElement.getBoundingClientRect();
    const x0 = from.left + from.width / 2 - box.left;
    const y0 = from.top + from.height * .42 - box.top;
    const x1 = to.left + to.width / 2 - box.left;
    const y1 = to.top + to.height / 2 - box.top;
    const add = (parent, className, style = {}, text = "") => {
      const el = document.createElement(className === "bfx-bolt" ? "div" : "i");
      el.className = className;
      Object.entries(style).forEach(([key, value]) => el.style.setProperty(key, value));
      if (text) el.textContent = text;
      parent.append(el);
      return el;
    };
    add(layer, "bfx-banner", {}, `${moveName}！`);
    if (typeOf(playerId) === "electric") {
      // Two jagged bolts drop onto the opponent just before the hit.
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "bfx-bolts");
      svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
      [0, 1].forEach((n) => {
        let x = x1 + (n ? 26 : -14);
        let points = `${x},-10`;
        const steps = 7;
        for (let i = 1; i <= steps; i += 1) {
          x = i === steps ? x1 : x1 + (Math.random() - .5) * 46;
          points += ` ${x},${-10 + (y1 + 10) * i / steps}`;
        }
        const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
        line.setAttribute("points", points);
        line.setAttribute("class", n ? "bfx-bolt-thin" : "bfx-bolt-main");
        svg.append(line);
      });
      layer.append(svg);
    } else {
      add(layer, "bfx-orb", { "--x0": `${x0}px`, "--y0": `${y0}px`, "--dx": `${x1 - x0}px`, "--dy": `${y1 - y0}px` });
    }
    add(layer, "bfx-flash");
    add(layer, "bfx-star", { "--x": `${x1}px`, "--y": `${y1}px` });
    for (let i = 0; i < 3; i += 1) add(layer, "bfx-ring", { "--x": `${x1}px`, "--y": `${y1}px`, "--d": `${HIT_AT + i * 120}ms` });
    for (let i = 0; i < 18; i += 1) {
      add(layer, "bfx-spark", { "--x": `${x1}px`, "--y": `${y1}px`, "--a": `${i * 20 + Math.random() * 10}deg`, "--len": `${90 + Math.random() * 70}px` });
    }
    add(layer, "bfx-number", { "--x": `${x1}px`, "--y": `${y1}px` }, `−${damage}`);
    add(art, "battle-fx-flash");
  }

  function renderDots() {
    $("round-dots").replaceChildren();
    deck.forEach((_, i) => {
      const dot = document.createElement("span");
      dot.className = "battle-round-dot";
      if (i === index && phase === "question") dot.classList.add("is-current");
      if (results[i] !== undefined) dot.classList.add(results[i] ? "is-correct" : "is-miss");
      dot.textContent = results[i] === undefined ? i + 1 : results[i] ? "★" : "↻";
      dot.setAttribute("aria-label", `${i + 1}もんめ：${results[i] === undefined ? "これから" : results[i] ? "せいかい" : "もういちど"}`);
      $("round-dots").append(dot);
    });
  }

  function enter() {
    setupPlayer();
    upcoming = pickOpponent();
    const tab = qs('[data-mode="cardbattle"]');
    const tabs = tab.parentElement;
    tabs.scrollLeft = tab.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - tab.clientWidth) / 2;
    start();
  }

  function start(review = null) {
    deck = review || CardBattleModel.createDeck(kind, simpleProblems, minusProblems);
    index = 0;
    correct = 0;
    missed = [];
    results = [];
    $("result").classList.add("is-hidden");
    $("question").classList.remove("is-hidden");
    nextQuestion();
  }

  function nextQuestion() {
    if (state.activeMode !== "cardbattle") return;
    phase = "question";
    const q = deck[index];
    lastOpponent = upcoming ?? pickOpponent();
    pokemonCard("opponent", cardSpecies(lastOpponent));
    // Pick and preload the next opponent while this question is on screen.
    upcoming = pickOpponent();
    $("arena").dataset.phase = "question";
    $("round").textContent = `${index + 1} / ${deck.length} もん`;
    $("score").textContent = `せいかい ${correct}`;
    $("hp").textContent = q.hp;
    $("hp-track").setAttribute("aria-valuemax", q.hp);
    $("hp-track").setAttribute("aria-valuenow", q.hp);
    $("hp-fill").style.width = "100%";
    $("hp-fill").classList.remove("is-low");
    clearTimeout(hitTimer);
    $("fx").replaceChildren();
    $("arena-fx").replaceChildren();
    setupPlayer();
    // Counters land only after answering, so they never show the answer.
    placeCounters([]);
    $("move-name").textContent = moveName;
    $("move-value").textContent = q.kind === "simple" ? `${q.a} ＋ ${q.b}` : `${q.damage} ダメージ`;
    $("hp-caption").textContent = `こうげきまえのHP ${q.hp}`;
    $("hp-result").textContent = "のこりHP ？";
    const player = $("player-name").textContent;
    $("arena-message").textContent = q.kind === "simple" ? `${player}の ${moveName}！` : `${player}の ${moveName}！ ${q.damage}ダメージ！`;
    $("task-label").textContent = q.kind === "simple" ? "ワザの ダメージを あわせよう" : "こうげきの あとのHPを えらぼう";
    $("prompt").textContent = q.kind === "simple"
      ? `${q.a}ダメージ！ さらに ${q.b}ダメージ！`
      : `あいてのHPは ${q.hp}。${moveName}で ${q.damage}ダメージ！`;
    $("equation").textContent = q.kind === "simple" ? "あわせた ダメージは？" : "あいての のこりHPは？";
    $("equation").classList.add("is-question");
    $("feedback").textContent = q.kind === "simple" ? "あわせた ダメージの カードを えらんでね。" : "のこりHPの カードを えらんでね。";
    $("feedback").className = "battle-feedback";
    $("explanation").classList.add("is-hidden");
    $("next").classList.add("is-hidden");
    $("answers").replaceChildren();
    for (let value = 10; value <= 100; value += 10) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "battle-answer";
      button.textContent = value;
      button.dataset.value = value;
      button.setAttribute("aria-label", `こたえ ${value}`);
      button.addEventListener("click", () => answer(value));
      $("answers").append(button);
    }
    renderDots();
  }

  function showExplanation(q) {
    $("counters").replaceChildren();
    const count = q.kind === "simple" ? q.answer / 10 : q.a / 10;
    for (let i = 0; i < count; i += 1) {
      const counter = document.createElement("span");
      counter.className = "battle-counter";
      counter.textContent = "10";
      if (q.kind === "simple" && i >= q.a / 10) counter.classList.add("is-second");
      if (q.kind === "minus" && i >= q.answer / 10) counter.classList.add("is-removed");
      $("counters").append(counter);
    }
    $("counters").setAttribute("aria-label", q.kind === "simple"
      ? `10のまとまりが${q.a / 10}こと${q.b / 10}こで${q.answer / 10}こ`
      : `10のまとまり${q.a / 10}こから${q.b / 10}こをとると${q.answer / 10}こ`);
    $("explanation-text").textContent = `${q.baseEquation}。10の まとまりが ${q.answer / 10}こで ${q.answer}！`;
    $("explanation").classList.remove("is-hidden");
  }

  function answer(value) {
    if (phase !== "question" || state.activeMode !== "cardbattle") return;
    phase = "answered";
    const q = deck[index];
    const right = value === q.answer;
    results[index] = right;
    if (right) correct += 1;
    else missed.push(q);
    // Tens questions have their own results; 30+40 must not become a 3+4 error.
    const previous = progress[q.key];
    const stat = { c: Math.max(0, Number(previous?.c) || 0), w: Math.max(0, Number(previous?.w) || 0) };
    stat[right ? "c" : "w"] += 1;
    progress[q.key] = stat;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    $("arena").dataset.phase = right ? "correct" : "explain";
    if (right) {
      attackEffect(q.damage);
      // The run's thunder strike, started in the tap so iPad allows audio.
      window.rockRun?.sound?.("thunder", (HIT_AT - 40) / 1000);
      registerMissionProgress("cardbattle");
    }
    $("answers").querySelectorAll("button").forEach((button) => {
      button.disabled = true;
      button.classList.toggle("is-correct", Number(button.dataset.value) === q.answer);
      button.classList.toggle("is-wrong", !right && Number(button.dataset.value) === value);
    });
    $("equation").textContent = `${q.equation} = ${q.answer}`;
    $("equation").classList.remove("is-question");
    $("feedback").textContent = right ? "せいかい！ 10の まとまりで できたね！" : `おしい！ こたえは ${q.answer}。10ずつで みてみよう。`;
    $("feedback").classList.add(right ? "is-good" : "is-miss");
    const hp = Math.max(0, q.hp - q.damage);
    // A correct answer lands as the attack; a miss just shows the result.
    const hitAt = right ? HIT_AT : 100;
    placeCounters(q.kind === "simple" ? [q.a, q.b] : [q.damage], hitAt);
    clearTimeout(hitTimer);
    hitTimer = setTimeout(() => {
      $("hp").textContent = hp;
      $("hp-track").setAttribute("aria-valuenow", hp);
      $("hp-fill").style.width = `${hp / q.hp * 100}%`;
      $("hp-fill").classList.toggle("is-low", hp / q.hp <= .3);
    }, hitAt);
    $("hp-caption").textContent = `こうげきまえのHP ${q.hp}`;
    $("hp-result").textContent = `のこりHP ${hp}`;
    const tokens = q.kind === "simple"
      ? `ダメカン ${describeCounters(q.a)}、さらに ${describeCounters(q.b)}。あわせて ${q.damage}ダメージ`
      : `ダメカン ${describeCounters(q.damage)}で ${q.damage}ダメージ`;
    $("arena-message").textContent = right ? `せいかい！ ${tokens}、のこりHPは ${hp}！` : `${tokens}。これが こうげきの あとのHPだよ。`;
    $("score").textContent = `せいかい ${correct}`;
    showExplanation(q);
    renderDots();
    $("next").textContent = index + 1 === deck.length ? "けっかを みる →" : "つぎの バトルへ →";
    $("next").classList.remove("is-hidden");
    playTone(right ? "good" : "try");
  }

  function finish() {
    phase = "result";
    $("question").classList.add("is-hidden");
    $("result").classList.remove("is-hidden");
    $("result-title").textContent = correct === deck.length ? "ぜんもん せいかい！" : "バトルれんしゅう かんりょう！";
    $("result-score").textContent = correct;
    $("result-total").textContent = `/ ${deck.length} もん せいかい`;
    $("result-note").textContent = missed.length ? "まちがえた問題も、もういちど やってみよう！" : "HPも ダメージも、10の まとまりで ばっちり！";
    $("review").classList.toggle("is-hidden", !missed.length);
    $("round").textContent = "れんしゅう かんりょう";
    if (correct === deck.length) burstConfetti(30);
  }

  $("next").addEventListener("click", () => {
    if (phase !== "answered") return;
    index += 1;
    if (index >= deck.length) finish();
    else nextQuestion();
  });
  $("restart").addEventListener("click", () => start());
  $("review").addEventListener("click", () => start([...missed]));
  window.cardBattle = { enter, leave: () => { phase = "idle"; } };
  function openLinkedMode() {
    if (location.hash === "#cardbattle") switchMode("cardbattle");
  }
  window.addEventListener("hashchange", openLinkedMode);
  openLinkedMode();
})();
