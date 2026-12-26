# 血战到底模式（8 席双阵营）

> 状态：初版已实现（2026-12-26）。规则以作者给出的 7 条为准；未提及部分沿用经典身份玩法。本文记录落地口径、状态机与维护边界。

## 规则基线

- 对战双方为冷色、暖色两个阵营，每方由 **一名选手** 操控 4 名武将，共 8 席。冷色占 1–4 号位，暖色占 5–8 号位，同阵营相邻落座。
- 座位表下标 `0…7` 依次对应 1–8 号位，按逆时针递增。冷色逆时针方向的第一席为 1 号位；1 号位只决定编号、距离与展示基准，不决定首个行动者。
- 每方选到 9 名武将：4 名首发上场，5 名进入备选池。任意一方累计阵亡达到 **6** 名武将时立即失败（第 6 次阵亡时备选池已空，不再补人）。
- 没有主公、主帅、忠臣等身份位；4 名上场武将地位相同，不享受主公体力加成，主公技一律不生效。
- 牌堆、起始手牌与基础流程沿用经典身份玩法：8 席各发 4 张起始手牌，无 4v4 的 8 号位加牌与 7/8 号位置换；牌堆沿用现有竞技牌堆与「牌堆优化」开关。
- 单机语境下「队内可交流、通牌」落地为同阵营信息全开：己方 4 席手牌始终可见，对方只显示手牌数。每方只有一名选手，不额外实现聊天系统。

### 与 4v4（王者之战）的差异

| 项目 | 4v4 | 血战到底 |
| --- | --- | --- |
| 阵营座位 | 随机阵型，主忠交错 | 固定 1–4 冷、5–8 暖 |
| 身份位 | 每方 1 主公 + 3 忠臣 | 无身份位，4 席平权 |
| 主公技 | 主公位生效 | 不生效 |
| 禁将 / 选将 | 共用池 24 将，同序列 | 相同序列；不用 4v4 专属武将 |
| 布阵 | 轮流依次亮出 | 双方同时提交，均确认后一起亮出 |
| 行动顺序 | 固定 1→8 号位 | 冷先选，暖后选，从未行动角色中交替选择 |
| 阵亡 | 主公阵亡即败；有主公奖惩 | 无身份奖惩；留至多 5 张手牌并替补；第 6 次阵亡败 |
| 胜负 | 主公阵亡 / 造王 | 累计阵亡达到 6 |

## 禁将、选将与布阵

### 序列

- **禁将**：共用将池翻开 24 名候选，从暖方开始 `1-1-1-1-1-1`。展开为暖、冷、暖、冷、暖、冷，每方禁 3 名。
- **选将**：从暖方开始 `1-2-2-2-2-2-2-2-2-1`，共 18 步，每方 9 名。展开为：暖 1；冷 2、暖 2、冷 2、暖 2、冷 2、暖 2、冷 2、暖 2；冷 1。**最后一步属于冷方**，双方各 9 名。
- 候选池取当前模式武将池（默认乱斗池，可在开局设置切换），洗牌后抽 24 名；**不追加** 4v4 专属武将（如依赖主公位的 SP 董昭）。禁选结果公开。

### 同时布阵

- 选将结束后双方各有 9 将。每方把自己的 9 将分成「4 名首发」与「5 名备选」，并决定 4 名首发在本方 4 个座位上的摆放。
- 「同时」指 **双方都提交后才知道对方选择**：先提交方的阵容不得出现在对方视图中，也不得成为后提交方的决策依据。
- 单人对 AI：AI 在布阵阶段开始时算好并提交自己的 4 席（客户端视图对其脱敏），人类通过布阵页提交；两边都 `ready` 时一起亮出并进入对局。
- 本地双人：按「暖方提交 → 覆盖交接 → 冷方提交 → 一起亮出」的顺序录入，信息上等价于同时布阵。交接期间切到对应阵营视图，不能看到对方手牌或布阵。
- 提交内容为按本方 4 个座位顺序排列的 4 个武将 id，必须是该方已选 9 将中的 4 个互不重复武将；剩余 5 个自动进入备选池（保持选将顺序即可，备选池本身无先后）。

