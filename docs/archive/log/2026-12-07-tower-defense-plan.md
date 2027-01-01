# 塔防模式开发计划

规则以 [mode-roguelike-tower-defense.md](../../design/mode-roguelike-tower-defense.md) 为准，本文件只排开发顺序、落点与验收口径。

## 0. 前置阻塞

1. `client/src/engine/generals.ts:2616` 的 `description` 缺前引号（`description: 锁定技，…'`），esbuild 直接报 `Expected "}" but found "，"`，`npm run check` 全部无法启动。**先修这一处再开工**，否则任何阶段都无法验证。
2. 设计稿 §7 还有 2 条待定（两组权重、术法数值），不影响 P0/P1，按当前初版实现，后续只改常量表。

## 1. 范围

本轮 MVP：10 环推进、四层战场、波次与上行、部署与费用、逐层战斗、军团卡池三区、11 张术法、四类补给节点、经济与难度 0–5、单局存档。

本轮不做：特殊战役（沿用爬塔 `SPECIAL_CAMPAIGNS` 的那一套机制关）、斗将、多首领、动画打磨。这些留给 P6 之后，等核心循环跑通再评估。

## 2. 可复用的现有资产

| 现有模块 | 复用点 |
| --- | --- |
| `Roguelike/roguelike-battle.ts`（`beginRoguelikeBattle` / `BattleSession`） | 单层战斗的建局与会话驱动，敌方 AI、座次、响应链全部继承 |
| `Roguelike/roguelike-cards.ts`（52 张牌表 + `ADD_POOL`） | 公有牌堆，直接引用，不复制 |
| `Roguelike/roguelike-run.ts`（`TACTICS` 战法池、`skillPool`、`general` 池） | 战法、技能、招募的取数口径 |
| `engine/general-archetypes.ts` | 主分类 → 牵制值 2× / 1× 的唯一来源 |
| `engine/local-dispatch.ts` | 我方玩家操作、敌方 AI 的现有驱动；新增一个 `startLocalTowerDefenseBattle` |
| `checks/harness.ts` + `checks-manifest.json` | 断言与夹具，新目标 `tower` 单跑一片 |
| `scripts/batch-roguelike.mjs` | 批量自对弈脚本的模板 |

## 3. 架构决策（P1 前必须确认）

**D1 逐层独立建局，不做单局多区。**
引擎的座次与回合推进是全局的（`activeGeneralIndex`、`roundState`、`turn-manager`），要在同一 `GameState` 里按层过滤行动者，得同时改回合推进、合法动作、AI 目标选择与界面渲染四处，风险和回归面都太大。改为：战斗阶段按层序为每一层单独建一个 `GameState`，打完后把体力、牌堆、弃牌区回写到 run 状态，再建下一层。
代价是每层开战手牌会重置（见 D2），收益是一层的规则可以单独断言、单独复现。

**D2 手牌不跨层。** 每层开战按现有建局逻辑重新摸起手；体力跨层保留；装备与额外手牌只在本层有效。这条要写回设计稿，目前 §2.3 只写了“未清空的敌人留在本层”。

**D3 敌人由现有 AI 驱动，我方由玩家操作。** 与爬塔一致，不新写 AI。

**D4 新页面 `/tower-defense`，战斗复用 `GamePage`。** 与 `/roguelike` 同构：地图与部署在专用页面，进入战斗后交给 `GamePage`（`roomId === 'tower_defense'` 时切换顶部信息条）。

## 4. 阶段拆分

### P0 数据层（0.5–1 天）— 已完成 2026-12-07

落地：`td-types.ts`（层 / 卡 / 波次 / 单局状态）、`td-tables.ts`（数值唯一出处）、`td-cards.ts`（术法 11+11、初始 8 张）、`checks/modes/TowerDefense/_checks-td-data.ts`（已登记进 `checks-manifest.json`）。

