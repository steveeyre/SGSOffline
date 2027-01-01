# 负载被拒（悲歌梅花）与冻结旧版本当陪练

日期：2026-12-15｜范围：`docs/log/2026-12-15-ai-strength-session-todo.md` 的 1.2「`trick_target_card_pick` 负载被拒」，以及"绝对棋力度量"的第一步（冻结陪练）。

---

## 一、负载被拒：根因是牌被重复塞进弃牌堆，不是 AI 挑错牌

### 现象

自对弈日志里的那一条：

```
[local-ai] 首个负载被拒绝，改发放弃
  { type: 'SKILL_PICK_CARD', skillId: 'caiwenji_jie_beige_discard', count: 2,
    payload: { cardIds: ['card_154', 'card_154'] }, error: '需要选择2张牌' }
[local-ai] 放弃也被拒绝，强制跳过以避免卡死
```

`[x, x]` 这种负载不可能是"挑了两张一样的牌"——引擎按"张数 + 每张都要能移除"校验，同一 id 出现两次必然整条被拒。所以问题不在选择逻辑，在**数据**。

### 根因链

1. `removeCardFromHandOrEquip`（`game-actions/damage.ts`）**自己就把牌推进弃牌堆**（手牌分支与装备分支都是）。
2. 八个技能处理函数在它之后又 `state.discard.push(removed)` 一次 → 同一张牌在弃牌堆里两份。
3. 弃牌堆洗回牌堆时不去重 → 牌堆里出现两条同 id 的牌。
4. 两条同 id 的牌陆续进手牌 → `ownPickableIds` 拼出 `['card_154','card_154']`，长度 2。
5. 悲歌梅花用这个长度算"要弃几张"：`want = min(2, ids.length) = 2`，`pushPickOwnCardAsk` 也只看 `candidates.length >= count` → 一条**付不出**的询问被发出。
6. AI 无论交 `[x, x]` 还是 `[x]` 都撞"需要选择2张牌"，技能白扔，再强制跳过。

### 修复

数据侧（治根）：删掉全部重复入堆站点，共 13 处。删除后弃置一张牌只进弃牌堆一份。

| 文件 | 技能 |
| --- | --- |
| `game-actions/sunquan-sp-skills.ts`（三处） | 制衡弃牌 / 克己放弃弃牌 / 克己弃牌 |
| `game-actions/zhangni-skills.ts`（两处） | 张嶷两条弃牌路径 |
| `game-actions/judge.ts`（两处） | 悲歌：付代价 / 梅花弃两张 |
| `game-actions/buzhi-skills.ts` | 弘德 |
| `game-actions/respond-confirm-cases.ts` | 解围 |
| `game-actions/respond-target-pick.ts` | 拆/弃类目标选牌 |
| `game-actions/skill-core.ts` | 暮往 |
| `game-actions/skill-resolve.ts` | 重铸 |
| `game-actions/responses/slash.ts` | 追击 |
| `game-actions/respond-target-pick.ts` / `respond-confirm-cases.ts` | 已并入上表 |

漏改的几处是**缩进变体**（`if ('error' in removed) break` 后面直接 `card.discardTurn = ...`，没有 `if (card) {}` 包一层），上一轮的批量正则没匹配到，第二轮按行扫才清干净。`zhangni-skills.ts` 里拼点赢家的那张牌（`usePindianDamageCard` 之后 `state.discard.push(card)`）经确认是**正常弃置**——它没有走 `removeCardFromHandOrEquip`，保留不动。

收尾复查脚本（`src/engine` 全目录扫"`state.discard.push` 前 4 行是否出现 `removeCardFromHandOrEquip`"）结果为 **0 处**，可以认为这一族缺陷已清空。

询问侧（治症状，防止下一次别的原因造成重复 id 时再翻车）：

- `game-actions/pick-card-ask.ts`：`ownPickableIds` 去重（同一张牌只算一张），并在第一次撞到重复时打一条带 id 的警告——询问张数就是用它算的，这里必须去重。
- `local-ai.ts`：`lowestValueCards` / `lowestValueCardsWithEquip` 交出的 id 去重（两条路径都是）。
- `ai-respond-targets.ts`：`respondSkillPickCard` 的选牌池先去重，再进各个分支。

### 断言

新文件 `checks/engine/_checks-pick-duplicate.ts`（已进 `checks-manifest.json`），7 条：

1. 同一张牌出现两次时可付 id 只算一张；
2. 去重后只有一张牌时「弃两张」的询问**不发**；
3. AI 交出的弃牌负载里没有重复 id；
4. 一张可付牌时「弃一张」的询问正常发出；
5. 询问张数与可付张数一致；
6. AI 的弃牌负载被引擎接受（不再出现"需要选择2张牌"）；
7. 弃牌真的结算了：手牌少一张、**弃牌堆只多一张**。