### 布阵态

```ts
export interface BloodyDraftState {
    phase: 'ban' | 'pick' | 'deploy'
    candidates: string[]                    // 24 名候选
    banned: string[]                        // 6 名，按禁将顺序
    picks: { faction: Faction; generalId: string }[] // 18 条，按选将顺序
    /** 各方已提交的 4 席（按本方 4 个座位的顺序：冷 1–4，暖 5–8） */
    deployBySide: Record<Faction, (string | null)[]>
    deployReady: Record<Faction, boolean>
    /** 双方均已确认并已公开映射到 8 席；公开后不再脱敏 */
    deployRevealed: boolean
}
```

- `toClientView` 在双方未都 `deployReady` 时把对方的 `deploy` 掩成空数组，只保留对方的 `deployReady` 状态；`BloodyDraftPage` 不接触完整状态。
- 双方都确认后写入 `state.generals` 的 8 个座位，`phase` 切到 `PLAYING`；`bloodyDraft` 保留供复盘与日志查看。

## 开局

- 落座后创建 8 个 `GeneralInstance`，座位角色统一为新值 `SeatRole.BLOODY_FIGHTER`；`applyLordSkillModeRule` 按无主公位处理，将主公技写入 `lostSkills`。
- 每席发 4 张起始手牌，共 32 张；无额外加牌、无置换、无「起始手牌」询问。
- 全部 8 席的「游戏开始时」技能在进入首个行动选择前结算一次，顺序为 1→8 号位。若其中有询问，队列清空后进入行动选择，不自动开始某个角色的回合。
- 首个行动者由冷色方选择，不是 1 号位自动先手。

## 行动选择与行动轮

### 选择流程

- 冷方先选择一名己方存活且本轮未行动过的角色行动；其回合完整结束后，轮到暖方从己方未行动角色中选择一名；如此交替。
- 用 `BloodyBattleState.actedSeats` 记录**当前行动轮**已消耗过选择机会的座位，不复用引擎的 `hasActed`（后者还会被额外回合、跳过回合改写，语义冲突）。
- 选择即记账：角色被选中时把该座位加入 `actedSeats`，然后进入其回合。若其回合被跳过（如翻面），仍然算已行动。
- 若轮到的一方已无未行动角色，而对方仍有，则前者跳过，由后者连续选择，直到双方都没有未行动角色；随后进入新的行动轮。
- 新行动轮：清空 `actedSeats`，所有当前存活席位重新可被选择，仍由冷方先选。
- **已行动严格按座位记账**：8 个座位各行动一次即为一轮。替补上场的武将沿用原座位的已行动状态；若该座位本行动轮已行动过，新武将本轮不能再被选择。因此一方不会因替补而多出行动次数。

### 轮次与技能口径

- 血战到底的「行动轮」就是技能文本里的「轮」，以 `roundSerial` 为准：每个新行动轮只递增一次，且在该轮开始时统一触发「每轮开始时」类钩子、结束时触发「每轮结束时」类钩子。
- 替补入场 **不得** 让 `roundSerial` 递增，也不得改写该座位的 `actedSeats` 已行动记录；新武将承接该座位本轮的已行动状态。
- 现有引擎在 `runTurnStart` 里按 `roundSeen` 检测座位重复来递增 `roundSerial`。血战模式必须绕过这段自动逻辑，改由行动轮切换函数唯一递增；否则替补会提前刷新「每轮限一次」。
- 技能带来的额外回合（放权、连破、神速、迎驾等）照常在当前回合结束后先结算；**额外回合不写入 `actedSeats`**，不消耗该角色本行动轮的正常选择机会。额外回合中该角色死亡时，额外回合立即中止，走阵亡替补流程。