- `src/modes/TowerDefense/td-types.ts`：`TowerRunState`、`FloorId`、`TdCard`、`WaveEntry`、`BattleSpec`。
- `src/modes/TowerDefense/td-tables.ts`：星级→费用/部署占用、速度公式、牵制值映射、三类非商店节点权重、商店固定环（3/6/10）、事件六类小类权重、难度修正、经济常量。
- `src/modes/TowerDefense/td-cards.ts`：初始 8 张、加卡池、11 张术法（+11 张进阶）。
- 检查：`checks/modes/TowerDefense/_checks-td-data.ts`
  - 非商店节点权重 38/20/14 归一后和为 100；事件六类小类权重和为 100；第 3、6、10 环生成时必定含商店；
  - 星级→费用、星级→速度单调且速度区间 1–7；
  - 牵制值：主分类命中 4 类为 2×，其余与特殊为 1×；
  - 术法 11 基础 + 11 进阶，费用全为 1，命名符合 `名+`；
  - 初始卡池 3/2/2/1 = 8。

**验收**：`npm run check -- tower` 通过。

### P1 战斗内核（3–5 天，最高风险）

- `td-battle.ts`
  - 座次由 `td-turn.ts` 的显式函数按**速度**排出（同速：星级高者先 → 我方先 → 登场顺序），不读 `generals` 数组下标当规则；站位不参与排序。
  - 敌袭阶段：按波次表入场队列、逐层 S/C 判定、连续上行、帅旗伤害与失败判定；
  - 部署阶段：第 1 轮敌袭前先做一次开场部署（+3 费、抽 5），之后每轮 +3 费（结转无上限）、抽 5 洗回、卡池三区；
  - 战斗阶段：按层建局 → `beginRoguelikeBattle` → 结算体力 → 下一层；公有牌堆与弃牌区按数组回写；跨轮不清场（只有阵亡才离场）。
- `td-run.ts`：run 状态机（轮、层、波次指针、帅旗耐久），与 `roguelike-session` 同构的存档读写。
- 检查：`checks/modes/TowerDefense/_checks-td-battle.ts`，逐条对应设计稿条款：
  1. S < C 停留，放入后允许超过 C；
  2. S ≥ C 时上移，可连续上行至帅旗；
  3. 无我方单位的层不战斗、下个敌袭阶段上行；
  4. 本轮到场的敌人最多越过全部层数受限的判定（按 §2.3 第 2 条）；
  5. 漏首领 = 帅旗归零 = 整局失败；
  6. 层间 `deck + discard` 张数守恒；
  7. 每轮费用累加与结转；
  8. 抽 5 张时卡池不足按弃牌堆洗回，消耗区不参与。

**验收**：命令行（无 UI）用固定种子跑完一整场，输出逐轮 trace；`npm run check -- tower` 通过。

**进度 2026-12-07**：P1 已拆成三段落地——P1a 波次表 + 战场状态机（`_checks-td-waves.ts`、`_checks-td-battle.ts`）、
P1b 速度座次 + 真实建局（`_checks-td-battle-play.ts`）、P1c 整环串联（`_checks-td-ring.ts`）。四片全通过。
P1c 跑通整环时暴露两处顺序错误，已修：`ringIsCleared` 在最后一轮入场前就判定通关（少打一波）；缺开场部署（第一波必定漏旗）。

### P2 军团卡池与术法（2–3 天）

- 卡池三区流转、装备/额外手牌每轮各 1 张、技能装载与初始化清空、同名武将升星、删卡/升级/加卡。
- 11 张术法实现，位移类按“部署时改变站位、敌袭阶段才判定后果”。
- 检查：`_checks-td-pool.ts`（三区流转、每轮上限、升星、11 张术法各一条断言）。

**验收**：连续两场战斗的卡池复原正确；技能在武将初始化后确实回池。

**进度 2026-12-07 — 已完成**：新增 `td-pool.ts`（三区流转、技能 / 战法 / 装备 / 额外手牌的使用、升星、删卡、加卡、
术法升级、战役结束复原）与 `td-spells.ts`（22 张术法的结构化结算）。
两片检查 `_checks-td-pool.ts`、`_checks-td-spells.ts` 已登记并通过（塔防 7 片共 164 秒）。
实现时的三处口径修正：装备卡写进 `state.attached` 而不是消耗区（武将阵亡才进弃牌堆）；「疑兵」按 `blockUntil` 轮次记账，
不再用布尔；「缓兵」用 `waveDelay[原始轮次]` 记推迟，`resolveArrivals` 按"实际到场轮次"筛波次，`ringIsCleared` 同步改用该轮次。

### P3 地图与节点（2–3 天）