第 7 条在修复前是红的（弃牌堆 +2），是这一批"修复前会红"的证据。

```
$env:SGS_BUNDLE_SUFFIX=dup1; node scripts/run-engine-checks.mjs checks/engine/_checks-pick-duplicate.ts
```

### 复跑数字

- 强制界蔡文姬 10 局（种子 7200–7209、`--fast`、`_audit.ts --swing --force-general=caiwenji_jie`）：负载被拒 **0** 次、强制跳过 **0** 次。
- 随机池 30 局（种子 7100–7129、`--fast`）：悲歌弃牌触发 **0** 次、牌区重复 id **0** 处。说明这条路径在随机池里几乎撞不到，**必须强制武将才测得出**——这也解释了为什么它长期只以"偶发一次"的形式出现。
- 回归：`_checks-core` / `_checks-ai` / `_checks-ai-b` / `_checks-ai-legality` / `_wiring-gate-check` / `_checks-peixiu-juezhi` / `_checks-chengliu-zunjian` / `_checks-skill-cache` / `_checks-attack-range` / `_checks-taunt-profile` / `_checks-selfplay-repro` / `_checks-pick-duplicate` 全绿（`_checks-ai-b` 首跑那条 `[caozhen]` 缺口是并行会话中途状态，跑第二遍已转绿）。
- 补完最后 5 处后复跑：`_checks-pick-duplicate` / `_checks-core` / `_checks-ai-legality` / `_checks-ai` 全绿，`npx tsc -p tsconfig.json --noEmit` 干净。

### 还没解释的

原始那条日志里的 `card_154` 究竟从哪条路径的重复入堆来的，我没有回到当时的对局里逐帧复盘。按现在的证据，八个站点的重复入堆都能造成同样的终局症状，修掉它们之后症状无法再从这条路径产生；若日后警告 `[engine] 同一张牌的 id 在自己的区域里出现两次` 再次出现，说明还有别的地方在制造重复，那条警告会带 id 帮定位。

---

## 二、冻结一个旧版本当陪练

### 这一步做到了什么

- `scripts/freeze-opponent.mjs`：把当前 `src/`、`checks/opponent/`、以及**共享包 `shared/src`** 原样复制到 `.batch/opponents/<版本>/`，保持相对路径不变，并写 `MANIFEST.json`（逐文件 sha256、聚合 `srcHash`、`sharedHash`、`wireVersion`、node 版本）。
- 快照自己可以独立跑：里面的 `checks/opponent/_baseline.ts` 通过原有的 `run-engine-checks.mjs` 执行，import 到的是**快照自己的**引擎。
- 已冻结第一份：`.batch/opponents/v0-2026-12-15`
  - `srcHash beede186404a`，564 个文件，`sharedHash 196c1d820c9f`，wire version 1
  - 基准（10 局，种子 7000–7009，`--fast`）：5 胜 5 负、平均 344 步、2858 次决策、日志指纹 `3ee7528a66a8340b`
  - **连跑两次指纹一致**；把共享包换成快照副本前后指纹仍是同一个值 —— 说明"冻结"确实冻住了行为，不只是冻住了文件。

```
node scripts/freeze-opponent.mjs --id=v0-2026-12-15 --note="..."
SGS_BASELINE_GAMES=10 node scripts/run-engine-checks.mjs .batch/opponents/v0-2026-12-15/checks/opponent/_baseline.ts
```

`sharedHash` 这一项是必须的：`sgsoffline-shared` 不是 node_modules 里的包，而是 `client/tsconfig.json` 的 `paths` 指到仓库根的 `../shared/src`。只复制 `client/src` 的话，共享包改一个字这份"冻结版"就跟着变，冻结等于没冻。所以快照里带着 `shared/src` 副本 + 一份把 `paths` 指到副本的 `tsconfig.json`，esbuild 按入口就近取这份配置。

### 它现在能回答什么、不能回答什么

能：**"同一个冻结版本，在这些种子上必须给出这些结果"**。任何一批改动之后，把当前代码在同一批种子上重跑，指纹变了就是行为变了——这是不随代码漂移的对照面，也是后面所有 S 级改动的验收底色。

不能（在这一步内）：**"当前版和冻结版对打谁赢"**。这一步只给了"同一版本的复现"，对打要另外一条决策桥，见第三节（本轮已补上）。

---

## 三、当前版 vs 冻结版对打：配对座位的绝对标尺