### 回合结束后的推进

1. 先走引擎现有的额外回合 / 额外阶段处理。
2. 若当前行动者死在自己的回合内：回合立即结束，不能用替补继续其回合；等替补与登场技能结算完后，进入下一次行动选择。
3. 否则把选择权交给对方阵营（对方无未行动角色则转回己方，双方都无则开启新行动轮）。
4. 等待选择期间 `activeGeneralIndex = -1`，`waitingActorSide` 记录当前应由哪方选择；不得让 `resumeStalledTurn` 把这种状态当成卡死回合推进。

## 阵亡与替补

### 计数与胜负

- 任何原因导致的阵亡（伤害、失去体力、技能直接死亡等）都计 1 次，不区分击杀者与来源。
- 阵亡时先把该方 `deaths` 加 1。达到 6 时：
  - 立即清空该武将的区域牌与相关状态，写入 `winnerFaction = 对方`、`gameOverReason = 'X色方累计阵亡6名武将'`，清空待响应队列并结束对局；
  - 不再弹替补选择，也不再结算剩余的阵亡时/击杀后询问（与主公阵亡立即结束的对局口径一致）。
- 第 1–5 次阵亡：备选池必有至少 1 名武将（初始 5 名，减已经补上的次数）。若出现备选池为空但计数未到 6 的异常，按失败兜底并记日志。

### 无奖惩

- 删除身份玩法的击杀奖惩：击杀反贼摸三、主公误杀忠臣弃牌等一律不适用，也不套用统率、斗地主、欢乐成双、4v4 的阵亡奖励/惩罚。
- 「无奖惩」只关闭规则层面的奖惩；击杀者自身技能文本里的「杀死角色后」效果（如连破、绝烈、仇决等）仍按技能结算。

### 替补流程

1. **阵亡记账**：`alive=false`、`hp=0`，记录击杀者、日志、特效；`deaths[side]++`；执行阵亡前技能钩子（如行殇这类「死亡后、弃牌前」效果仍先看到旧牌区）。
2. **阵亡时询问**：完成旧武将的阵亡时技能与击杀后技能（未到 6 时）；此时旧武将仍在座位上，只是 `alive=false`。
3. **冻结替补选择**：把旧武将的手牌冻结为候选保留牌，记录 `pendingReplace`；此时旧武将的装备区、判定区、武将牌上的牌、废除栏、横置/翻面、技能标记、已发动限定技、已获得/失去技能等全部随旧实例作废。牌面仍留在场上供 UI 展示「最多保留 5 张」的选择，但不能再被其他结算改动。
4. **选择新武将**：从该方备选池选择 1 名，移出备选池。人类由所属阵营选手点选；AI 按替补策略自动选择。
5. **选择保留手牌**：若冻结的手牌不超过 5 张，全部保留；超过 5 张时，由同一选手选择至多 5 张保留（允许少于 5 张，UI 默认选满 5 张，可取消）。保留牌之外的手牌、装备区、判定区、武将牌上的牌全部置入弃牌堆。
6. **新武将上场**：在原座位创建全新的 `GeneralInstance`，沿用该座位阵营与操控者，`SeatRole.BLOODY_FIGHTER`，体力为武将定义的起始体力/体力上限，装备区、判定区、武将牌上牌区均为空，不摸起始手牌，手牌只放入上一步保留的牌。清除依附旧武将的临时牌面标记，保留牌名、花色、点数与牌自身效果（如【毒】）。
7. **立刻结算「游戏开始时」技能**：只对新武将执行一次它的「游戏开始时」技能；对「初始手牌」有定义的技能，以本次保留的手牌作为其初始手牌。弹出的询问全部结算完才继续。
8. **收尾**：保留该座位在 `actedSeats` 中的已行动记录（若本轮已行动过，新武将本轮不可再被选择），清理所有仍指向旧武将实例的待响应、延迟伤害尾、额外回合目标、延迟拼点等座位级残留；若旧武将是在自己的回合（含额外回合）中阵亡，立即中止该回合；然后回到行动选择或当前回合的正常续接。