- `td-map.ts`：10 环、每环 4 站两分支、三类节点权重抽取、第 3/6/10 环每分支固定 1 个商店，按“种子 + 环”稳定。
- 节点：事件（小类先公开、选项带代价）、宝箱（技能三选一）、商店（6 货位 + 价格 + 限购）、营地（耐久 3 / 普通招募）。
- 经济结算与难度 0–5。
- 检查：`_checks-td-map.ts`（种子稳定、权重抽样区间、商店限购、难度叠加）。

**验收**：固定种子生成的地图逐环可复现；抽样 1000 次权重落在 ±3% 内。

**进度 2026-12-07 — 地图/经济/难度已完成**：新增 `td-map.ts`（局部 PRNG、10 环 × 2 分支 × 2 站、商店环固定货位、
六类事件小类、金币预算、难度查询），新增 `_checks-td-map.ts` 并登记，全片 0.6 秒。
抽样暴露两处口径问题并已定稿：
- 「同一分支两站不重复」会让单站边际占比偏离简单归一的 52.8 / 27.8 / 19.4，闭式解为 **42.9 / 32.8 / 24.3**，
  已写进设计稿 §2.1 与 `NODE_SHARE_NO_REPEAT`；
- 事件小类原本与"这一站是哪类"共用同一个随机首值，导致小类分布被节点类型带偏（实测额外手牌 32% vs 期望 22%），
  改为独立 salt 后回到 ±3pp 内。
另修正设计稿 §7 的笔误：节点权重是 38 / 20 / 14（第四个数 28 是早期"商店参与抽取"的残留，商店已改为固定环）。

> 尚未接线：节点上的"领取/购买"动作（事件结算、宝箱三选一、营地二选一、商店购买与限购）属于 P4 的页面与流程，
> 目前只产出结构化数据（`TdStation` / `TdShopItem`），没有副作用。

### P4 UI（4–6 天）

- `TowerDefensePage.tsx` + css：地图（10 环分支）、部署板（帅旗/上/中/下四层、拖拽、部署值占用）、波次预告与 S/C 面板（必须把“下一个敌人停在哪层”算出来给玩家看）、手牌 5 张、术法使用、结算面板。
- 路由 `/tower-defense`、`LobbyPage` 入口、`GamePage` 的 `roomId === 'tower_defense'` 顶部信息条（当前轮 / 当前层 / 帅旗耐久）。
- 手工验收清单写进 `docs/log/` 同日记录：开局三选一 → 第 1 环部署 → 敌袭 → 战斗 → 第二环。

**验收**：不用调试面板能完整打一局；S/C 判定与 trace 一致。

**进度 2026-07-12 — P4a（后端）已完成**：`td-run.ts` 单局状态机（环 → 两站 → 战斗 → 下一环、帅旗与卡池携带、
失败即结束、10 环金币 600），`td-layer-runner.beginTdLayerBattle` 给界面留出"建局 + settle"两段接口，
`fightTdLayer` 改为共用同一套建局参数。`_checks-td-run.ts` 已登记并通过（2.2 秒，9 片共 195 秒）。

- P4b 未开始：页面 UI、`GamePage` 顶部信息条、`GameOverPage` 回跳（现在 `roomId === 'roguelike'` 会跳 `/roguelike`，
  塔防单层战斗必须有自己的回跳，否则打完一层会掉进爬塔页）。

**进度 2026-12-07 — P4b（页面骨架）已完成**：`TowerDefensePage.tsx` + css、路由 `/tower-defense`、大厅入口、
`GameOverPage` 按 `isTdBattleActive()` 回跳塔防页；`td-session.ts` 持有单局会话（模块内 + localStorage），
战斗期间不重建 run，单层打完只回写同一份战场。

已接：开新局（种子 / 难度）→ 选分支 → 走两站 → 进环（开场部署 + 第 1 轮敌袭/部署）→ 部署武将（下/中/上）→ 结束部署
→ 逐层交给 GamePage 打 → 回写体力与存活 → 收轮 → 下一轮或收环 → 下一环。`GamePage` 顶部信息条尚未加塔防分支。

未接（下一步）：宝箱（技能三选一）与商店（购买 / 限购）的结算；`GamePage` 顶部信息条还没有塔防分支。

**进度 2026-12-07 — 补给节点（部分）**：事件按 20–60 中位 40 发金币（`takeEventGold`），营地二选一
（回帅旗 3 点 / 普通招募 1★ 武将进卡池，`useCamp`）已接进页面；宝箱与商店仍是"通过"占位。

