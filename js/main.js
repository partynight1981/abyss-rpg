(() => {
  "use strict";

  const SAVE_KEY = "abyss-rpg-save-v1";
  const MAX_HP = 30;
  const GOAL_STEPS = 5;
  const initialState = {
    hp: MAX_HP,
    level: 1,
    exp: 0,
    herbs: 1,
    progress: 0,
    victories: 0,
    defeated: false,
    terminalInspected: false,
    trailDiscovered: false,
    mistyGroveEntered: false
  };

  let state = loadState();
  const hpEl = document.getElementById("hp");
  const levelEl = document.getElementById("level");
  const hpMeterEl = document.getElementById("hp-meter");
  const progressEl = document.getElementById("progress");
  const messageEl = document.getElementById("message");
  const logEl = document.getElementById("log");
  const exploreButton = document.getElementById("explore");
  const restButton = document.getElementById("rest");
  const actionsEl = document.querySelector(".actions");
  const routeButton = document.createElement("button");
  routeButton.id = "route-action";
  routeButton.type = "button";
  routeButton.hidden = true;
  actionsEl.append(routeButton);

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
      return saved ? { ...initialState, ...saved } : { ...initialState };
    } catch {
      return { ...initialState };
    }
  }

  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); }
    catch { addLog("セーブできませんでした。ブラウザの保存容量を確認してください。"); }
  }

  function addLog(text) {
    const item = document.createElement("li");
    item.textContent = text;
    logEl.prepend(item);
    while (logEl.children.length > 12) logEl.lastElementChild.remove();
  }

  function render() {
    hpEl.textContent = String(state.hp);
    levelEl.textContent = String(state.level);
    const hpRate = Math.max(0, Math.min(100, state.hp / MAX_HP * 100));
    hpMeterEl.style.width = hpRate + "%";
    hpMeterEl.classList.toggle("low", hpRate <= 30);
    progressEl.textContent = `EXP ${state.exp}/${state.level * 10}　薬草 ${state.herbs}　探索 ${state.progress}/${GOAL_STEPS}歩`;
    exploreButton.disabled = state.hp <= 0 || (state.defeated && state.terminalInspected);
    restButton.disabled = state.hp >= MAX_HP;
    exploreButton.textContent = state.defeated ? (state.terminalInspected ? "調査完了" : "端末を調べる") : "探索する";
    routeButton.hidden = !state.terminalInspected || state.mistyGroveEntered;
    routeButton.disabled = state.hp <= 0;
    routeButton.textContent = state.trailDiscovered ? "凪の密林へ向かう" : "端末の周囲を調べる";
  }

  function gainExp(amount) {
    state.exp += amount;
    while (state.exp >= state.level * 10) {
      state.exp -= state.level * 10;
      state.level += 1;
      state.hp = MAX_HP;
      addLog(`レベルアップ！ Lv.${state.level} になった。HPが全回復した。`);
    }
  }

  function inspectTerminal() {
    if (state.terminalInspected) return;
    state.terminalInspected = true;
    messageEl.textContent = "端末の表面に触れると、一瞬だけ画面に文字が浮かび上がった。\nSUBJECT: 00XX\nPOWER: OFFLINE\nその直後、画面は再び暗闇に沈んだ。";
    addLog("観測端末に「SUBJECT: 00XX」と表示された。これは何を意味するのだろう？");
    addLog("端末は電源を失っている。今は起動できそうにない。");
    save();
    render();
  }


  function exploreAroundTerminal() {
    if (state.hp <= 0 || !state.terminalInspected || state.mistyGroveEntered) return;

    if (!state.trailDiscovered) {
      state.trailDiscovered = true;
      messageEl.textContent = "端末の裏側に、地面へ伸びる古いケーブルが見える。ケーブルをたどると、木々の間に人ひとりが通れる細い獣道が続いていた。";
      addLog("新しい道を発見：凪の密林。");
      addLog("端末の電源については、まだ手がかりが足りない。");
    } else {
      state.mistyGroveEntered = true;
      messageEl.textContent = "獣道を抜けると、霧の立ちこめる密林に出た。湿った土の匂いに混じって、薬草の香りがする。";
      addLog("エリア到達：凪の密林。新たな探索が始まる。");
    }
    save();
    render();
  }

  function explore() {
    if (state.hp <= 0) return;
    if (state.defeated) {
      inspectTerminal();
      return;
    }

    state.progress += 1;

    // 5歩目はランダムイベントより端末の発見を優先する。
    if (state.progress >= GOAL_STEPS) {
      state.defeated = true;
      messageEl.textContent = "木々の向こうに、古びた観測端末が姿を現した。近づいて調べてみよう。";
      addLog("発見：樹海の奥で、使われていない観測端末を見つけた。");
      save();
      render();
      return;
    }

    const roll = Math.random();
    if (roll < 0.38) {
      const found = Math.random() < 0.65 ? 1 : 2;
      state.herbs += found;
      messageEl.textContent = "木の根元に薬草が生えている。慎重に採取した。";
      addLog(`薬草を ${found} 個見つけた。`);
    } else if (roll < 0.78) {
      const damage = Math.max(1, 4 + Math.floor(Math.random() * 5) - Math.floor(state.level / 2));
      state.hp = Math.max(0, state.hp - damage);
      const exp = 6;
      gainExp(exp);
      state.victories += 1;
      messageEl.textContent = "樹海ネズミが飛び出した！ なんとか追い払った。";
      addLog(`樹海ネズミを撃退。HP-${damage}、EXP+${exp}。`);
      if (state.hp <= 0) {
        messageEl.textContent = "力尽きてしまった……。探索はいったん中断された。";
        addLog("意識が遠のく。休息すれば、また探索できる。");
      }
    } else {
      messageEl.textContent = "風が止んだ。遠くで、何か大きな生き物の気配がした。";
      addLog("静かな樹海を進んだ。");
    }
    save();
    render();
  }

  function rest() {
    const before = state.hp;
    state.hp = Math.min(MAX_HP, state.hp + 10);
    if (state.hp === before) return;
    messageEl.textContent = "安全そうな木陰でひと休みした。";
    addLog(`休息してHPが ${state.hp - before} 回復した。`);
    save();
    render();
  }

  exploreButton.addEventListener("click", explore);
  restButton.addEventListener("click", rest);
  routeButton.addEventListener("click", exploreAroundTerminal);
  addLog("目を覚ますと、そこは見知らぬ樹海だった。");
  render();
})();