### 状态清理的关键点

- 旧武将被替换成新对象后，`GeneralInstance` 上的大量技能字段自然清零；真正的风险是 **按座位下标存放在 `GameState` 顶层的状态**（待响应队列、`pendingDamageTails`、`roundSeen`、额外回合指针、延迟拼点、场地标记等）会串给新武将。
- 替补逻辑集中由 `bloody-replace.ts` 的 `clearSeatRuntime` / `finalizeBloodyReplacement` 处理座位级残留（伤害尾、放权、蜕骨额外回合等），并在 `replace` 前校验 `pendingReplace.seatIndex`；不能只依赖 `alive=false`。
- 阵亡时正在等待的 `pendingDamageTails` 属于旧武将，不能由新武将继承或继续结算；阵亡者若是当前回合行动者，更不能用新武将把该回合续跑下去。

## 数据结构

```ts
// shared/src/types/cards.ts
GameMode.BLOODY_BATTLE = 'bloody_battle'
SeatRole.BLOODY_FIGHTER = 'bloody_fighter'

// shared/src/types/state.ts
export interface BloodyDraftState {
    candidates: string[]                 // 24 名候选
    banned: string[]                     // 6 名，按禁将顺序
    banCursor: number                    // 已完成的禁将步数（0–6）
    picked: Record<Faction, string[]>    // 各方已选 9 将
    pickCursor: number                   // 已完成的选将步数（0–17）
    deploy: Record<Faction, string[]>    // 各方提交的 4 席；亮出前对对方隐藏
    deployReady: Record<Faction, boolean>
}

export interface BloodyReplacePending {
    seatIndex: number
    side: Faction
    candidates: string[]                 // 该方备选池可选的替补武将
    handCardIds: string[]                // 阵亡时冻结的原手牌 id
    stage: 'general' | 'hand'
    chosenGeneralId?: string
}

export interface BloodyBattleState {
    reserves: Record<Faction, string[]>
    deaths: Record<Faction, number>
    /** 本行动轮已行动过的座位下标（严格按座位，替补不重置） */
    actedSeats: number[]
    /** 非空表示正在等待该阵营选择下一名行动角色 */
    waitingActorSide?: Faction
    /** 最近一次被选为正常行动角色的阵营（额外回合不改写） */
    lastSelectedSide?: Faction
    pendingReplace?: BloodyReplacePending
    /** 当前行动角色因阵亡中止回合，替补完成后不再续跑该回合 */
    turnAbortedByDeath?: boolean
}
```

- `GameState` 增加 `bloodyDraft?: BloodyDraftState`、`bloodyBattle?: BloodyBattleState`、`bloodyHumanSide?: Faction`（单人模式用来区分玩家阵营，热座不设）。
- AI 端不新增随机来源；禁选、布阵、选角、替补与留牌都走确定性规则，随机种子仍由既有 `rng` 控制。
- `toClientView` 增加 `bloodyDraft`、`bloodyBattle` 的脱敏版本：`pendingReplace` 的候选与冻结手牌只对所属阵营可见，对方只看到「正在替补」；布阵未公开时隐藏对方 4 席。己方 4 席 `hand` 展开，对方隐藏。
- `ResponseType` 增加 `BLOODY_REPLACE_GENERAL`（从备选池点将）与 `BLOODY_KEEP_HAND`（选择至多 5 张保留牌）；行动角色选择不塞待响应队列，走独立的 `dispatchLocalBloodyChooseActor(seat)`，与统率三军选行动单元类似。

## 实现落点