**进度 2026-12-07 — 开局选将与手牌操作已完成**：
- `td-run.beginDraft / draftCandidates / pickDraftGeneral`：三次「随机 3 选 1」，三次候选合共 9 名互不重复；
  第 1 次选定即主将（`cost = 0`、`isMain`）；选满 3 次前地图不可进入。
- `td-battle`：主将部署时体力上限 +1 并满血；`drawHand` 末尾把主将换进手牌（在卡池或弃牌堆都会抓回，
  换下的牌回卡池，不丢牌）。
- 页面：开局三选一界面；手牌里的术法（单体 / 层 / 本波 / 无目标）、战法（选层）、技能 / 装备 / 额外手牌（选己方武将）
  都可实际操作，失败原因写进战场日志。
- 检查：`_checks-td-draft.ts` 已登记，10 片共 126 秒全过。

**进度 2026-12-07 — 宝箱（技能三选一）已完成**：
- `td-cards.skillChoices()`：普通 + 稀有招募池全部武将的技能，按 `skillId` 去重；`makeSkillCard(generalId, skillId)`
  从 `getGeneralById` 取技能名与原文，费用 `CARD_COST.skill = 2`，找不到返回 `null`。
- `td-run.beginChest / chooseChest`：按 `rngOf(seed, ring, 93)` 从候选表抽 3 张互不相同的技能卡存进 `run.chest`
  （重复开箱返回同一批，刷新不重抽），选定后进 `pool`、`chest` 置空；候选不预先入池，装载上限与同名去重
  仍由 `td-pool.attachSkill` 兜。收环进下一环时清掉未选完的宝箱，避免下一环回放同一批候选。
- 页面：宝箱站显示「打开宝箱（技能三选一）」，展开后三张候选（技能名 / 费用 / 原属武将 / 技能原文），点选即进池并推进站点；
  商店站仍是「通过」占位（2.2 未做）。
- 存档：`loadTdSession` 给旧存档补 `chest: null`，`td-session` 的 JSON 形状不变。
- 检查：`_checks-td-data` 加 7 条、`_checks-td-run` 加 13 条，`npm run check -- TowerDefense` 10 片全过（190 秒）。

**进度 2026-12-07 — 商店（购买结算）已完成**：
- 新模块 `td-shop.ts`：`openShop` 把 `makeShopStock` 的 6 个货位落成具体内容（技能 / 战法 / 招募 / 装备 / 额外手牌，
  技能与战法按普通 / 稀有分池，按店 key 派生随机、重复进店不重抽）；`shopOptions` 给改造货位的三个动作与目标
  候选、`buyShopGood` 做校验与结算（`run.shopBought` 限购 1 次、金币不足拒绝、效果失败不扣钱）。
- 改造价目按**动作**计价：军团卡池删 32 / 升 65 / 加 55（加卡三选一只取武将 / 术法 / 装备 / 额外手牌），
  公有牌堆删 48 / 升 90 / 加 50 或 90（冰杀、刺杀按升级牌价）。每店只有一个改造货位，删卡因此按"每店首次"价。
- `td-run` 加 `publicDeck / shop / shopBought`；`beginRingField` 把公有牌堆带进战场，`finishRingField` 写回单局，
  商店的删 / 加 / 升级跨环继续生效（40 张下限只约束公有牌堆）。`td-pool` 的四个卡池改造函数改为只要求
  "卡池 + 日志"的宿主（`TdPoolHost`），战场与单局共用同一份实现。
- 页面：商店站「进入商店（6 个货位）」→ 五类商品一键购买、改造货位按 `<details>` 展开动作与目标 → 「离开商店」。
- 存档：`loadTdSession` 为旧档补 `shop: null / shopBought: [] / publicDeck: 52 张`。
- 检查：新增 `_checks-td-shop.ts`（已登记清单，40 条），`npm run check -- TowerDefense` 11 片全过（128 秒）。
- 遗留：战法卡目前只进池，`beginTdLayerBattle` 仍传 `allyTactics: []`，塔防层战斗里战法不生效（P4 遗留）。

