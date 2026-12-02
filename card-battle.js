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
  let progress = {};
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) progress = saved;
  } catch {}

  function pokemonCard(side, species) {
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
    img.src = POKEMON.some((p) => p.id === species.id) ? `battle-art/${species.id}.png` : stickerImageUrl(species.id);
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
    const selected = STICKERS.find((s) => s.id === state.partner);
    const owned = selected && ((state.caught[selected.id]?.n || 0) + (state.caught[selected.id]?.s || 0) > 0);
    pokemonCard("player", owned ? { ...selected, ...POKEMON.find((p) => p.id === selected.id) } : POKEMON[0]);
    const playerId = owned ? selected.id : 25;
    const type = typeof RUN_FORMS !== "undefined" ? RUN_FORMS[playerId]?.[3] : null;
    moveName = TYPE_MOVES[type] || (playerId === 25 ? "10まんボルト" : "たいあたり");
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
    const candidates = POKEMON.filter((p) => p.id !== lastOpponent && p.name !== $("player-name").textContent);
    const opponent = candidates[Math.floor(Math.random() * candidates.length)];
    lastOpponent = opponent.id;
    pokemonCard("opponent", opponent);
    $("arena").dataset.phase = "question";
    $("round").textContent = `${index + 1} / ${deck.length} もん`;
    $("score").textContent = `せいかい ${correct}`;
    $("hp").textContent = q.hp;
    $("hp-track").setAttribute("aria-valuemax", q.hp);
    $("hp-track").setAttribute("aria-valuenow", q.hp);
    $("hp-fill").style.width = "100%";
    $("hp-fill").classList.remove("is-low");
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
    $("hp").textContent = hp;
    $("hp-track").setAttribute("aria-valuenow", hp);
    $("hp-fill").style.width = `${hp / q.hp * 100}%`;
    $("hp-fill").classList.toggle("is-low", hp / q.hp <= .3);
    $("hp-caption").textContent = `こうげきまえのHP ${q.hp}`;
    $("hp-result").textContent = `のこりHP ${hp}`;
    placeCounters(q.kind === "simple" ? [q.a, q.b] : [q.damage], 100);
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