| 文件 / 模块 | 改动 |
| --- | --- |
| `shared/src/types/{cards,state,protocol,general}.ts` | 新 `GameMode`、`SeatRole`、布阵/对局状态、新 `ResponseType`、客户端视图字段 |
| `client/src/modes/BloodyBattle/bloody-draft.ts` | 24 将候选、禁选/选将序列、同时布阵提交与校验、AI 禁选/选将/布阵 |
| `client/src/modes/BloodyBattle/bloody-match.ts` | 建局：8 席创建、无主公位、发 4 张、备选池、首轮等待冷方选角 |
| `client/src/modes/BloodyBattle/bloody-start.ts` | 初始 8 席「游戏开始时」结算；与替补共用单席开局钩子入口 |
| `client/src/modes/BloodyBattle/bloody-actor.ts` | 选角合法性、`actedSeats`、AI 选角；轻量模块避免与 `local-ai` 成环 |
| `client/src/modes/BloodyBattle/bloody-turn.ts` | 行动轮切换、`roundSerial` 递增点、回合中止；轮初/轮末钩子统一走 `client/src/engine/round-hooks.ts`；再导出 `bloody-actor` |
| `client/src/modes/BloodyBattle/bloody-replace.ts` | 阵亡计数、6 次判负、替补两步选择、清场与座位残留清理、新实例上场与单席开局技能、AI 替补点将/留牌 |
| `client/src/modes/BloodyBattle/bloody-draft.ts` | 含 AI 禁选/选将/布阵评分（复用 `draftScore`）；本模式不另设 `bloody-ai.ts` |
| `client/src/pages/BloodyDraftPage.tsx`（复用 `FourDraftPage.css`） | 禁选/选将/同时布阵界面；独立状态、复用 4v4 视觉样式 |
| `client/src/pages/game/BloodyGamePanels.tsx` + `.css` | 对局内选角面板、阵亡替补弹窗与保留手牌弹窗（GamePage / 热座共用） |
| `client/src/engine/game-actions/dying.ts` | 在通用结算与统率击杀奖励之前分出 `BLOODY_BATTLE` 分支；无奖惩、留牌、替补入队、6 次判负 |
| `client/src/engine/game-state.ts` | `checkGameOver` 血战分支、`toClientView` 脱敏与字段、建局/恢复辅助 |
| `client/src/engine/game-actions/respond.ts` / `ai-respond-branches.ts` | 处理 `BLOODY_REPLACE_GENERAL` / `BLOODY_KEEP_HAND` 及 AI 自动选择 |
| `client/src/engine/turn-advance.ts` / `turn-manager.ts` / `turn-start-phase.ts` | 回合结束后接血战推进；额外回合不消耗 `actedSeats`；绕过按座位的 `roundSerial` 自动递增；`resumeStalledTurn` 识别选角等待与回合中止 |
| `client/src/engine/game-actions/setup.ts` 及相关技能文件 | 抽出「单名武将的游戏开始时钩子」，初始开局与替补共用；血战/4v4 的轮初与轮末技能统一由 `client/src/engine/round-hooks.ts` 触发 |
| `client/src/engine/local-dispatch.ts` | 建局/热座/重开、禁选与布阵 dispatch、选角 dispatch、恢复存档、热座视图切换、模式名映射 |
| `client/src/engine/local-ai.ts` | `aiAct` 在无待响应且等待己方选角时调用血战选角；不要把血战送进统率三军 `aiChooseUnit` |
| `client/src/pages/LobbyPage.tsx` / `App.tsx` | 大厅模式卡片、阵营/热座选项、启动入口、布阵页路由 |
| `client/src/pages/game/**` | 8 席血战状态条（阵亡 x/6、备选数、已行动标记、当前选角方）、替补弹窗、热座交接 |
| `client/src/pages/GameOverPage.tsx` / `match-log` / `settings` 等 | 无主公位结算展示、模式标签、战绩与续局存档；检查所有 `GameMode` 分支 |
| `client/checks/modes/BloodyBattle/_checks-bloody.ts` + `checks-manifest.json` | 新增模式断言并接入 `npm run check -- bloody` |

### 容易漏改的通用分支