**进度 2026-12-07 — 战斗界面顶部信息条已完成**：
- 取数收在 `td-session.tdBattleBarInfo(session)`：帅旗耐久 / 上限（`FLAG_HP`）、当前环 / `RING_BATTLES.length`、
  本轮次、本层（`pendingFloors[0]`）与 S·C（`sOf` / `cOf`）、是否已成牵制（S < C）、本轮剩余费用；
  没有战场或没有待打层时对应字段为空，页面不渲染或只显示前半段。
- `GamePage.tsx` 在 `.game-main` 顶部加一条 `.td-battle-bar`（暗底金边、`max-width: calc(100% - 200px)`，
  给右上角牌堆 / 记牌 / 弃牌小框让位），CSS 写在 `GamePage.css`。
- 判定改用 `isTdBattleActive()`：GamePage 拿的是 `GameStateClientView`，`td-turn.isTdBattle` 认的是引擎侧
  `GameState` 的 WeakSet，判不着；配合 `getTdSession()?.field` 才算"这一层正在打"。
- 检查：`_checks-td-battle.ts` 加 `[顶部信息条的取数]` 8 条（无战场返回 null、帅旗 / 环 / 轮 / 层标签 / S·C / 费用
  与战场同源、S<C 标牵制、无待打层时不冒充某一层）。

**进度 2026-12-07 — P5 批量自对弈已完成**：
- `scripts/batch-tower-defense.mjs`（`npm run selfplay:tower-defense`）+ `checks/modes/TowerDefense/_selfplay-td.ts`：
  逐种子 spawn 一局完整 10 环，产物 `summary.txt / summary.json / runs.jsonl / crashes.jsonl` 进 `.batch/tower-defense-<时间>/`。
  程序玩家：种子派生分支与三连选、补给站固定策略、部署"先补有敌人的层"、非武将卡按目标类型用掉；默认关重搜索，8 局约 5 秒。
- 首轮基线（难度 0，种子 1000–1007）：通关 0 · 失守 5 · 未结束 3；平均到第 2.5 环；第 1/2/3 环清空率 75% / 83% / 20%，
  **第 3 环精英战是当前硬墙**。
- 三个待定口径写进交接文档 §2.5：`tdDifficultyModifiers` 全仓未调用（难度目前不生效）、空层牵制加成会让环内不收敛、
  程序玩家只是下限。

**进度 2026-12-07 — 难度选择接线 + 删除加牵制值的术法**：
- 难度在开局页选（默认 0），`createField` 收 `difficulty`，`beginRingField` 带上；单层建局按 §5 映射
  `enemyExtraHand / enemyExtraDraw / enemyExtraMaxHp`，难度 4 给精英 / 首领追加一条确定性敌方战法，
  难度 5 首领战封印我方一个技能（程序代选，写进简报）；难度 0 在 `applyFloorResult` 里回 1 点体力。
  顺带把层战法按 key→label 接进 `tacticEffects`（P4 遗留的"战法不生效"一并解决）。
- 删除「护城河」「犄角」两张术法（连 `contention` 效果与 `contentionBonus` 状态一起删）：术法池从 11+11 变 9+9，
  C 只由场上武将推导，规则 5「无我方单位的层 C = 0」不再被术法破坏。`_checks-td-spells` 增两条守卫断言。
- 检查：`_checks-td-data` / `_checks-td-spells` / `_checks-td-battle` / `_checks-td-battle-play` 单跑全过。

**进度 2026-12-07 — P6 权重与经济校准（部分）**：
- 10,000 张地图实测：普通环事件 / 营地 / 宝箱 = 42.83 / 32.78 / 24.39%（设计 42.9 / 32.8 / 24.3），
  商店环 52.76 / 27.73 / 19.51%（设计 52.8 / 27.8 / 19.4）；事件六小类 22.05 / 19.87 / 18.05 / 14.94 / 13.01 / 12.05%
  与设计一致。**两组权重都不需要改**。
- 经济：设计稿 960 是按"9.0 次事件"算的，但地图实际边际占比 42.8%、全程 7.3 次；按中位 40 只有 892。
  把事件金币从 20–60 抬到 30–70（中位 50）→ 964，三次商店进店 214 / 214 / 386，平均 321，落回 320 预算。
  区间常量与算法收进 `td-tables` / `td-map.eventGold`。
