# 塔防模式：剩余需求交接（P4c 之后）

写这篇是为了新开对话能直接接着做，不用重新对齐口径。规则唯一权威仍是
`docs/design/mode-roguelike-tower-defense.md`；本文只写"还剩什么、落在哪个文件、怎么验收"。

## 1. 已经完成、不要重做的部分

- 文档：`mode-roguelike-tower-defense.md`（含开场部署、边际占比 42.9 / 32.8 / 24.3）、`mode-roguelike-spire.md`（爬塔改名）、`2026-12-07-tower-defense-plan.md`
- 数据层：`td-types.ts` / `td-tables.ts` / `td-cards.ts` / `td-waves.ts` / `td-map.ts`
- 战场：`td-battle.ts`（S/C、上行、帅旗、部署、`applyFloorResult`、`runRing`）、`td-layer-runner.ts`（`beginTdLayerBattle` 交互式建局）
- 卡池与术法：`td-pool.ts`（三区流转、技能/战法/装备/额外手牌、升星/删卡/加卡/术法升级、战役复原）、`td-spells.ts`（22 张术法）
- 单局：`td-run.ts`（环→两站→战斗→下一环、开局三次三选一、事件金币、营地二选一）、`td-session.ts`（会话 + localStorage + 战斗回跳标记）
- 页面：`TowerDefensePage.tsx` / `.css`、路由 `/tower-defense`、大厅入口、`GameOverPage` 回跳
- 检查（10 片，`npm run check -- TowerDefense`，约 240 秒，全绿）：
  `_checks-td-data` / `-waves` / `-battle` / `-battle-play` / `-ring` / `-pool` / `-spells` / `-map` / `-run` / `-draft`

另：`checks/engine/_checks-core.ts:1301` 曾有一处 `boolean | undefined` 类型错误，已用 `=== true` 修掉，`tsc --noEmit` 目前干净。

## 2. 剩余需求（按优先级）

### 2.1 宝箱：技能三选一

**已完成 2026-12-07**：`td-cards.makeSkillCard / skillChoices`、`td-run.beginChest / chooseChest`（候选存在 `run.chest`，
选完置空、跨环自动清掉未选的宝箱）、页面三选一按钮；断言加在 `_checks-td-data`（卡面取数与候选去重）与
`_checks-td-run`（3 张互不相同 / 开箱不进池 / 选定进池 / 只能选一次 / 跨环不泄漏）。原始口径留档如下。

- 生成宝箱站点时抽 3 张**互不相同**的技能卡作为候选，玩家选 1，进军团卡池。
- 落点：
  - `td-cards.ts` 新增 `makeSkillCard(generalId, skillId)`：从 `getGeneralById(id).skills` 里按 `skillId` 取 `name` / `description`，`cost = CARD_COST.skill`（2）；
    以及候选表 `skillChoices()`（从 `normalRecruitPoolIds()` + `rareRecruitPoolIds()` 展开所有武将的技能，按 `skillId` 去重）。
  - `td-run.ts` 新增 `beginChest(run)` → 3 张候选存进 `run.chest`；`chooseChest(run, cardId)` → 选中的进 `pool`、`run.chest = null`。
- 约束：技能卡与武将的绑定只是"来自哪名武将"（`generalId` 仅用于取文本与原属显示）；装载上限 2、同名技能不能重复，由 `td-pool.attachSkill` 已经保证，不要在宝箱侧再拦。

### 2.2 商店：6 货位 + 每店限购 1

**已完成 2026-12-07**：新模块 `td-shop.ts`（开店落具体内容、按动作定价、购买结算、限购），
`td-run` 加 `publicDeck / shop / shopBought`，`td-battle` 的 `TdFieldSeed` 收 `publicDeck`（跨环携带），
页面 6 货位 + 改造动作与目标选择，检查 `_checks-td-shop.ts`（已登记清单）。原始口径留档如下。

- 货位构成与价目已定：`td-map.makeShopStock`（4 件商品 + 军团卡池改造 + 公有牌堆改造）、`td-tables.SHOP_PRICES`。
- 需要补的**只有购买结算**：`run.shopBought`（每店已购货位 id）、金币扣减、货位效果：
  - 技能 / 战法：买下即进卡池（技能卡同上 `makeSkillCard`；战法卡按爬塔 `TACTICS` 的键构造，沿用 `td-cards` 现有口径）
  - 招募：进卡池的 1★ 武将卡（普通 / 稀有池由 `rarity` 决定）
  - 装备 / 额外手牌：进卡池
  - 军团卡池改造：三选一（删 / 升 / 加），复用 `td-pool.removeCard / upgradeGeneralCard / upgradeSpellCard / addCard`
  - 公有牌堆改造：沿用爬塔 §5.5–§5.6，落在 `publicDeck`，与军团卡池互不影响（40 张下限只约束公有牌堆）