- `checkGameOver` 的兜底是「统率三军主帅阵亡」；新 `SeatRole.BLOODY_FIGHTER` 会被它误判成双方主帅都不存在。血战分支必须放在统率兜底之前。
- `dying.ts` 末尾的统率击杀奖励是默认兜底，血战分支必须在它之前 `return`，否则击杀者会凭空摸 2 张。
- `local-ai.ts` 中只有斗地主、欢乐成双、4v4 被排除在统率「选行动单元」之外；必须把血战也排除，并单独接入选角。
- `lethal.ts` 按模式判断「击杀是否直接结束对局」；血战只有第 6 次阵亡才结束，不能套用主公/主帅的致死逻辑。
- `applyLordSkillModeRule` 当前只允许 4v4 主公位；血战无主公位，走默认禁用分支，不新增例外。
- 所有 `switch (state.mode)` / `gameState.mode === ...` 都应改为显式包含 `BLOODY_BATTLE`，避免落入统率三军的默认分支。

## 关键风险与对策

| 风险 | 后果 | 对策 |
| --- | --- | --- |
| 座位下标状态串给替补 | 新武将继承旧武将的额外回合、延迟拼点、伤害尾或限次记录 | 新 `GeneralInstance` + `clearSeatRuntime` 清理座位残留 + 针对每类座位级字段写回归断言 |
| 「游戏开始时」实现分散在各模式建局函数 | 替补选出某些武将后技能不触发，且常规自对弈难以发现 | 抽出单席开局钩子注册表，初始开局逐席调用；用静态盘点覆盖全部 `ON_GAME_START` 技能，未登记即检查失败 |
| 阵亡发生在当前回合内 | 替补被当成原武将续跑回合，或回合被卡死 | 显式 `turnAbortedByDeath` 与行动轮推进状态；断言「自己回合阵亡、他人回合阵亡、额外回合阵亡、一轮多次阵亡」 |
| `roundSerial` 按座位重复递增 | 替补一行动就提前刷新「每轮限一次」 | 血战禁用自动递增，由行动轮切换唯一递增；断言替补后本轮不刷新、双方都行动完才刷新 |
| 新 `ResponseType` 被推进器当作卡死自动跳过 | 玩家来不及选将/留牌，替补被吞 | `advanceOnce` 的关键待响应保护名单排除两种血战响应，并给 AI 完整分支 |
| 同时布阵经客户端视图泄露 | 后手方看到先手阵容，破坏同时布阵 | 服务端状态掩码 + 独立布阵页 + 热座交接遮罩；断言未双确认前对方视图看不到已提交阵容 |
| 4v4 回归 | 复用 4v4 状态/页面时误改其顺序布阵与主公逻辑 | 血战使用独立 `BloodyDraftState` 与页面，只复用纯函数和样式；改完跑 `npm run check -- four` |

## 已确认口径

以下口径已由作者确认，实现按此执行：

1. **阵亡原因**：所有阵亡都计数，不要求「被击杀」有伤害来源。
2. **无奖惩范围**：只关闭身份玩法的击杀奖惩与各模式阵亡奖励；武将技能自身的「杀死角色后」效果保留。
3. **保留手牌**：手牌超过 5 张时由己方选手选择保留至多 5 张；不超过 5 张全保留。
4. **已行动严格按座位**：8 个座位各行动一次即为一轮；替补上场的武将沿用原座位的已行动状态，若该座位本行动轮已行动过，新武将本轮不能再被选择。
5. **额外回合**：技能给的额外回合不消耗「未行动过」名额。
6. **第 6 次阵亡**：立即判负，不再结算剩余的阵亡时询问。
7. **初始手牌与牌堆**：每席 4 张，无 4v4 的加牌/置换；牌堆沿用经典身份口径与现有优化开关。

## 开发顺序与验收

### 批次 1：共享类型与布阵