- 术法强度与通关率要看对局样本：22:40 前后工作区被并行会话重构引擎（`game-actions/index.ts` 拆分），
  所有依赖引擎的检查与批量都在 `registerResponseTables` 失败，这部分顺延到引擎恢复后补跑（交接文档 §2.5 已标注）。
- 详情与复现命令：`docs/log/2026-12-07-tower-defense-p6-calibration.md`。

**进度 2026-12-08 — P6 对局侧补跑（收口）**：
- 环内不收敛清零：首次 40 局 7 环被轮数上限截断 → 加「相持破阵」后 4 环 → 查出最后 4 环是程序玩家
  对"下层无守军"的敌人反复用退驻（中层↔上层来回推），策略改为"只在推下去那层有守军时才用退驻"，
  截断环 **0 / 40**（`.batch/p6-d0-v2`）。
- 难度生效：同样是种子 1000–1039，难度 0 平均到 2.9 环、第 2 环清空 72.5%；难度 3 平均 2.5 环、第 2 环清空 47.5%。
- 通关率不作为验收：难度 0 通关 0/40，硬墙在第 3 环精英（清空 13.8%）。初始部署 3→4、帅旗耐久 10→14
  两处敏感性实验都只把到达环数推 0.1–0.4 环，改不了通关，**两处数值保持原值**。
- 口径调整：P6 看"环内清空率曲线 + 平均到达环 + 漏怪数"；通关率要等程序玩家换成按星级择优的强策略再谈。
- 仍未完成：术法进阶强度（弱策略样本偏"见牌就打"）、难度 4 / 5 的实际难度（样本到不了第 6 环）。


### P5 自对弈与平衡（3–5 天）

- `scripts/batch-tower-defense.mjs`（照 `batch-roguelike.mjs`），`checks/modes/TowerDefense/_selfplay-td.ts`。
- 指标：通关率、翻车环、失守层分布、平均轮数、每场结余金币。
- 用 300 局样本核对 §6.4 经济模型（期望 960 金币、3 次商店 × 单店约 320）。

**验收**：0 崩溃/卡死；三难度通关率落在设计区间；无“某层必破”。

### P6 打磨（2 天）

存档版本迁移、失败重开、日志与战斗记录页、动画与音效接入。

**进度 2026-12-08**：四项全部落地——失败重开结果页已有；存档改成 `schemaVersion` + `migrateSessionPayload`
（旧 key `.v1` 兜底读一次后搬走）；塔防页加完整日志展开与「战斗记录」面板（每场单层战斗写一条，
随存档携带、上限 40 条）；部署 / 出牌 / 敌袭 / 清空 / 失守接 `playSfx` 与 `playResultSfx`，
CSS 补日志淡入与单位出现两处动效。断言在 `_checks-td-run.ts` 的 `[存档迁移]`，11 片 178.9 秒全过，
`npm run build` 通过。详情见 `docs/log/2026-12-08-tower-defense-polish.md`。

## 5. 模式级验收

1. 难度 0 下，非诸葛连弩类构筑也能通关，且通关率 > 40%。
2. 每层失守次数分布不出现单层占比 > 40%。
3. 单局平均轮数与波次表设计的时长一致（目标 25–40 分钟）。
4. 金币结余在 −100 到 +150 之间，不出现全程无处消费。
5. `npm run check`、`npm run check:regression` 全通过。

## 6. 风险与对策

| 风险 | 对策 |
| --- | --- |
| 逐层建局的公共牌堆回写遗漏，层间牌数漂移 | P1 断言“层间张数守恒”，每层结算后统一回写 |
| 部分武将没有主分类，牵制值取不到 | 兜底 1×，并在 `_checks-td-data` 覆盖全部武将 |
| 疑兵 / 犄角这类整层增益过强 | 先做成表内常量，自对弈后只调数值不改结构 |
| 每层战斗拖到 40 轮上限 | 沿用现有 `maxRounds` 兜底，未清空按留在本层处理 |
| 四层 UI 与 `GamePage` 的战斗界面切换卡顿 | 战斗走现有会话，页面只做状态栏，不重复渲染棋盘 |

## 7. 提交纪律

- 新增目录、路由、大厅入口属于结构改动，单独一次提交；P1–P3 的行为改动分阶段提交。
- 每阶段结束跑 `npm run check -- tower`，P1 之后追加 `npm run check:regression`。
- 临时脚本放 `checks/` 或 `.batch/`，不落仓库根目录。
