(() => {
  "use strict";

  const SAVE_KEY = "abyss-rpg-save-v1";
  const MAX_HP = 30;
  const initialState = {
    hp: MAX_HP, level: 1, exp: 0, herbs: 1, progress: 0,
    victories: 0, defeated: false, terminalInspected: false, battle: null,
    companionJoined: false,
    companion: { hp: 22, maxHp: 22, level: 1, proficiencies: { throwing: 0, medicineUse: 0, alchemy: 0 } },
    revivalItems: 1, antidotes: 0, petrificationCures: 0,
    poisonSpores: 0, leechFluid: 0,
    poisonHerbs: 0, paralysisMedicine: 0,
    trailDiscovered: false, mistyGroveEntered: false, sporeCaveDiscovered: false,
    screenMode: "field", currentBranch: "start",
    discoveredBranches: ["start"], explorationDistance: 0,
    branchCleared: {}, statusEffects: [],
    equipment: { weapon: null, armor: "cloth_armor", accessory: null },
    inventory: [], stones: 0,
    baseStats: { str: 10, vit: 10, dex: 10, agi: 10, int: 10, mnd: 10, luk: 10 },
    proficiencies: { unarmed: 0, throwing: 0 }
  };

  // 状態異常マスター：効果・戦闘終了時の扱い・回復条件をここで定義する。
  // 数値は試作用の仮設定。戦闘バランス調整時にまとめて変更する。
  const statusCatalog = {
    poison: { name: "毒", battleEnd: "clear", duration: 3, damagePerTurn: 2, recovery: "battle_end" },
    sleep: { name: "睡眠", battleEnd: "clear", duration: 2, blocksAction: true, recovery: "battle_end" },
    paralysis: { name: "麻痺", battleEnd: "clear", duration: 3, actionFailureChance: 0.6, recovery: "battle_end" },
    deadly_poison: { name: "猛毒", battleEnd: "persist", duration: null, damagePerTurn: 3, recovery: "antidote" },
    petrification: { name: "石化", battleEnd: "persist", duration: null, blocksAction: true, recovery: "petrification_cure" },
    incapacitated: { name: "戦闘不能", battleEnd: "persist", duration: null, blocksAction: true, recovery: "revival" },
    death: { name: "死亡", battleEnd: "persist", duration: null, blocksAction: true, recovery: "observation_terminal" },
    unstable_magic: { name: "魔力不安定", battleEnd: "persist", duration: null, recovery: "stabilization" },
    mechanization: { name: "機械化", battleEnd: "persist", duration: null, recovery: "environment_or_control" }
  };

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
      const hadScreenMode = !!saved && typeof saved.screenMode === "string";
      const s = saved ? { ...initialState, ...saved } : { ...initialState };
      if (!Array.isArray(s.discoveredBranches)) s.discoveredBranches = ["start"];
      if (!s.discoveredBranches.includes("start")) s.discoveredBranches.unshift("start");
      if (!s.branchCleared || typeof s.branchCleared !== "object") s.branchCleared = {};
      if (!Array.isArray(s.statusEffects)) s.statusEffects = [];
      if (!s.battle || typeof s.battle !== "object") s.battle = null;
      if (!s.equipment || typeof s.equipment !== "object") s.equipment = { weapon: null, armor: null, accessory: null };
      if (!Array.isArray(s.inventory)) s.inventory = [];
      if (typeof s.companionJoined !== "boolean") s.companionJoined = false;
      if (!s.companion || typeof s.companion !== "object") s.companion = { ...initialState.companion, proficiencies: { ...initialState.companion.proficiencies } };
      s.companion = { ...initialState.companion, ...s.companion };
      s.companion.proficiencies = { ...initialState.companion.proficiencies, ...(s.companion.proficiencies || {}) };
      for (const key of Object.keys(initialState.companion.proficiencies)) {
        if (!Number.isFinite(s.companion.proficiencies[key])) s.companion.proficiencies[key] = 0;
      }
      if (!Number.isFinite(s.companion.hp)) s.companion.hp = s.companion.maxHp;
      if (!Number.isFinite(s.companion.maxHp)) s.companion.maxHp = initialState.companion.maxHp;
      if (!Number.isFinite(s.stones)) s.stones = 0;
      if (!Number.isFinite(s.revivalItems)) s.revivalItems = 1;
      if (!Number.isFinite(s.antidotes)) s.antidotes = 0;
      if (!Number.isFinite(s.petrificationCures)) s.petrificationCures = 0;
      if (!Number.isFinite(s.poisonSpores)) s.poisonSpores = 0;
      if (!Number.isFinite(s.leechFluid)) s.leechFluid = 0;
      if (!Number.isFinite(s.poisonHerbs)) s.poisonHerbs = 0;
      if (!Number.isFinite(s.paralysisMedicine)) s.paralysisMedicine = 0;
      const defaultBaseStats = { str: 10, vit: 10, dex: 10, agi: 10, int: 10, mnd: 10, luk: 10 };
      if (!s.baseStats || typeof s.baseStats !== "object") s.baseStats = { ...defaultBaseStats };
      for (const key of Object.keys(defaultBaseStats)) {
        if (!Number.isFinite(s.baseStats[key])) s.baseStats[key] = defaultBaseStats[key];
      }
      if (!s.proficiencies || typeof s.proficiencies !== "object") s.proficiencies = { unarmed: 0, throwing: 0 };
      if (!Number.isFinite(s.proficiencies.unarmed)) s.proficiencies.unarmed = 0;
      if (!Number.isFinite(s.proficiencies.throwing)) s.proficiencies.throwing = 0;
      // Migration: remove the placeholder sword and equip the traveler's clothes.
      s.inventory = s.inventory.filter(id => id !== "wooden_sword");
      if (s.equipment.weapon === "wooden_sword") s.equipment.weapon = null;
      if (!s.equipment.armor && s.inventory.includes("cloth_armor")) {
        s.equipment.armor = "cloth_armor";
        s.inventory = s.inventory.filter(id => id !== "cloth_armor");
      }
      if (!hadScreenMode && s.terminalInspected) s.screenMode = "intermission";
      if ((s.trailDiscovered || s.mistyGroveEntered) && !s.discoveredBranches.includes("misty")) {
        s.discoveredBranches.push("misty");
      }
      if (s.sporeCaveDiscovered && !s.discoveredBranches.includes("spore")) {
        s.discoveredBranches.push("spore");
      }
      return s;
    } catch {
      return { ...initialState };
    }
  }

  let state = loadState();
  const $ = id => document.getElementById(id);
  const hpEl = $("hp"), levelEl = $("level"), hpMeterEl = $("hp-meter");
  const progressEl = $("progress"), messageEl = $("message"), logEl = $("log");
  const exploreButton = $("explore"), restButton = $("rest");
  const returnButton = $("return"), itemsButton = $("items");
  const itemPanel = $("item-panel"), itemList = $("item-list");
  const closeItemsButton = $("close-items");
  const actionsEl = document.querySelector(".actions");
  const fieldPanel = $("field-title").closest(".panel");
  const intermissionEl = $("intermission");
  const areaNameEl = $("area-name");
  const intermissionMessageEl = $("intermission-message");
  const branchListEl = $("branch-list");
  const terminalActionsEl = $("terminal-actions");
  const battlePanel = $("battle-panel");
  const enemyNameEl = $("enemy-name");
  const enemyHpEl = $("enemy-hp");
  const battleMessageEl = $("battle-message");
  const battleMenuEl = $("battle-menu");
  const battleChoicePanel = $("battle-choice-panel");
  const battleChoiceTitle = $("battle-choice-title");
  const battleChoiceList = $("battle-choice-list");
  const battleAttackButton = $("battle-attack");
  const battleItemsButton = $("battle-items");
  const battleSupportButton = $("battle-support");
  const battleChoiceBackButton = $("battle-choice-back");
  let battleChoiceMode = "main";
  const partyGadget = $("party-gadget");
  const partyRosterEl = document.querySelector(".party-roster");
  const partyNameEl = $("party-name");
  const subscreen = $("subscreen");
  const subscreenTitle = $("subscreen-title");
  const viewContent = $("view-content");
  let activeView = "main";
  let activeProficiency = null;

  exploreButton.textContent = "進む";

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

  function getStatusId(effect) {
    return typeof effect === "string" ? effect : effect?.id;
  }

  function getStatusLabel(effect) {
    const id = getStatusId(effect);
    const definition = statusCatalog[id];
    if (!definition) return typeof effect === "string" ? effect : id || "不明";
    const turns = typeof effect === "object" && Number.isFinite(effect.remainingTurns)
      ? "（残り" + effect.remainingTurns + "ターン）"
      : "";
    return definition.name + turns;
  }

  function hasStatusEffect(id) {
    return state.statusEffects.some(effect => getStatusId(effect) === id);
  }

  function applyStatusEffect(id, duration) {
    const definition = statusCatalog[id];
    if (!definition) return;
    const existing = state.statusEffects.find(effect => getStatusId(effect) === id);
    if (existing) {
      if (typeof existing === "object" && Number.isFinite(duration)) {
        existing.remainingTurns = duration;
      }
      return;
    }
    state.statusEffects.push({
      id,
      remainingTurns: Number.isFinite(duration) ? duration : definition.duration
    });
    addLog("状態異常「" + definition.name + "」になった。");
    save();
    render();
  }

  function removeStatusEffect(id, silent) {
    const before = state.statusEffects.length;
    state.statusEffects = state.statusEffects.filter(effect => getStatusId(effect) !== id);
    if (state.statusEffects.length !== before && !silent) {
      addLog("状態異常「" + (statusCatalog[id]?.name || id) + "」が治った。");
    }
  }

  function clearBattleEndStatuses() {
    const cleared = [];
    state.statusEffects = state.statusEffects.filter(effect => {
      const id = getStatusId(effect);
      if (statusCatalog[id]?.battleEnd === "clear") {
        cleared.push(statusCatalog[id].name);
        return false;
      }
      return true;
    });
    if (cleared.length) addLog("戦闘が終わり、" + cleared.join("・") + "が治まった。");
  }

  function becomeIncapacitated() {
    state.hp = 0;
    if (!hasStatusEffect("incapacitated")) {
      state.statusEffects.push({ id: "incapacitated", remainingTurns: null });
      addLog("主人公は戦闘不能になった。気付け薬で復帰できる。");
    }
    // 現在のパーティーは主人公1人。仲間実装後は全メンバーの戦闘不能を判定する。
    if (isPartyWiped() && state.revivalItems <= 0 && !hasStatusEffect("death")) {
      returnToTerminalAfterWipe();
      return;
    }
    save();
    render();
  }

  function isPartyWiped() {
    return hasStatusEffect("incapacitated") || hasStatusEffect("death");
  }

  function returnToTerminalAfterWipe() {
    state.battle = null;
    removeStatusEffect("incapacitated", true);
    clearBattleEndStatuses();
    state.hp = Math.max(1, Math.floor(getEquipmentStats().maxHp * 0.35));
    addLog("パーティー全員が戦闘不能になった。観測端末へ緊急転送され、応急処置を受けた。");
    showIntermission("全員が戦闘不能になったため、観測端末へ自動帰還した。応急処置でHPが少し回復した。");
  }

  function recoverFromIncapacitation() {
    if (!hasStatusEffect("incapacitated") || hasStatusEffect("death") || state.revivalItems <= 0) return false;
    state.revivalItems -= 1;
    removeStatusEffect("incapacitated", true);
    state.hp = Math.max(1, Math.floor(getEquipmentStats().maxHp * 0.35));
    addLog("気付け薬を使い、主人公が戦闘に復帰した。HPが" + state.hp + "回復。");
    save();
    render();
    return true;
  }

  function useAntidote() {
    if (state.antidotes <= 0 || !hasStatusEffect("deadly_poison")) return;
    state.antidotes -= 1;
    removeStatusEffect("deadly_poison", true);
    addLog("解毒薬を使い、猛毒が治った。");
    save(); render(); itemPanel.hidden = false; renderItemPanel();
  }

  function usePetrificationCure() {
    if (state.petrificationCures <= 0 || !hasStatusEffect("petrification")) return;
    state.petrificationCures -= 1;
    removeStatusEffect("petrification", true);
    addLog("石化治療薬を使い、石化が治った。");
    save(); render(); itemPanel.hidden = false; renderItemPanel();
  }

  function applyEnemyStatusEffects() {
    const attacks = state.battle?.statusAttacks || [];
    if (!attacks.length) return;
    // 1回の敵行動で状態異常攻撃は最大1種類。複数の異常が同時に重なる偏りを防ぐ。
    const attack = attacks[Math.floor(Math.random() * attacks.length)];
    if (Math.random() < attack.chance) applyStatusEffect(attack.id, attack.duration);
  }

  function canPlayerAct() {
    for (const effect of state.statusEffects) {
      const id = getStatusId(effect);
      const definition = statusCatalog[id];
      if (!definition) continue;
      if (definition.blocksAction) {
        battleMessageEl.textContent = "状態異常「" + definition.name + "」で行動できない。";
        addLog("状態異常「" + definition.name + "」で行動できなかった。");
        enemyTurn();
        return false;
      }
      if (Number.isFinite(definition.actionFailureChance) &&
          Math.random() < definition.actionFailureChance) {
        battleMessageEl.textContent = "麻痺で身体がしびれ、行動できなかった。";
        addLog("麻痺で行動に失敗した。");
        enemyTurn();
        return false;
      }
    }
    return true;
  }

  function tickBattleStatuses() {
    for (const effect of [...state.statusEffects]) {
      const id = getStatusId(effect);
      const definition = statusCatalog[id];
      if (!definition) continue;
      if (definition.damagePerTurn > 0) {
        state.hp = Math.max(0, state.hp - definition.damagePerTurn);
        addLog(definition.name + "のダメージ！ HP-" + definition.damagePerTurn + "。");
      }
      if (typeof effect === "object" && Number.isFinite(effect.remainingTurns)) {
        effect.remainingTurns -= 1;
        if (effect.remainingTurns <= 0) removeStatusEffect(id, true);
      }
    }
  }

  function gainExp(amount) {
    state.exp += amount;
    while (state.exp >= state.level * 10) {
      state.exp -= state.level * 10;
      state.level += 1;
      state.hp = getEquipmentStats().maxHp;
      addLog("レベルアップ！ Lv." + state.level + " になった。HPが全回復した。");
    }
  }

  const equipmentCatalog = {
    cloth_armor: { name: "旅人の服", slot: "armor", attack: 0, defense: 1, maxHp: 0, description: "軽い布の服。防御+1。" },
    herb_charm: { name: "薬草のお守り", slot: "accessory", attack: 0, defense: 0, maxHp: 3, description: "薬草の香りがするお守り。最大HP+3。" }
  };

  function getEquipmentStats() {
    const stats = { attack: 0, defense: 0, maxHp: MAX_HP };
    for (const id of Object.values(state.equipment)) {
      const item = equipmentCatalog[id];
      if (!item) continue;
      stats.attack += item.attack;
      stats.defense += item.defense;
      stats.maxHp += item.maxHp;
    }
    return stats;
  }

  function equipItem(id) {
    const item = equipmentCatalog[id];
    if (!item || !state.inventory.includes(id)) return;
    const oldId = state.equipment[item.slot];
    state.equipment[item.slot] = id;
    if (oldId && !state.inventory.includes(oldId)) state.inventory.push(oldId);
    state.inventory = state.inventory.filter(itemId => itemId !== id);
    const stats = getEquipmentStats();
    state.hp = Math.min(state.hp, stats.maxHp);
    addLog(item.name + "を装備した。");
    save();
    render();
    itemPanel.hidden = false;
    renderItemPanel();
  }

  function unequipSlot(slot) {
    const id = state.equipment[slot];
    if (!id) return;
    state.equipment[slot] = null;
    if (!state.inventory.includes(id)) state.inventory.push(id);
    addLog(equipmentCatalog[id]?.name + "を外した。");
    save();
    render();
    itemPanel.hidden = false;
    renderItemPanel();
  }

  const branches = {
    start: { name: "始まりの樹海", description: "見知らぬ樹海。冒険の始まりの場所。", depth: 12 },
    misty: { name: "凪の密林", description: "霧の立ちこめる密林。薬草の香りが漂う。", depth: 18 },
    spore: { name: "胞子の洞窟", description: "湿った岩肌に、淡く光る胞子が漂う洞窟。", depth: 16 }
  };

  function showIntermission(message) {
    state.screenMode = "intermission";
    state.explorationDistance = 0;
    intermissionMessageEl.textContent = message || "観測端末のそばに戻ってきた。身体を整え、次の探索に備えよう。";
    save();
    render();
  }

  function discoverMistyGrove() {
    if (state.trailDiscovered) return;
    state.trailDiscovered = true;
    state.discoveredBranches.push("misty");
    addLog("新しい支流を発見した：凪の密林。");
    showIntermission("端末の裏側に古いケーブルが伸びていた。その先に続く獣道を発見した。");
  }

  function discoverSporeCave() {
    if (state.sporeCaveDiscovered) return;
    state.sporeCaveDiscovered = true;
    if (!state.discoveredBranches.includes("spore")) state.discoveredBranches.push("spore");
    addLog("新しい支流を発見した：胞子の洞窟。");
    showIntermission("密林の奥で、岩壁の裂け目を見つけた。奥から冷たい風と、淡く光る胞子が流れてくる。");
  }

  function makeButton(label, className, onClick, description) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className || "";
    const title = document.createElement("strong");
    title.textContent = label;
    button.append(title);
    if (description) {
      const sub = document.createElement("span");
      sub.textContent = description;
      button.append(sub);
    }
    button.addEventListener("click", onClick);
    return button;
  }

  function renderIntermission() {
    branchListEl.replaceChildren();
    terminalActionsEl.replaceChildren();
    for (const id of state.discoveredBranches) {
      const branch = branches[id];
      if (!branch) continue;
      const cleared = !!state.branchCleared[id];
      branchListEl.append(makeButton(
        branch.name,
        "branch-button",
        () => enterBranch(id),
        branch.description + (cleared ? "（踏破済み）" : "")
      ));
    }
    if (!state.trailDiscovered) {
      terminalActionsEl.append(makeButton(
        "観測端末の周囲を調べる",
        "",
        discoverMistyGrove,
        "端末の裏側に何か手がかりがあるかもしれない。"
      ));
    } else {
      terminalActionsEl.append(makeButton(
        "観測端末を調べる",
        "",
        () => {
          intermissionMessageEl.textContent =
            "SUBJECT: 00XX\nPOWER: OFFLINE\n端末はまだ起動しない。";
          addLog("観測端末には依然として電源が入っていない。");
        },
        "電源は復旧していない。"
      ));
    }
  }

  function renderItemPanel() {
    itemList.replaceChildren();
    const stats = getEquipmentStats();

    const consumableSection = document.createElement("section");
    consumableSection.className = "item-section";
    const consumableTitle = document.createElement("h4");
    consumableTitle.textContent = "消耗品";
    consumableSection.append(consumableTitle);
    let consumableCount = 0;
    if (state.herbs > 0) {
      const herbButton = makeButton(
        "薬草を使う（所持数：" + state.herbs + "）",
        "item-button",
        useHerb,
        "HPを10回復する"
      );
      herbButton.disabled = state.hp >= stats.maxHp || hasStatusEffect("incapacitated") || hasStatusEffect("death");
      consumableSection.append(herbButton);
      consumableCount++;
    }
    if (state.revivalItems > 0) {
      const revivalButton = makeButton(
        "気付け薬を使う（所持数：" + state.revivalItems + "）", "item-button",
        () => { if (recoverFromIncapacitation()) { itemPanel.hidden = false; renderItemPanel(); } },
        "戦闘不能から復帰する。死亡には使用できない"
      );
      revivalButton.disabled = !hasStatusEffect("incapacitated") || hasStatusEffect("death");
      consumableSection.append(revivalButton);
      consumableCount++;
    }
    if (state.antidotes > 0) {
      const antidoteButton = makeButton(
        "解毒薬を使う（所持数：" + state.antidotes + "）", "item-button", useAntidote, "猛毒を治療する"
      );
      antidoteButton.disabled = !hasStatusEffect("deadly_poison");
      consumableSection.append(antidoteButton);
      consumableCount++;
    }
    if (state.petrificationCures > 0) {
      const petrificationButton = makeButton(
        "石化治療薬を使う（所持数：" + state.petrificationCures + "）", "item-button", usePetrificationCure, "石化を治療する"
      );
      petrificationButton.disabled = !hasStatusEffect("petrification");
      consumableSection.append(petrificationButton);
      consumableCount++;
    }
    if (consumableCount === 0) {
      const empty = document.createElement("p");
      empty.textContent = "消耗品を持っていない。";
      consumableSection.append(empty);
    }
    const craftedSection = document.createElement("section");
    craftedSection.className = "item-section";
    const craftedTitle = document.createElement("h4");
    craftedTitle.textContent = "調合品";
    craftedSection.append(craftedTitle);
    const craftedItems = [
      ["毒消し薬", state.poisonHerbs],
      ["麻痺回復薬", state.paralysisMedicine]
    ];
    let craftedCount = 0;
    for (const [name, count] of craftedItems) {
      if (count <= 0) continue;
      const row = document.createElement("p");
      row.className = "equipment-slot";
      row.textContent = name + " × " + count;
      craftedSection.append(row);
      craftedCount++;
    }
    if (!craftedCount) {
      const empty = document.createElement("p");
      empty.textContent = "調合品を持っていない。";
      craftedSection.append(empty);
    }

    const materialSection = document.createElement("section");
    materialSection.className = "item-section";
    const materialTitle = document.createElement("h4");
    materialTitle.textContent = "調合素材";
    materialSection.append(materialTitle);
    const materials = [
      ["毒の胞子", state.poisonSpores, "胞子キノコから入手"],
      ["ヒルの体液", state.leechFluid, "洞窟ヒルから入手"]
    ];
    let materialCount = 0;
    for (const [name, count, source] of materials) {
      if (count <= 0) continue;
      const row = document.createElement("p");
      row.className = "equipment-slot";
      row.textContent = name + " × " + count + "（" + source + "）";
      materialSection.append(row);
      materialCount++;
    }
    if (!materialCount) {
      const empty = document.createElement("p");
      empty.textContent = "調合素材を持っていない。";
      materialSection.append(empty);
    }

    const recipeSection = document.createElement("section");
    recipeSection.className = "item-section";
    const recipeTitle = document.createElement("h4");
    recipeTitle.textContent = "調合";
    recipeSection.append(recipeTitle);
    if (!state.companionJoined) {
      const note = document.createElement("p");
      note.textContent = "調合できる仲間がいない。";
      recipeSection.append(note);
    } else {
      const recipes = [
        { name: "毒消し薬", material: "poisonSpores", label: "毒の胞子", output: "poisonHerbs", description: "薬草×1 + 毒の胞子×1" },
        { name: "麻痺回復薬", herb: "paralysisMedicine", material: "leechFluid", label: "ヒルの体液", output: "paralysisMedicine", description: "薬草×1 + ヒルの体液×1" }
      ];
      for (const recipe of recipes) {
        const button = makeButton(
          recipe.name + "を調合する", "item-button",
          () => craftMedicine(recipe),
          recipe.description
        );
        button.disabled = state.herbs < 1 || state[recipe.material] < 1;
        recipeSection.append(button);
      }
    }

    const equipmentSection = document.createElement("section");
    equipmentSection.className = "item-section";
    const equipmentTitle = document.createElement("h4");
    equipmentTitle.textContent = "装備";
    equipmentSection.append(equipmentTitle);
    const slots = [["weapon", "武器"], ["armor", "防具"], ["accessory", "装飾品"]];
    for (const [key, label] of slots) {
      const id = state.equipment[key];
      const item = id ? equipmentCatalog[id] : null;
      const row = document.createElement("p");
      row.className = "equipment-slot";
      row.textContent = label + "：" + (item ? item.name : "未装備");
      equipmentSection.append(row);
      if (item) {
        const removeButton = makeButton("外す", "item-button equipment-action", () => unequipSlot(key));
        equipmentSection.append(removeButton);
      }
    }
    const inventoryTitle = document.createElement("h4");
    inventoryTitle.textContent = "所持装備";
    equipmentSection.append(inventoryTitle);
    const available = state.inventory.filter(id => equipmentCatalog[id]);
    if (!available.length) {
      const empty = document.createElement("p");
      empty.textContent = "装備できるアイテムを持っていない。";
      equipmentSection.append(empty);
    }
    for (const id of available) {
      const item = equipmentCatalog[id];
      equipmentSection.append(makeButton(
        item.name,
        "item-button equipment-action",
        () => equipItem(id),
        item.description
      ));
    }
    itemList.append(equipmentSection);
    itemList.append(consumableSection);
    itemList.append(craftedSection);
    itemList.append(materialSection);
    itemList.append(recipeSection);
  }

  function craftMedicine(recipe) {
    if (!state.companionJoined || state.herbs < 1 || state[recipe.material] < 1) return;
    state.herbs -= 1;
    state[recipe.material] -= 1;
    state[recipe.output] += 1;
    state.companion.proficiencies.alchemy += 1;
    addLog("薬師見習いが" + recipe.name + "を1個調合した。調合の熟練度 +" + 1 + "。");
    save();
    render();
    itemPanel.hidden = false;
    renderItemPanel();
  }

  function useMedicineFromInventory(type) {
    if (state.battle || !state.companionJoined) return;
    const itemKey = type === "poison" ? "poisonHerbs" : "paralysisMedicine";
    const statusName = type === "poison" ? "毒" : "麻痺";
    if (state[itemKey] <= 0 || !hasStatusEffect(type) ||
        hasStatusEffect("incapacitated") || hasStatusEffect("death")) return;
    state[itemKey] -= 1;
    removeStatusEffect(type, true);
    const recovery = 4 + Math.floor(state.companion.proficiencies.medicineUse / 3);
    const before = state.hp;
    state.hp = Math.min(getEquipmentStats().maxHp, state.hp + recovery);
    const healed = state.hp - before;
    state.companion.proficiencies.medicineUse += 1;
    addLog("薬師見習いが" + statusName + "回復薬を使った。状態異常が治り、HPが" + healed + "回復した。");
    save();
    render();
    itemPanel.hidden = false;
    renderItemPanel();
  }

  function useHerb() {
    if (state.herbs <= 0 || state.hp >= getEquipmentStats().maxHp || hasStatusEffect("incapacitated") || hasStatusEffect("death") || hasStatusEffect("petrification")) return;
    state.herbs -= 1;
    const before = state.hp;
    state.hp = Math.min(getEquipmentStats().maxHp, state.hp + 10);
    addLog("薬草を1個使い、HPが " + (state.hp - before) + " 回復した。");
    save();
    render();
    itemPanel.hidden = false;
  }

  function openView(view) {
    activeView = view;
    activeProficiency = null;
    if (view === "inventory") {
    }
    render();
  }

  function closeView() {
    activeView = "main";
    render();
  }

  function appendInfoRow(parent, label, value) {
    const row = document.createElement("p");
    row.className = "detail-row";
    const name = document.createElement("span");
    name.textContent = label;
    const content = document.createElement("strong");
    content.textContent = value;
    row.append(name, content);
    parent.append(row);
  }

  function renderView() {
    const titles = {
      adventurer: "主人公の詳細",
      companion: "薬師見習いの詳細",
      proficiencies: activeProficiency ? activeProficiency.name : "熟練度",
      inventory: "持ち物"
    };
    const showing = activeView !== "main";
    subscreen.hidden = !showing;
    if (!showing) {
      itemPanel.hidden = true;
      return;
    }
    subscreenTitle.textContent = titles[activeView] || "メニュー";
    viewContent.replaceChildren();

    if (activeView === "inventory") {
      itemPanel.hidden = false;
      viewContent.append(itemPanel);
      renderItemPanel();
      return;
    }
    itemPanel.hidden = true;

    if (activeView === "companion") {
      const section = document.createElement("section");
      section.className = "detail-section";
      const heading = document.createElement("h3");
      heading.textContent = "基本情報";
      section.append(heading);
      appendInfoRow(section, "役割", "回復・調合・投擲");
      appendInfoRow(section, "レベル", "Lv. " + state.companion.level);
      appendInfoRow(section, "HP", state.companion.hp + " / " + state.companion.maxHp);
      appendInfoRow(section, "調合", String(state.companion.proficiencies.alchemy));
      appendInfoRow(section, "薬品利用", String(state.companion.proficiencies.medicineUse));
      appendInfoRow(section, "投擲", String(state.companion.proficiencies.throwing));
      viewContent.append(section);
      const note = document.createElement("p");
      note.className = "view-note";
      note.textContent = "現在は支援行動と投擲で戦闘に参加します。敵の攻撃対象は当面主人公です。";
      viewContent.append(note);
      return;
    }

    if (activeView === "adventurer") {
      const stats = getEquipmentStats();
      const section = document.createElement("section");
      section.className = "detail-section";
      const heading = document.createElement("h3");
      heading.textContent = "基本情報";
      section.append(heading);
      appendInfoRow(section, "レベル", "Lv. " + state.level);
      appendInfoRow(section, "HP", state.hp + " / " + stats.maxHp);
      appendInfoRow(section, "EXP", state.exp + " / " + (state.level * 10));
      appendInfoRow(section, "状態異常", state.statusEffects.length ? state.statusEffects.map(getStatusLabel).join("、") : "なし");
      const weapon = state.equipment.weapon ? equipmentCatalog[state.equipment.weapon]?.name : null;
      appendInfoRow(section, "武器", weapon || "未装備");
      appendInfoRow(section, "防具", state.equipment.armor ? equipmentCatalog[state.equipment.armor]?.name || "装備中" : "未装備");
      appendInfoRow(section, "装飾品", state.equipment.accessory ? equipmentCatalog[state.equipment.accessory]?.name || "装備中" : "未装備");
      appendInfoRow(section, "攻撃 / 防御", stats.attack + " / " + stats.defense);
      viewContent.append(section);
      const attributes = document.createElement("section");
      attributes.className = "detail-section";
      const attributesHeading = document.createElement("h3");
      attributesHeading.textContent = "基礎能力";
      attributes.append(attributesHeading);
      const statLabels = [["str", "STR"], ["vit", "VIT"], ["dex", "DEX"], ["agi", "AGI"], ["int", "INT"], ["mnd", "MND"], ["luk", "LUK"]];
      for (const [key, label] of statLabels) appendInfoRow(attributes, label, String(state.baseStats[key]));
      viewContent.append(attributes);
      const note = document.createElement("p");
      note.className = "view-note";
      note.textContent = "基礎能力は表示用の初期値です。現時点では戦闘計算や成長には影響しません。MP・SPは使用する機能が登場した段階で表示します。";
      viewContent.append(note);
      return;
    }

    if (activeView === "proficiencies") {
      const entries = [
        { name: "格闘技", category: "戦闘", value: state.proficiencies.unarmed },
        { name: "投擲", category: "武器", value: state.proficiencies.throwing }
      ];
      if (state.companionJoined) {
        entries.push(
          { name: "調合", category: "薬師", value: state.companion.proficiencies.alchemy },
          { name: "薬品利用", category: "薬師", value: state.companion.proficiencies.medicineUse },
          { name: "投擲（薬師見習い）", category: "薬師", value: state.companion.proficiencies.throwing }
        );
      }
      if (activeProficiency) {
        const section = document.createElement("section");
        section.className = "detail-section";
        const heading = document.createElement("h3");
        heading.textContent = "熟練度";
        section.append(heading);
        appendInfoRow(section, activeProficiency.name, String(activeProficiency.value));
        viewContent.append(section);
        const skills = document.createElement("section");
        skills.className = "detail-section";
        const skillsHeading = document.createElement("h3");
        skillsHeading.textContent = "習得済みスキル";
        skills.append(skillsHeading);
        const empty = document.createElement("p");
        empty.className = "view-note";
        empty.textContent = "習得したスキルはまだありません。";
        skills.append(empty);
        viewContent.append(skills);
        viewContent.append(makeButton("熟練度一覧へ戻る", "detail-link", () => {
          activeProficiency = null;
          render();
        }));
        return;
      }
      const grouped = [
        { title: "戦闘", entries: entries.filter(entry => entry.category === "戦闘") },
        { title: "武器", entries: entries.filter(entry => entry.category === "武器") },
        { title: "薬師", entries: entries.filter(entry => entry.category === "薬師") }
      ].filter(group => group.entries.length);
      for (const category of grouped) {
        const section = document.createElement("section");
        section.className = "detail-section";
        const heading = document.createElement("h3");
        heading.textContent = category.title;
        section.append(heading);
        for (const entry of category.entries) {
          section.append(makeButton(entry.name, "detail-link", () => {
            activeProficiency = entry;
            render();
          }, "熟練度 " + entry.value + "　›"));
        }
        viewContent.append(section);
      }
    }
  }

  function renderPartyRoster() {
    let card = partyRosterEl.querySelector(".companion-gadget");
    if (!state.companionJoined) {
      if (card) card.remove();
      return;
    }
    if (!card) {
      card = document.createElement("button");
      card.type = "button";
      card.className = "party-companion-card companion-gadget";
      card.addEventListener("click", () => openView("companion"));
      partyRosterEl.append(card);
    }
    card.replaceChildren();
    const top = document.createElement("span");
    top.className = "party-card-top";
    const name = document.createElement("strong");
    name.textContent = "薬師見習い";
    const role = document.createElement("span");
    role.className = "party-level";
    role.textContent = "Lv." + state.companion.level;
    top.append(name, role);
    const hp = document.createElement("span");
    hp.className = "party-hp-line";
    hp.textContent = "HP " + state.companion.hp + " / " + state.companion.maxHp;
    const description = document.createElement("span");
    description.className = "party-meta";
    description.textContent = "回復・調合・投擲";
    const hint = document.createElement("span");
    hint.className = "party-open-hint";
    hint.textContent = "詳細を見る ›";
    card.append(top, hp, description, hint);
    card.setAttribute("aria-label", "薬師見習いの詳細。HP " + state.companion.hp + " / " + state.companion.maxHp);
  }

  function render() {
    renderPartyRoster();
    hpEl.textContent = String(state.hp) + " / " + getEquipmentStats().maxHp;
    levelEl.textContent = String(state.level);
    partyNameEl.textContent = "主人公";
    partyGadget.setAttribute("aria-label", "主人公の詳細を表示。レベル " + state.level + "、HP " + state.hp + " / " + getEquipmentStats().maxHp);
    renderView();
    const hpRate = Math.max(0, Math.min(100, state.hp / getEquipmentStats().maxHp * 100));
    hpMeterEl.style.width = hpRate + "%";
    hpMeterEl.classList.toggle("low", hpRate <= 30);
    const equipmentStats = getEquipmentStats();
    progressEl.textContent = "EXP " + state.exp + "/" + (state.level * 10);
    const inField = state.screenMode === "field";
    const inBattle = inField && !!state.battle;
    if (!inBattle) battleChoiceMode = "main";
    const showingSubscreen = activeView !== "main";
    fieldPanel.hidden = !inField || showingSubscreen;
    battlePanel.hidden = !inBattle || showingSubscreen;
    if (inBattle) renderBattle();
    intermissionEl.hidden = inField || showingSubscreen;
    actionsEl.hidden = !inField || inBattle || showingSubscreen;
    if (inField) {
      areaNameEl.textContent = branches[state.currentBranch]?.name || "始まりの樹海";
      $("field-title").textContent = "フィールドレポート";
      exploreButton.textContent = state.defeated && !state.terminalInspected ? "端末を調べる" : "進む";
      exploreButton.disabled = state.hp <= 0 || hasStatusEffect("incapacitated") || hasStatusEffect("death");
      restButton.textContent = "休息する";
      restButton.disabled = state.hp >= getEquipmentStats().maxHp || hasStatusEffect("incapacitated") || hasStatusEffect("death");
      returnButton.hidden = !state.terminalInspected;
      itemsButton.hidden = true;
      returnButton.disabled = false;
      actionsEl.classList.toggle("four-actions", state.terminalInspected);
    } else {
      renderIntermission();
    }
  }

  function inspectTerminal() {
    state.terminalInspected = true;
    state.defeated = true;
    addLog("観測端末の画面に「SUBJECT: 00XX」と表示された。");
    addLog("端末は電源を失っている。");
    showIntermission("樹海の奥で見つけた観測端末。そのそばを拠点にできそうだ。");
  }

  function enterBranch(id) {
    if (!state.discoveredBranches.includes(id)) return;
    state.currentBranch = id;
    state.explorationDistance = 0;
    state.screenMode = "field";
    messageEl.textContent = id === "start"
      ? "見慣れた樹海へ戻ってきた。周囲を警戒しながら進もう。"
      : id === "misty"
        ? "霧の立ちこめる密林へ足を踏み入れた。湿った土の匂いが漂っている。"
        : "洞窟の中はひんやりとしている。淡く光る胞子が、ゆっくりと宙を漂っている。";
    addLog(branches[id].name + "の探索を開始した。");
    save();
    render();
  }

  function initialExplore() {
    state.progress += 1;
    if (state.progress >= 5) {
      state.defeated = true;
      messageEl.textContent = "木々の向こうに、古びた観測端末が姿を現した。近づいて調べてみよう。";
      addLog("発見：樹海の奥で、使われていない観測端末を見つけた。");
      exploreButton.textContent = "端末を調べる";
      save();
      render();
      return;
    }
    const roll = Math.random();
    if (roll < 0.38) {
      const found = Math.random() < 0.65 ? 1 : 2;
      state.herbs += found;
      messageEl.textContent = "木の根元に薬草が生えている。慎重に採取した。";
      addLog("薬草を " + found + " 個見つけた。");
    } else if (roll < 0.78) {
      startBattle("樹海ネズミ", 8);
      return;
    } else {
      messageEl.textContent = "風が止んだ。遠くで、何か大きな生き物の気配がした。";
      addLog("静かな樹海を進んだ。");
    }
    save();
    render();
  }

  function startBattle(name, hp, statusAttacks = [], attackMin = 2, attackMax = 4, options = {}) {
    state.battle = { name, hp, maxHp: hp, statusAttacks, attackMin, attackMax, ...options };
    battleMessageEl.textContent = name + "が立ちはだかった！どう戦う？";
    messageEl.textContent = "敵と遭遇した。攻撃方法を選ぼう。";
    addLog(name + "が現れた！");
    save();
    render();
  }

  function renderBattle() {
    const enemy = state.battle;
    if (!enemy) return;
    enemyNameEl.textContent = enemy.name;
    enemyHpEl.textContent = "HP " + enemy.hp + " / " + enemy.maxHp;
    const battleStatusEl = $("battle-status");
    if (battleStatusEl) battleStatusEl.textContent = state.statusEffects.length
      ? "状態：" + state.statusEffects.map(getStatusLabel).join("・")
      : "状態：正常";
    battleSupportButton.hidden = !state.companionJoined;
    battleMenuEl.hidden = battleChoiceMode !== "main";
    battleChoicePanel.hidden = battleChoiceMode === "main";
    if (battleChoiceMode !== "main") renderBattleChoices();
  }

  function showBattleChoices(mode) {
    battleChoiceMode = mode;
    renderBattle();
  }

  function addBattleChoice(label, description, disabled, onClick) {
    const button = makeButton(label, "item-button", onClick, description);
    button.disabled = !!disabled;
    battleChoiceList.append(button);
  }

  function renderBattleChoices() {
    battleChoiceList.replaceChildren();
    const incapacitated = hasStatusEffect("incapacitated");
    const dead = hasStatusEffect("death");
    const petrified = hasStatusEffect("petrification");
    if (battleChoiceMode === "attack") {
      battleChoiceTitle.textContent = "攻撃";
      addBattleChoice("素手で攻撃", "格闘技の熟練度が上がる", incapacitated || dead || petrified, attackUnarmed);
    } else if (battleChoiceMode === "support") {
      battleChoiceTitle.textContent = "薬師見習いの行動";
      const unable = incapacitated || dead || petrified;
      const healAmount = 8 + Math.floor(state.companion.proficiencies.medicineUse / 3);
      addBattleChoice("薬師の手当て", "主人公のHPを最大" + healAmount + "回復。薬品利用の熟練度が上がる",
        unable || state.hp >= getEquipmentStats().maxHp, useCompanionCare);
      if (state.stones > 0) {
        addBattleChoice("石を投げる（" + state.stones + "個）", "薬師見習いも投擲できる", unable, attackWithCompanionStone);
      }
    } else if (battleChoiceMode === "items") {
      battleChoiceTitle.textContent = "使う道具";
      let availableItems = 0;
      if (state.herbs > 0) {
        addBattleChoice("薬草（" + state.herbs + "個）", "HPを10回復する", state.hp >= getEquipmentStats().maxHp || incapacitated || dead || petrified, useHerbInBattle);
        availableItems++;
      }
      if (state.revivalItems > 0) {
        addBattleChoice("気付け薬（" + state.revivalItems + "個）", "戦闘不能から復帰する", !incapacitated || dead, () => {
          if (recoverFromIncapacitation() && state.battle) {
            battleChoiceMode = "main";
            battleMessageEl.textContent = "気付け薬で復帰した。戦闘を続けよう。";
            enemyTurn();
          }
        });
        availableItems++;
      }
      if (state.stones > 0) {
        addBattleChoice("石（" + state.stones + "個）", "投げて攻撃する。投擲の熟練度が上がる", incapacitated || dead || petrified, attackWithStone);
        availableItems++;
      }
      if (state.antidotes > 0) {
        addBattleChoice("解毒薬（" + state.antidotes + "個）", "猛毒を治療する", !hasStatusEffect("deadly_poison") || incapacitated || dead, () => useBattleCure("antidote"));
        availableItems++;
      }
      if (state.petrificationCures > 0) {
        addBattleChoice("石化治療薬（" + state.petrificationCures + "個）", "石化を治療する", !petrified || incapacitated || dead, () => useBattleCure("petrification"));
        availableItems++;
      }
      if (state.poisonHerbs > 0) {
        addBattleChoice("毒消し薬（" + state.poisonHerbs + "個）", "調合品：毒を治療し、薬品利用に応じてHPも回復", !hasStatusEffect("poison") || incapacitated || dead, () => useBattleMedicine("poison"));
        availableItems++;
      }
      if (state.paralysisMedicine > 0) {
        addBattleChoice("麻痺回復薬（" + state.paralysisMedicine + "個）", "調合品：麻痺を治療し、薬品利用に応じてHPも回復", !hasStatusEffect("paralysis") || incapacitated || dead, () => useBattleMedicine("paralysis"));
        availableItems++;
      }
      if (availableItems === 0) {
        addBattleChoice("使える道具を持っていない", "", true);
      }
    }
  }

  function useBattleCure(type) {
    if (type === "antidote" && state.antidotes > 0 && hasStatusEffect("deadly_poison")) {
      state.antidotes -= 1;
      removeStatusEffect("deadly_poison", true);
      addLog("戦闘中に解毒薬を使い、猛毒が治った。");
    } else if (type === "petrification" && state.petrificationCures > 0 && hasStatusEffect("petrification")) {
      state.petrificationCures -= 1;
      removeStatusEffect("petrification", true);
      addLog("戦闘中に石化治療薬を使い、石化が治った。");
    } else return;
    battleChoiceMode = "main";
    battleMessageEl.textContent = "道具を使った。";
    save();
    render();
    enemyTurn();
  }

  function useBattleMedicine(type) {
    if (!state.battle || !state.companionJoined) return;
    const itemKey = type === "poison" ? "poisonHerbs" : "paralysisMedicine";
    const statusName = type === "poison" ? "毒" : "麻痺";
    if (state[itemKey] <= 0 || !hasStatusEffect(type) ||
        hasStatusEffect("incapacitated") || hasStatusEffect("death")) return;
    state[itemKey] -= 1;
    removeStatusEffect(type, true);
    const skill = state.companion.proficiencies.medicineUse;
    const recovery = 4 + Math.floor(skill / 3);
    const before = state.hp;
    state.hp = Math.min(getEquipmentStats().maxHp, state.hp + recovery);
    const healed = state.hp - before;
    state.companion.proficiencies.medicineUse += 1;
    battleChoiceMode = "main";
    battleMessageEl.textContent = "薬師見習いが" + statusName + "回復薬を使った。状態異常が治り、HPが" + healed + "回復した。";
    addLog(statusName + "回復薬を1個使用。薬品利用の熟練度 +" + 1 + "。");
    save();
    render();
    enemyTurn();
  }

  function enemyTurn() {
    if (!state.battle) return;
    tickBattleStatuses();
    if (state.hp <= 0 && !hasStatusEffect("incapacitated")) becomeIncapacitated();
    if (!state.battle || state.screenMode !== "field" || hasStatusEffect("incapacitated") || hasStatusEffect("death")) {
      save(); render(); return;
    }
    if (!state.battle.contactSpores) {
      const minDamage = Number.isFinite(state.battle.attackMin) ? state.battle.attackMin : 2;
      const maxDamage = Number.isFinite(state.battle.attackMax) ? state.battle.attackMax : 4;
      const raw = minDamage + Math.floor(Math.random() * (maxDamage - minDamage + 1));
      const damage = Math.max(1, raw - getEquipmentStats().defense);
      state.hp = Math.max(0, state.hp - damage);
      addLog(state.battle.name + "の反撃！ HP-" + damage + "。");
      if (state.hp <= 0) {
        becomeIncapacitated();
        battleMessageEl.textContent = "主人公は戦闘不能になった。気付け薬を使えば復帰できる。";
        return;
      }
      applyEnemyStatusEffects();
    }
    save(); render();
  }

  function finishBattle() {
    const enemyName = state.battle.name;
    let dropMessage = "";
    if (enemyName === "胞子キノコ") {
      state.poisonSpores += 1;
      dropMessage = "毒の胞子を1個手に入れた。";
    } else if (enemyName === "洞窟ヒル") {
      state.leechFluid += 1;
      dropMessage = "ヒルの体液を1個手に入れた。";
    }
    state.battle = null;
    clearBattleEndStatuses();
    state.victories += 1;
    gainExp(5);
    addLog(enemyName + "を倒した。EXP+5。");
    if (dropMessage) addLog(dropMessage);
    messageEl.textContent = enemyName + "を撃退した。探索を続けよう。" + (dropMessage ? "\n" + dropMessage : "");
    save();
    render();
  }

  function attackEnemy(damage, actionName, onHit) {
    if (!state.battle) return;
    const enemy = state.battle;
    enemy.hp = Math.max(0, enemy.hp - damage);
    battleMessageEl.textContent = actionName + "！ " + enemy.name + "に" + damage + "ダメージ。";
    addLog(actionName + "。敵に" + damage + "ダメージ。");
    if (enemy.hp <= 0) {
      finishBattle();
      return;
    }
    if (typeof onHit === "function") onHit(enemy);
    enemyTurn();
  }

  function releaseMushroomSpores(enemy) {
    // 胞子キノコを倒し切った攻撃では胞子を浴びない。
    // 生き残った場合のみ反撃的に胞子を放つ。
    if (!enemy.contactSpores || enemy.hp <= 0 || Math.random() >= 0.35) return;
    const effects = [
      { id: "poison", duration: 2 },
      { id: "paralysis", duration: 2 },
      { id: "sleep", duration: 1 }
    ];
    const effect = effects[Math.floor(Math.random() * effects.length)];
    battleMessageEl.textContent += " 胞子が舞い、" + statusCatalog[effect.id].name + "を受けた！";
    addLog("胞子キノコの胞子を浴びた。");
    applyStatusEffect(effect.id, effect.duration);
  }

  function useHerbInBattle() {
    if (!state.battle || state.herbs <= 0 || state.hp >= getEquipmentStats().maxHp ||
        hasStatusEffect("incapacitated") || hasStatusEffect("death") || hasStatusEffect("petrification") || !canPlayerAct()) return;
    state.herbs -= 1;
    const before = state.hp;
    state.hp = Math.min(getEquipmentStats().maxHp, state.hp + 10);
    const recovered = state.hp - before;
    battleChoiceMode = "main";
    battleMessageEl.textContent = "薬草を使った。HPが" + recovered + "回復した。";
    addLog("戦闘中に薬草を1個使い、HPが" + recovered + "回復した。");
    save();
    render();
    enemyTurn();
  }

  function attackUnarmed() {
    if (!state.battle || !canPlayerAct()) return;
    state.proficiencies.unarmed += 1;
    addLog("格闘技の熟練度 +" + 1 + "。");
    const damage = 2 + Math.floor(state.proficiencies.unarmed / 4) + getEquipmentStats().attack;
    attackEnemy(damage, "素手で攻撃", releaseMushroomSpores);
    if (state.battle) {
      battleMessageEl.textContent += " 格闘技の熟練度が上がった。";
      save();
      render();
    }
  }

  function attackWithStone() {
    if (!state.battle || state.stones <= 0 || !canPlayerAct()) return;
    state.stones -= 1;
    state.proficiencies.throwing += 1;
    addLog("投擲の熟練度 +" + 1 + "。");
    const chance = Math.min(0.9, 0.35 + state.proficiencies.throwing * 0.06);
    if (Math.random() < chance) {
      const damage = 3 + Math.floor(state.proficiencies.throwing / 5);
      attackEnemy(damage, "石を投げた");
    } else {
      battleMessageEl.textContent = "投げた石は敵のすぐそばに落ちた。";
      addLog("投擲は外れた。");
      enemyTurn();
    }
    if (state.battle) {
      battleMessageEl.textContent += " 投擲の熟練度：" + state.proficiencies.throwing + "。";
      save();
      render();
    }
  }

  battleAttackButton.addEventListener("click", () => showBattleChoices("attack"));
  battleSupportButton.addEventListener("click", () => showBattleChoices("support"));
  battleItemsButton.addEventListener("click", () => showBattleChoices("items"));
  battleChoiceBackButton.addEventListener("click", () => showBattleChoices("main"));

  function useCompanionCare() {
    if (!state.battle || !state.companionJoined || hasStatusEffect("incapacitated") || hasStatusEffect("death") || hasStatusEffect("petrification")) return;
    const before = state.hp;
    const amount = 8 + Math.floor(state.companion.proficiencies.medicineUse / 3);
    state.hp = Math.min(getEquipmentStats().maxHp, state.hp + amount);
    const recovered = state.hp - before;
    state.companion.proficiencies.medicineUse += 1;
    battleChoiceMode = "main";
    battleMessageEl.textContent = "薬師見習いが手当てした。HPが" + recovered + "回復した。";
    addLog("薬師見習いの手当て。薬品利用の熟練度 +" + 1 + "。");
    save(); render();
    enemyTurn();
  }

  function attackWithCompanionStone() {
    if (!state.battle || !state.companionJoined || state.stones <= 0 || hasStatusEffect("incapacitated") || hasStatusEffect("death") || hasStatusEffect("petrification")) return;
    state.stones -= 1;
    state.companion.proficiencies.throwing += 1;
    const skill = state.companion.proficiencies.throwing;
    const chance = Math.min(0.9, 0.45 + skill * 0.06);
    addLog("薬師見習いの投擲熟練度 +" + 1 + "。");
    if (Math.random() < chance) {
      const damage = 2 + Math.floor(skill / 5);
      attackEnemy(damage, "薬師見習いが石を投げた");
    } else {
      battleMessageEl.textContent = "薬師見習いの投げた石は外れた。";
      addLog("薬師見習いの投擲は外れた。");
      enemyTurn();
    }
    if (state.battle) { save(); render(); }
  }

  function meetMedicineApprentice() {
    if (state.companionJoined) return;
    state.companionJoined = true;
    state.companion = { hp: 22, maxHp: 22, level: 1, proficiencies: { throwing: 0, medicineUse: 0, alchemy: 0 } };
    messageEl.textContent =
      "胞子の漂う岩陰から、場違いなくらい明るい声が聞こえた。日に焼けた肌に派手な髪色の少女が、採取した素材を抱えて顔を出す。\n" +
      "「えっ、冒険者？ やっと人に会えたー！ あたし、モールから素材を集めに来たんだけど、道に迷っちゃってさ。ここ、ひとりだとキツくない？」\n" +
      "彼女は薬の調合を勉強中らしい。回復や状態異常の手当てなら任せて、と笑って仲間に加わった。";
    addLog("胞子の洞窟で薬師見習いと出会った。");
    addLog("薬師見習いが仲間になった！");
    save();
    render();
  }

  function exploreForward() {
    if (state.hp <= 0) return;
    if (state.defeated && !state.terminalInspected) {
      inspectTerminal();
      return;
    }
    if (!state.terminalInspected) {
      initialExplore();
      return;
    }
    const branch = branches[state.currentBranch];
    const step = 1 + Math.floor(Math.random() * 2);
    state.explorationDistance += step;
    if (state.currentBranch === "spore" && !state.companionJoined && state.explorationDistance >= 6) {
      meetMedicineApprentice();
      return;
    }
    const roll = Math.random();
    if (state.currentBranch === "misty" && !state.sporeCaveDiscovered && state.explorationDistance >= 7 && roll < 0.16) {
      discoverSporeCave();
      return;
    } else if (state.currentBranch === "spore" && roll < 0.24) {
      const found = 1;
      state.herbs += found;
      messageEl.textContent = "岩の隙間に、洞窟の湿気で育った薬草が生えている。";
      addLog("薬草を1個採取した。");
    } else if (state.currentBranch === "spore" && roll < 0.42) {
      startBattle("胞子キノコ", 8, [], 0, 0, { contactSpores: true });
      return;
    } else if (state.currentBranch === "spore" && roll < 0.58) {
      // 状態異常の動作確認をしやすくするため、洞窟ヒルは数ターン戦える耐久力と発症率に調整。
      startBattle("洞窟ヒル", 24, [
        { id: "poison", chance: 0.45, duration: 3 },
        { id: "paralysis", chance: 0.4, duration: 2 }
      ], 2, 3);
      return;
    } else if (roll < 0.28) {
      const found = 1 + Math.floor(Math.random() * 2);
      state.herbs += found;
      messageEl.textContent = "道端に薬草が群生していた。";
      addLog("薬草を " + found + " 個採取した。");
    } else if (state.currentBranch === "misty" && roll < 0.48) {
      const found = 1 + Math.floor(Math.random() * 2);
      const actual = Math.min(found, Math.max(0, 20 - state.stones));
      state.stones += actual;
      messageEl.textContent = actual > 0
        ? "足元に投げやすい大きさの石が転がっている。いくつか拾った。"
        : "石を見つけたが、これ以上は持てそうにない。";
      if (actual > 0) addLog("石を " + actual + " 個拾った。（所持上限20個）");
      else addLog("石は見つかったが、所持上限のため拾えなかった。");
    } else if (roll < (state.currentBranch === "misty" ? 0.73 : 0.63)) {
      if (state.currentBranch === "misty") {
        // 密林の牙獣は探索テスト用に弱めの設定。
        startBattle("密林の牙獣", 18, [
          { id: "poison", chance: 0.1, duration: 3 },
          { id: "sleep", chance: 0.08, duration: 2 },
          { id: "paralysis", chance: 0.1, duration: 3 }
        ], 1, 2);
      } else {
        startBattle("樹海の小獣", 9);
      }
      return;
    } else {
      messageEl.textContent = "足場を確かめながら、さらに奥へ進んだ。";
      addLog("探索を続けた。");
    }
    if (state.hp <= 0) {
      messageEl.textContent = "力尽きた。観測端末まで戻される。";
      addLog("意識が遠のき、観測端末のそばで目を覚ました。");
      showIntermission("力尽きて観測端末へ戻された。探索中に得たものは手元に残っている。");
      return;
    }
    if (state.explorationDistance >= branch.depth) {
      messageEl.textContent = "奥で、この支流の探索を締めくくる出来事が起きた。";
      addLog(branch.name + "の最深部に到達した。");
      if (!state.branchCleared[state.currentBranch]) {
        state.branchCleared[state.currentBranch] = true;
        gainExp(12);
        addLog("支流を踏破した。EXP+12。");
      }
      showIntermission("支流での探索を終え、観測端末へ帰還した。");
      return;
    }
    save();
    render();
  }

  function returnBack() {
    if (state.explorationDistance <= 0) {
      showIntermission("観測端末のそばへ戻ってきた。");
      return;
    }
    const step = 1 + Math.floor(Math.random() * 2);
    state.explorationDistance = Math.max(0, state.explorationDistance - step);
    if (state.explorationDistance < 1) {
      addLog("帰還した。");
      showIntermission("観測端末へ戻ってきた。次の探索に備えよう。");
      return;
    }
    messageEl.textContent = "来た道を慎重に引き返している。";
    addLog("少しずつ来た道を戻った。");
    save();
    render();
  }

  function restOrReturn() {
    const before = state.hp;
    state.hp = Math.min(getEquipmentStats().maxHp, state.hp + 10);
    if (state.hp === before) return;
    messageEl.textContent = "安全そうな木陰でひと休みした。";
    addLog("休息してHPが " + (state.hp - before) + " 回復した。");
    save();
    render();
  }

  exploreButton.addEventListener("click", exploreForward);
  returnButton.addEventListener("click", returnBack);
  restButton.addEventListener("click", restOrReturn);
  itemsButton.addEventListener("click", () => openView("inventory"));
  partyGadget.addEventListener("click", () => openView("adventurer"));
  $("open-proficiencies").addEventListener("click", () => openView("proficiencies"));
  $("open-inventory").addEventListener("click", () => openView("inventory"));
  $("close-subscreen").addEventListener("click", closeView);
  closeItemsButton.addEventListener("click", closeView);
  addLog("目を覚ますと、そこは見知らぬ樹海だった。");
  render();
  save();
})();