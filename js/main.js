(() => {
  "use strict";

  const SAVE_KEY = "abyss-rpg-save-v1";
  const MAX_HP = 30;
  const initialState = {
    hp: MAX_HP,
    level: 1,
    exp: 0,
    herbs: 1,
    progress: 0,
    victories: 0,
    defeated: false
  };

  let state = loadState();
  const hpEl = document.getElementById("hp");
  const messageEl = document.getElementById("message");
  const logEl = document.getElementById("log");
  const exploreButton = document.getElementById("explore");
  const restButton = document.getElementById("rest");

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
    const status = document.querySelector(".panel");
    const old = document.getElementById("extra-status");
    if (old) old.remove();
    const extra = document.createElement("p");
    extra.id = "extra-status";
    extra.textContent = `Lv. ${state.level}　EXP ${state.exp}/${state.level * 10}　薬草 ${state.herbs}　探索 ${state.progress}歩`;
    status.append(extra);
    exploreButton.disabled = state.hp <= 0 || state.defeated;
    restButton.disabled = state.hp >= MAX_HP;
    exploreButton.textContent = state.defeated ? "探索完了" : "探索する";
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

  function explore() {
    if (state.hp <= 0 || state.defeated) return;
    state.progress += 1;
    const roll = Math.random();

    if (roll < 0.38) {
      const found = Math.random() < 0.65 ? 1 : 2;
      state.herbs += found;
      messageEl.textContent = "木の根元に薬草が生えている。慎重に採取した。";
      addLog(`薬草を ${found} 個見つけた。`);
    } else if (roll < 0.78) {
      const enemyHp = 8 + state.level * 2;
      const damage = Math.max(1, 4 + Math.floor(Math.random() * 5) - Math.floor(state.level / 2));
      state.hp = Math.max(0, state.hp - damage);
      const exp = 6;
      gainExp(exp);
      state.victories += 1;
      messageEl.textContent = "樹海ネズミが飛び出した！ なんとか追い払った。";
      addLog(`樹海ネズミを撃退。HP-${damage}、EXP+${exp}。`);
      if (state.hp <= 0) {
        state.hp = 0;
        messageEl.textContent = "力尽きてしまった……。探索はいったん中断された。";
        addLog("意識が遠のく。休息すれば、また探索できる。");
      }
    } else if (state.progress >= 5 && !state.defeated) {
      state.defeated = true;
      messageEl.textContent = "木々の向こうに、古びた観測端末らしきものが見えた。今日はここまで。";
      addLog("小さな発見：使えない観測端末を見つけた。物語の続きはこれから。");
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
  addLog("目を覚ますと、そこは見知らぬ樹海だった。");
  render();
})();