- 商店固定在第 3 / 6 / 10 环（`isShopRing`），每店每个货位限购 1 次，离开商店后再回不可重复购买。
- 已做时的两点口径（改前未写死，实现时定下）：改造货位按**动作**计价（删 32 / 升 65 / 加 55；公有牌堆 48 / 90 / 50 或 90），
  每店只有一个改造货位，所以删卡一律按"每店首次"价；军团卡池加卡的三张候选只取武将 / 术法 / 装备 / 额外手牌，
  技能与战法不让从这里进池（它们各有专门产出口，绕过去会破坏获取规则）。
- 已知缺口：战法卡目前只是进池，`beginTdLayerBattle` 仍传 `allyTactics: []`，塔防层战斗里战法不生效（P4 遗留，不在商店范围）。

### 2.3 `GamePage` 顶部信息条

**已完成 2026-12-07**：`GamePage.tsx` 在 `game-main` 顶部渲染 `.td-battle-bar`，取数统一走
`td-session.tdBattleBarInfo(session)`（帅旗耐久 / 当前环 / 总环 / 当前轮 / 本层 + S·C + 是否牵制 / 费用），
样式在 `GamePage.css`；断言加在 `_checks-td-battle.ts` 的 `[顶部信息条的取数]`（无战场返回 null、各字段与战场同源、
无待打层时不冒充某一层）。原始口径留档如下。

- 塔防单层战斗复用 roguelike 房间；信息条要显示：帅旗耐久、当前环 / 总环、当前轮、本层 S / C、费用。
- **别用 `isTdBattle(state)` 判**：GamePage 手里的 `gameState` 是 `GameStateClientView`，`td-turn` 的标记挂在
  引擎侧 `GameState` 的 WeakSet 上，判不着。界面用 `td-session.isTdBattleActive()`（塔防页 `startFloorBattle`
  置 true、回塔防页置 false）再配 `getTdSession()?.field`，两者都在才算"这一层正在打"。
- "本层"取 `session.pendingFloors[0]`：`continueBattlePhase` / `beginRoundBattle` 都是先写 `pendingFloors` 再开打，
  首项就是正在打的那层；没有时应显示为空，不要退化成上/中/下层。

### 2.4 手工验收（必须做一次）

**状态：未做 2026-12-08**（浏览器自动化当次起不来，没有代替人工点一遍）。算法侧同一条路径已经用
`selfplay:tower-defense` 跑通（建局 → 逐层打 → 回写 → 下一环），所以剩下的只是界面接线要人眼确认。

- 一条完整路径：开局三选一 → 第 1 环选分支走两站 → 进环部署 → 至少一层交 `GamePage` 打完 → 收轮 → 第 2 环。
- 重点看：主将费用 0 且每轮在手、逐层回写后体力正确、`GameOverPage` 的"继续"回到塔防页而不是爬塔页、
  顶部信息条的环 / 轮 / S·C / 费用与塔防页显示一致。
- 2026-12-08 新增的三处也要一起看：完整日志展开后顺序正确、战斗记录面板在刷新后仍在、
  塔防音效受设置里的静音开关控制。
- 2026-12-08 界面改版也要看：大厅「进入塔防模式」先弹难度对话框（取消能回大厅）、暗背景上的文字对比度、
  120–150px 宽的卡面上立绘不压字、窄屏下弹窗可滚动。素材与改动清单见 `docs/log/2026-12-08-tower-defense-ui-art.md`。
- 验收结论写进 `docs/log/` 当日记录，不要只留在对话里。

### 2.5 P5 / P6（交接后的下一步）

**P5 已完成 2026-12-07**：`client/scripts/batch-tower-defense.mjs` + `client/checks/modes/TowerDefense/_selfplay-td.ts`
（`npm run selfplay:tower-defense -- --from=1000 --count=8 [--difficulty=0..5] [--max-rings=N]`）。
逐种子 spawn 一局完整 10 环，产物 `summary.txt / summary.json / runs.jsonl / crashes.jsonl` 落在 `.batch/tower-defense-<时间>/`。
程序玩家口径：开局三连选与分支按种子取、补给站固定策略、部署"先补有敌人的层"、非武将卡按目标类型用掉；
默认关重搜索，8 局约 5 秒。