### 为什么不需要跨进程

两套引擎都是"状态对象进、状态对象出"的纯函数集合，状态是普通对象。所以不需要把引擎塞进 `worker_threads`、也不需要 `SharedArrayBuffer` 往返：**两份引擎模块图各加载一份，同一张状态对象轮流喂给两边**就够了。谁出的招就用谁那套结算代码执行，旧引擎不认识的新技能根本不会由旧引擎来结算。

`checks/opponent/_duel.ts`：

- 冻结版 = `HUMAN_PLAYER_ID` 或 `AI_PLAYER_ID` 位（按 `frozenIsHuman` 决定），当前版坐另一侧；
- 公共脚手架（自动结算、无懈窗口、卡死续接、胜负判定）统一用当前版，双方一致，不构成偏向；
- 待响应按"这条 pending 归哪一方"分派给对应引擎，不混用。

### 两个必须做对的地方（都踩过坑）

1. **座位偏差**：`HUMAN_PLAYER_ID` 这一侧本身带优势。不做配对时，同引擎 40 局是 17:23（约 42.5%），看起来像"版本变弱"，其实是座位。现在**每个种子打两盘、双方换座位**，座位与先后手在配对里抵消——同引擎 60 局对照正好 30:30。
2. **武将池取交集**：新版本新增的武将旧引擎没有技能结算，混进去测的是"旧引擎不认识技能"，不是版本强弱。交集 401 个，够用。

顺手记一个把两边都拖死的坑：只换 `pickState.pool` 而不改 `poolVersion`，建武将时按 id 回查当前池的定义会查不到，武将的 `hp/maxHp` 变成 `undefined/NaN`，弃牌上限算不出来，整局停在 `discard` 阶段——症状是"两边都不出牌、也不报错"。

### 数字（种子 7000–7029，每种子两盘换座位 = 60 局，`--fast`）

| 口径 | 结果 | 平均步数 | 卡死 | 耗时 |
| --- | --- | --- | --- | --- |
| 同引擎对照（两侧都当前版） | 30 : 30，胜率 **50.0%** | 265 | 0 | 66s |
| 冻结版 vs 当前版 | 27 : 32，1 平，当前版 **45.8%** | 309 | 0 | 82s |

**怎么读这个 45.8%**：这一份快照就是今天从当前代码拍的，两边代码只差"删掉 13 处重复入堆"，所以它本身就是**空档（null band）**。45.8% 说明这套尺子在 60 局下的噪声宽度大约 ±13pp（95% 区间 33%–59%），10pp 级别的提升要 200 局以上才看得见。它的价值不在这个数字，而在于**以后每批改动都能给出一个不随代码漂移的胜率**。

同引擎对照的意义是把"座位 + 时序"压到 0：对照不是 50% 时，对打出来的任何偏差都不能归给版本。

### 用法

```
npm run duel                     # 冻结版 vs 当前版，默认 30 个种子 × 2 = 60 局
npm run duel:control             # 同引擎对照（座位/时序校准，必须接近 50%）
SGS_DUEL_SEEDS=100 npm run duel  # 加密到 200 局
SGS_DUEL_DEBUG=1 npm run duel    # 卡死时打印局面
```

结果落在 `.batch/opponents/v0-2026-12-15/`：`duel-vs-current-60.json`、`duel-control-60.json`（逐局 seed/座位/胜方/步数，便于配对复盘）。

### 局限

- 只测 `--fast`：搜索路径有采样，跨版本没法保证可复现；要测"带推演"的强弱得先解决采样契约。
- 两份引擎共用**同一份** `sgsoffline-shared`：快照里那份 `shared/src` 副本在这条路径上没被用到，共享包漂移会同时影响两边。
- 池上限 401（交集）：纯新增武将的强度改进测不出来，只能测共同池内的决策质量。
- 只覆盖 `createLocalMatch` 的经典建局，不含斗地主/欢乐成双。

---

## 风险与未决

- `.batch/` 在 `.gitignore` 里：快照和基准只存在本机，换机器/清目录就没了。要不要把 `MANIFEST.json` + `baseline.jsonl`（都不大）搬到版本库里，等确认。
- 快照是在**并行会话仍在改 `src/engine`** 的时候拍的（拍完后并行会话还在改 `src/engine`，这回冻的是 `srcHash beede186404a`）。以后每批改动前先重拍一份，`srcHash` 不同的两份快照不能拿来互相解释。
- 待办清单 1.1（伤害牌目标拆两层）、1.4（技能桶放弃率抽查）仍未动；界黄月英【奇才】②、吕布-竞【无双】仍等确认。