- 完成枚举、状态类型、布阵纯函数、AI 禁选/选将/布阵、布阵页、大厅入口与路由。
- 退出标准：不依赖战斗引擎即可走完「24 将禁选 → 各 9 将 → 双方同时布阵 → 公开 8 席」；单人、热座与续局恢复都可用；未公开前视图不泄露对方布阵。

### 批次 2：开局与行动调度

- 完成建局、无主公位、发牌、初始开局技能、选角 dispatch 与 AI 选角、双方跳过与新行动轮、额外回合隔离、`roundSerial` 口径。
- 退出标准：能按「冷选 → 暖选 → … → 新轮冷选」跑完整局，无牌局也能空转到第 6 次阵亡结束；禁止选择已行动角色；热座视图随选角方切换。

### 批次 3：阵亡与替补

- 完成阵亡计数、6 次判负、无奖惩、两步替补、留牌上限、清场与座位残留清理、替补「游戏开始时」技能、开局钩子覆盖检查。
- 退出标准：第 1–5 次阵亡均能选新武将并只带走保留手牌；第 6 次立即结束；击杀者手牌不因击杀增加、不因误杀减少；替补不继承旧武将任何标记或待结算。

### 批次 4：AI 与界面打磨

- 补齐 AI 选角、替补与留牌策略；补状态条、替补弹窗、已行动标记、备选与阵亡计数、结算页与日志文案；处理报 bug 现场包中替补状态的可读性。
- 退出标准：人类执冷/执暖与 AI 各跑多局无卡死；热座完整可玩。

### 验证矩阵

新增 `client/checks/modes/BloodyBattle/_checks-bloody.ts`，至少覆盖：

- 禁选 6 步归属、选将 18 步每方 9 将（冷方收尾）、24 名候选不含 4v4 专属武将。
- 同时布阵：单方提交不公开、双确认后公开；4 席不重复、剩余 5 将进备选池；对方视图脱敏。
- 座位与身份：冷 1–4、暖 5–8；无主公位与主公技；每席 4 张起始手牌；初始 8 席「游戏开始时」按座次结算。
- 选角：冷先手、交替、不能重复选已行动角色；一方无未行动角色时另一方连续选；新行动轮重置且冷先手。
- 额外回合不占 `actedSeats`；翻面跳过仍占名额；8 席各行动一次为一轮；已行动座位阵亡后替补上场，本轮仍不可再行动。
- `roundSerial`：替补不触发轮次递增；「每轮限一次」只在行动轮切换时刷新。
- 阵亡：任意来源计数；无身份奖惩；击杀者自身技能仍可触发；6 次立即判负且不再替补。
- 替补：冻结手牌超过 5 张时只能保留至多 5 张；装备、判定区、武将牌上的牌与全部标记清空；不摸起始手牌；新武将满体力上场；其「游戏开始时」技能立即触发一次。
- 残留清理：旧武将的延迟伤害尾、额外回合指针、延迟拼点、待响应均不带入新武将；自己回合阵亡则回合中止；`actedSeats` 的座位已行动记录保留给新武将继承。
- 可见性：己方 4 席手牌互相可见，对方仅手牌数；热座两个视图分别脱敏；布阵页正确切换所属阵营。

命令与回归：

```bash
cd client
npm run check -- blood
npm run check
npm run check:regression
```

另加 AI 自对弈冒烟：用固定种子跑多局完整血战（含选角与替补），要求 0 卡死、0 超时、0 异常；并手测「中断后继续」覆盖布阵阶段与对局中替补阶段。

---

## 相关文档

- 可复用的禁选序列与 4v4 对照：[mode-four-v-four.md](mode-four-v-four.md)
- 模式与页面接线：[arch-overview.md](arch-overview.md)
- 「游戏开始时」技能挂载口径：[arch-trigger-model.md](arch-trigger-model.md)
- 新增待响应上下文的命名与迁移：[data-pending-context.md](data-pending-context.md)
- 规则口径与断言联动：[test-skill-rule-baseline.md](test-skill-rule-baseline.md)