首轮基线（难度 0，种子 1000–1007，8 局）：通关 0、失守 5、未结束 3；平均到第 2.5 环；
各环清空率 75% (1环) / 83% (2环) / 20% (3环精英)。**第 3 环精英战是当前硬墙**，P6 优先看它。

批量自对弈顺手暴露的三个事实（P6 前先定口径）：

1. **难度修正已接线（2026-12-07 当天下午）**：`tdDifficultyModifiers()` 现在由 `createField` 收 `difficulty`、
   `beginTdLayerBattle` 落到 `enemyExtraHand / enemyExtraDraw / enemyExtraMaxHp / enemyTactics`；难度 0 的回血在
   `applyFloorResult`，难度 5 的首领封技由程序代选（技能最多者优先，写进简报）。选难度现在真的改变对局。
2. **环内不收敛已从源头移除**：`contention` 类效果、「护城河」「犄角」两张卡与 `contentionBonus` 状态全部删除，
   术法池 9+9；C 只由场上武将推导，规则 5「无我方单位的层 C = 0」重新成立。空层不再可能被术法按住。
3. **P5 的玩家是下限不是上限**：只看"能不能被合理利用"，AI 不会为某层特意攒牌，通关率别直接当人类水平。

P6 进展（2026-12-07 晚 → 2026-12-08）：权重部分已用 10,000 张地图实测核对——普通环 42.83 / 32.78 / 24.39%、
商店环 52.76 / 27.73 / 19.51%、事件六小类 22.05 / 19.87 / 18.05 / 14.94 / 13.01 / 12.05%，与设计完全一致，**不改**。
经济按真实边际（7.3 次事件）重算：事件金币 20–60 → 30–70（中位 50），总金币从 892 回到 964，
三次商店进店金币约 214 / 214 / 386（均值 321）。详情见
`docs/log/2026-12-07-tower-defense-p6-calibration.md`。

对局侧在 2026-12-08 引擎恢复后补跑完毕（种子 1000–1039）：

- **环内不收敛已清零**。首次 40 局有 7 环被轮数上限截断，加「相持破阵」后降到 4，最后 4 环的成因是
  程序玩家对"下层没有守军"的敌人反复用退驻，把它在中层↔上层之间每轮推来推去（既不开战也不上行）。
  策略改成"只在推下去那层有守军时才用退驻"后，截断环 **0 / 40**。
- **难度确实生效**：同样 40 局，难度 0 平均到 2.9 环、第 2 环清空 72.5%；难度 3 平均 2.5 环、第 2 环清空 47.5%。
- **通关率不能当验收口径**：难度 0 通关 0/40，硬墙是第 3 环精英（清空 13.8%）。敏感性实验（初始部署 3→4、
  帅旗耐久 10→14）都只把到达环数推 0.1–0.4 环，改不了通关，因此两处保持原值。P6 的可比口径改为
  "环内清空率曲线 + 平均到达环 + 漏怪数"，通关率要等换掉弱策略之后再谈。

**仍未完成**：术法进阶强度（`spells` 计数只有弱策略样本，犒功 174 / 筑垒 88 明显是"见牌就打"的策略偏差）、
难度 4 / 5 的实际难度（程序玩家从未到过第 6 环，样本覆盖不到）、以及 §2.4 的界面手工验收。收口方式见
`docs/log/2026-12-07-tower-defense-p6-calibration.md` §4 与 §6。

**P6 打磨（2026-12-08）**：失败重开、存档版本迁移、完整日志与战斗记录面板、音效与两处 CSS 动效已完成，
改动与验证见 `docs/log/2026-12-08-tower-defense-polish.md`。存档现在带 `schemaVersion`（当前 2），
读档统一走 `migrateSessionPayload`，旧 key `.v1` 只读一次后搬走；改 `TdSession` 字段时必须同时加版本与迁移分支。

## 3. 纪律与坑

- 每次只动一层、只跑对应分片：`npm run check -- _checks-td-<片名>`；全量塔防约 240 秒，需要 ≥300000ms 超时。
- 新分片必须登记进 `client/checks-manifest.json`，否则 `npm run check -- <子串>` 会报"清单里没有匹配"。
- 结构改动与行为改动分开提交；`docs/design/` 只写当前口径，不写日期流水。
- 环境掉线时先只读核对上次写入是否落盘，再决定重放；不要因为切环境就重写文件。
- 页面里非武将卡的操作已接（术法 / 战法 / 技能 / 装备 / 额外手牌），改手牌 UI 时别把 `castSpell` 的目标选择逻辑再复制一份。
