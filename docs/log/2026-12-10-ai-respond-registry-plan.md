# AI 响应块注册表（B2）拆块清单

B2 的目标只有一个：**把 `ResponseType` 在 AI 侧的散落分支收成一张登记表**，让「新增一个询问类型」这件事在 `tsc` 阶段就报错，而不是等对局里 AI 静默不动。本文只出清单，不动代码。

## 1. 现状：AI 侧只有两个入口，其中一个是 `default`

`aiRespond()`（`client/src/engine/local-ai.ts:970`）是 AI 响应期的唯一入口，`switch (pending.type)` 在 983–1007 行：

```text
case DODGE / AOE_DODGE                     → respondDodgeOrAoe()
case ATTACK_DUEL / AOE_ATTACK
     / BARBARIANS_RESPONSE / ARROWS_RESPONSE → respondSlashOrAoe()
case PEACH_SAVE_ASK                        → respondPeachSave()
case SKILL_ACTIVATE_CONFIRM                → respondSkillActivateConfirm()
default                                    → respondSkillInteractions()
```

`default` 后面挂着 **47 个类型**，也就是 66 个枚举成员里除了上面 8 个之外的全部。这带来三个后果：

1. **没登记的类型不会报错。** 新加一个 `ResponseType`，`aiRespond` 的 `default` 会把它塞进 `respondSkillInteractions`，那里自己的 `default: break`（`ai-respond-branches.ts:3027–3028`）不写任何 `payload` 就返回——AI 表现为「收到询问但什么都不做」，日志里只有一条拒绝动作或干脆没有。这是 onboarding 时最难定位的一类现象。
2. **47 个 `case` 没有任何分段注释。** `respondSkillInteractions` 占 `ai-respond-branches.ts:2206–3031`（826 行），`switch` 体内 47 个 `case` 连续排布，单个 case 1–138 行，最长的 `JUDGE_INTERVENE` 138 行。想读「奇制怎么选目标」必须从头滚到 2316 行。
3. **函数名与职责不符。** `respondSkillActivateConfirm` 名字指一个类型，实际是 1,599 行（158–1757）的技能发动确认决策，且**一次都没提 `ResponseType`**——它按 `skillId` 分支。新人按名字找 `SKILL_ACTIVATE_CONFIRM` 的处理，会在这里看到与名字无关的一千多行。

另外还有一处必须顺手清掉的调试残留：

```text
ai-respond-branches.ts:2136  try { require('node:fs').appendFileSync('C:/Users/ASUS/.../.batch/respond-dbg.log', ...) } catch {}
ai-respond-branches.ts:2216  （同上，respondSkillInteractions 入口）
```

硬编码绝对路径写文件，在别人的机器上必然抛错、被空 `catch` 吞掉。它不影响行为，但会让接手人怀疑「这里是不是在记账」。

## 2. 与 UI 侧的对照：两张 47 项的表，差 2 项

UI 的 `handled-types.ts` 也是 47 项。两边差集（实测）：

| 差集 | 类型 |
|---|---|
| UI 有、`respondSkillInteractions` 没有 | `PEACH_SAVE_ASK`、`SKILL_ACTIVATE_CONFIRM` |
| `respondSkillInteractions` 有、UI 没有 | `SKILL_LUANWU_RESPONSE`、`SKILL_TIAOXIN_RESPONSE` |

前两个不是缺口——它们在 `aiRespond` 的外层 `switch` 里各自有专属函数（`respondPeachSave` / `respondSkillActivateConfirm`）。后两个 UI 缺是因为它们属于「替代响应」，由兜底块接管。**所以 AI 侧的真实覆盖是 47 + 2 = 49，UI 侧是 47，缺口为 0。** 这句话现在只能靠人读三个文件才能得出，登记表能把结论写死。

## 3. 目标形状

新建 `client/src/engine/ai-respond/`：

```text
ai-respond/
├── index.ts                 AI_RESPOND_HANDLERS：Record<ResponseType, Handler | Route>（66 键全填）
├── types.ts                 AiRespondHandler 签名（收 payload / traceCandidates / traceMeta）
├── dodge-or-aoe.ts          现 respondDodgeOrAoe（2 类型，244 行）
├── slash-or-aoe.ts          现 respondSlashOrAoe（4 类型，118 行）
├── peach-save.ts            现 respondPeachSave（1 类型，80 行）
├── skill-activate-confirm.ts 现 respondSkillActivateConfirm（1 类型，1,599 行；本批只搬家不拆）
└── skill/                   47 个 case 按机制分 10 个文件（见 §4）
```

`index.ts` 的形状：

```ts
type AiRoute = 'engine-only' | { delegate: AiRespondFamily }
export const AI_RESPOND_HANDLERS: Record<ResponseType, AiRespondHandler | AiRoute> = { ... }
```

`aiRespond` 改成查表，**删掉 `default`**：查不到就 `throw`（`NODE_ENV=test`）或写一条 `console.error` 后原样返回（避免线上炸对局）。原先 8 个显式 `case` 变成表里的 8 条 `{ delegate }` 记录，`respondSkillInteractions` 这个函数消失。

## 4. 47 个 `case` 的分块（行数=现 `case` 体行数）

| 文件 | 类型 | case 数 | 行数 |
|---|---|---|---|
| `skill/give-cards.ts` | `SKILL_MIJI_GIVE` `SKILL_YIJI_DISTRIBUTE` `SKILL_ZHONGYONG_GIVE` `SKILL_GIVE_CARDS` `SKILL_JINQU_DISCARD` | 5 | 135 |
| `skill/pick-cards.ts` | `SKILL_FANKUI_PICK` `SKILL_QIANXI_PICK` `SKILL_QICE_PICK` `SKILL_TUXI_CHOOSE` `SKILL_SHANGYI_PICK` `SKILL_DUFENG_CHOICE` `SKILL_PICK_CARD` | 7 | 93 |
| `skill/choose-target.ts` | `SKILL_GANGLIE_TARGET` `SKILL_DIANHU_TARGET` `SKILL_SHUOMENG_TARGET` `SKILL_QIZHI_TARGET` `SKILL_CHOOSE_TARGET` `SKILL_LEIJI_TARGET` `SKILL_SHENSU_TARGET` `SKILL_LUANWU_PICK_TARGET` | 8 | 88 |
| `skill/two-way-choice.ts` | `SKILL_GANGLIE_CHOICE` `SKILL_FANJIAN_CHOICE` `SKILL_FANJIAN_SUIT` `SKILL_KUANGGU_CHOICE` `SKILL_QIMOU_HP` `SKILL_TIANXIANG_CHOICE` `SKILL_TIANXIANG_OPTION` `SKILL_QIANLONG_JUE` `SKILL_SHUOMENG_CARD` | 9 | 64 |
| `skill/arrange.ts` | `SKILL_GUANXING_ARRANGE` `SKILL_YINGHUN_CHOOSE` `SKILL_YINGHUN_DISCARD` | 3 | 87 |
| `skill/substitute-response.ts` | `SKILL_TIAOXIN_RESPONSE` `SKILL_LUANWU_RESPONSE` `SKILL_LUANWU_EXTRA_SLASH` `BORROW_SWORD_RESPONSE` `SKILL_LIULI_REDIRECT` `SKILL_ZHONGYONG_SLASH` | 6 | 68 |
| `skill/equip-effects.ts` | `EQUIP_DOUBLE_SWORDS_CHOICE` `EQUIP_KYLIN_BOW_CHOICE` `EQUIP_ICE_SWORD_PICK` `FIRE_ATTACK_SHOW` `HARVEST_PICK` | 5 | 65 |
| `skill/trick-target-card-pick.ts` | `TRICK_TARGET_CARD_PICK` | 1 | 61 |
| `skill/judge-intervene.ts` | `JUDGE_INTERVENE` | 1 | 138 |
| `skill/misc.ts` | `LANDLORD_REWARD` `SKILL_SHENSU_EQUIP` | 2 | 16 |

合计 47 个类型、815 行，与现状 `switch` 体行数一致（已用 `.batch/review2-b2-cases.mjs` 对齐）。

分块依据是「读的人带着什么问题来」：来问「这技能选谁」的看 `choose-target`，来问「二选一怎么定」的看 `two-way-choice`。两个超过 100 行的（`JUDGE_INTERVENE` 138、`SKILL_ZHONGYONG_GIVE` 63）各自独立成文件，不再切。

## 5. 不进 handler 的 11 个类型

| 类型 | 理由 | 登记为 |
|---|---|---|
| `PEACH_GARDEN_HEAL` | 引擎按牌结算，AI 无决策点 | `engine-only` |
| `NEGATE` `PEACH_SAVE` `NEGATE_CHANCE` | 只在 `local-ai.ts:1059` 的 `XIAHUI_RESPOND_TYPES` 集合里出现，`aiRespond` 无分支 | `engine-only`（若确需 AI，单开一条 issue） |
| `HARVEST_CHOICE` `SKILL_LUOSHEN_CONTINUE` `SKILL_RENDE_GIVE` `SKILL_YINGHUN_OPTION` `SKILL_ZHIJI_CHOICE` `SKILL_EIGHT_TRIGRAMS` `IRON_CHAIN_RECAST` | 全仓 0 引用（`src` / `shared/src` / `checks` / `scripts` 全扫，`ResponseType.X` 与裸字符串都算） | **已删**（见 §9），枚举 66 → 59 |

`NEGATE` 这三个值得注意：它们在 `XIAHUI_RESPOND_TYPES` 里有、在处理链里没有，等于「给一类不存在的询问准备了后置过滤」。删不删留作者定，先不让它们占 handler 位。

## 6. 守卫（`checks/repo/_ai-respond-registry-check.ts`）

1. **登记表键数 = 枚举成员数。** 过滤 `ResponseType` 的数字反查键（`typeof v === 'string'`）后比较，缺键即失败——这条是 B2 的核心价值。
2. **登记为 handler 的类型必须真的写 `payload`。** 对每个块文件做一次「导出函数体内出现 `payload.` 赋值」的文本断言，防止挂了空壳。
3. **`aiRespond` 里不再出现 `default:`。** 断言 `local-ai.ts` 的 `aiRespond` 函数体不含 `default:`，避免有人把兜底加回来。
4. **UI 与 AI 的差集写死。** 断言两表差集恰好是 §2 的四项，多一项少一项都失败——这条把「两张 47 项表是否对齐」变成可回归的事实。

## 7. 落地顺序（每步可独立提交）

1. 删两行 `appendFileSync` 调试钩子（2136、2216）。无行为变化。**✅ 已做（§9）**
2. 搬 4 个家族函数到 `ai-respond/`（纯移动 + 改 import），`aiRespond` 暂时保留原 `switch`。跑 `npm run check` 确认零漂移。**✅ 已做（§9）**
3. 把 47 个 `case` 按 §4 切块，建 `index.ts`，`aiRespond` 改查表、删 `default`。这一步是行为敏感点——`payload` 写入顺序与 `traceCandidates` 顺序必须逐字保持，否则 `check:swing` 会出现假的强弱变化。切法沿用 P2⑪ 的做法：先按行区间切、再逐块比对 `git show HEAD:` 同块。**待并行会话落定 `ai-respond-targets.ts` 后再动**
4. 补守卫三条（第 1、2、3 条），第 4 条等 §2 的四项确认后再加。

## 8. 不碰的东西

- `respondSkillActivateConfirm`（1,599 行）：本批只搬家，不动内部。它的问题不是「一个 switch 47 case」，而是按 `skillId` 的长 if 链，属于 AI 决策的另一个题目。
- `respondChooseTarget()`（`ai-respond-targets.ts:55–2248`，2,193 行）：它是所有目标类的**共用打分器**，被 47 个块反过来调用。先有登记表、再谈它。
- `respond.ts` 家族 9 文件（13,092 行）：引擎结算侧的分块逻辑与 AI 不同（按牌/按阶段而非按询问类型），不在 B2 范围。

## 9. 落地记录（2026-12-10 晚）

### 9.1 删 7 个 0 引用枚举（`shared/src/types/protocol.ts`）

`HARVEST_CHOICE`、`SKILL_LUOSHEN_CONTINUE`、`SKILL_RENDE_GIVE`、`SKILL_YINGHUN_OPTION`、`SKILL_ZHIJI_CHOICE`、`SKILL_EIGHT_TRIGRAMS`、`IRON_CHAIN_RECAST` 各删一行（连同行尾注释）。字符串枚举、显式赋值，删成员不改变其他成员的值，存档里的 `type` 字符串不受影响。删后 `ResponseType` 66 → **59**，全仓 0 引用项归零（探针见 `.batch/review2-type-refs.mjs`）。

### 9.2 删两行调试钩子

`ai-respond-branches.ts` 里 2136 / 2216 两行 `try { require('node:fs').appendFileSync('C:/Users/ASUS/.../respond-dbg.log', ...) } catch {}` 已删。它每响应一次写一行、路径写死在本机，`catch {}` 吞掉一切失败——排查期产物，不该留在源码里。

### 9.3 4 个家族函数搬家（纯移动）

| 文件 | 行数 | 内容 |
|---|---|---|
| `ai-respond/deps.ts` | 69 | `AiRespondBranchDeps` + 17 个 `export let` 活绑定 + `initAiRespondBranches` |
| `ai-respond/shared.ts` | 42 | `zhenyuReady`、`zhimengTarget` |
| `ai-respond/skill-activate-confirm.ts` | 1,611 | `respondSkillActivateConfirm`（本批不拆） |
| `ai-respond/dodge-or-aoe.ts` | 258 | `respondDodgeOrAoe` |
| `ai-respond/slash-or-aoe.ts` | 130 | `respondSlashOrAoe` |
| `ai-respond/peach-save.ts` | 118 | `respondPeachSave` |

`ai-respond-branches.ts` 3,032 → **861** 行，只剩 `respondSkillInteractions`（47 个 case）与再导出，等第 3 步拆。

**为什么 deps 要单独一个文件**：依赖原本是同文件里的 `let`，函数搬走后如果还从原文件 import 就形成
「块文件 → ai-respond-branches → 块文件」的循环。放进 `deps.ts` 后依赖方向是单向的
（`deps.ts` 只 import 类型 ← 块文件 ← 门面）。17 个 `let` 全部改成 `export`，块文件按名字 import 拿到的是
ESM 活绑定，`init` 之后读到注入值，因此块内调用点一个都没改。

**搬法**：用 TypeScript 编译器 API 读 AST，算每个函数真正用到的 import（`.batch/b2-move2.mjs`），
自动生成 import 块并按 `../` 改写深度；再按「HEAD 行多重集 - 新文件行多重集」核对没漏搬
（`.batch/b2-verify-move.mjs`，缺失 79 行全部是 import/`let` 声明，以及并行会话对 `ctx.*` 前缀改名、
`act` 字段带来的差异）。

### 9.4 顺手修一处跟着搬家掉队的断言

`checks/engine/_checks-engine-rules.ts:2526` 原本断言「`GamePage.tsx` 里出现 `negateAlertText(`」。
无懈面板在 P2⑪ 已搬到 `pages/game/panels/negate-panel.tsx`，断言没跟着改，于是全量 `check` 一直红一项。
改成读 `panels/negate-panel.tsx`，断言名去掉 `GamePage`。台账见 `CHANGELOG.md` F-251。

### 9.5 `PEACH_SAVE` 不是残留：把它落成真实决策点

结论先说：这三个名字（`PEACH_SAVE` / `NEGATE` / `NEGATE_CHANCE`）**不是改名忘删**，而是「决策真实存在、
但实现不在枚举上」的三种不同情况。全仓各只有 1 处引用，都在 `local-ai.ts` 的 `XIAHUI_RESPOND_TYPES`。

| 枚举名 | 语义 | 实现落在哪 | 本轮 |
|---|---|---|---|
| `PEACH_SAVE` | 是否为团队留一张【桃】而不是自己吃掉 | **原本没有**：只有 `local-ai-play.ts` 的 `surplusPeach \|\| hp <= 1`，`surplusPeach` 数的是自己手牌 | 补齐，见下 |
| `NEGATE` | 手里这张无懈打出去还是留着 | 已有：`NEGATE_THRESHOLD = 45` + `negateScore()`，深搜 `maybeRolloutNegate`（`negate_rollout` 默认开） | 不动 |
| `NEGATE_CHANCE` | 对手阵营握着无懈的风险 | 已有：`ai-forecast.ts:398 negateRisk()` → `teamResource(...,'negate').atLeastOne`，进打分的 `negateCounterDirection` | 不动 |

`PEACH_SAVE` 的坑在于它**只看自己手牌**：队友手上那张桃、队友是不是 1 血、本轮预计伤害都进不了判定。
按「桃在出牌阶段只能对自己用」这一条，它不需要 pending、不需要响应链，所以判定放在 AI 决策层：

- `client/src/engine/ai-peach-keep.ts`（新）：`peachKeepByRule()`，口径是**净收益对比**而不是阈值堆叠。
  - 事实输入（由调用点从局面取，调用点不自带系数）：`hp/maxHp`、`hand/handLimit`（后者取 `getHandLimit()`）、
    `teamPeaches`、`allyLowHp`、`incoming`、`selfWorth/allyWorth`、`exposure`。
  - 两条硬规则压在最前：没受伤不能吃（规则本身）；1 血且本轮确有伤害先抬自己。
  - 吃 = `HP_WORTH(12)` + 超上限张数 × `OVERAGE_WORTH(6)`（不吃的话弃牌阶段白扔）+ `exposure × keepGain`
    （躲开被拆/被顺，躲掉的就是「留」那一份价值本身）。
  - 留 = `HP_WORTH × clamp(allyWorth / selfWorth, 0.5, 2) × (队里只剩这一张 ? 1.3 : 0.3)`
    ——主帅 > 边锋、血量 > 上限、手牌多的人更能撑，全在 `survivalWorth()` 里，比值直接决定「保谁」。
  - 两边差不到 `PEACH_KEEP_TIE(4)` 返回 `null` 交推演。
- `survivalWorth({commander, hp, maxHp, hand})`：同一局内做相对比较的存活价值；
  `peachExposure(enemyHands)`：`1 - (1 - 11/156)^enemyHands`（【顺手牵羊】5 +【过河拆桥】6，牌堆 156；
  `deck-meta.ts` 的关键牌表没有这两项，故在函数里写死并注明）——只回答「这桃攥在手里还攥得住吗」。
- `deepEatPeach()`（`local-ai.ts`，紧邻 `maybeRolloutNegate`）：只在规则给 `null` 时跑。
  `rolloutAction(吃这张桃)` 对 `withSampledWorld(..., () => true)` 的空动作基线（同 plies / 同采样世界），
  中位数差过 `PEACH_PLAY_MARGIN = 8` 才改判；没开 `peach_rollout`、已在推演内、采样失败一律 `null`。
- 接线在 `local-ai-play.ts` 桃候选，开关 `peach_keep_team`（`ai-variant.ts`）打开才走新判定；
  关闭、或推演无结论时逐位退回旧口径 ⇒ 默认路径的 `hashAgg` 不变。
- 断言（`_checks-ai.ts` 末尾 10 条）：满血不吃 / 1 血先抬 / 队里够分就吃 / 只剩一张且主帅更值就留 /
  手牌超上限先吃 / 敌方拆顺暴露度高先吃 / `peachExposure` 单调 / 主帅价值高于同血边锋 /
  两可返回 `null` / `peach_rollout` 关闭时不做推演。

剩下的债（**本轮不动，等用户决定**）：这三个成员在 `ResponseType` 里永远不会有生产者，
而 `XIAHUI_RESPOND_TYPES` 那张后置过滤网其实与 `legal-gates.xiahuiLocksCard` 重复——
后者已经挡在出牌候选、响应候选、弃牌、弃置选牌每一个真实入口。删掉三个成员与那张网是行为中性的，
但属于「删名字」而不是「补决策」，所以留在这里等确认。

### 9.6 验证

| 项 | 结果 |
|---|---|
| `npx tsc -b --force` | 只剩并行会话的 `_checks-shan18.ts`（`BasicCardName.SLASH`），`ai-respond/*` 无错误 |
| `_checks-ai.ts` / `_checks-ai-b.ts` / `_checks-ai-legality.ts` / `_checks-engine-rules.ts` / `_checks-xunshu-zu.ts` | 全通过 |
| `_checks-td-battle.ts` / `_checks-td-ring.ts` | 通过（整环单跑 143 秒） |
| `npm run check:selfplay:fast` | 20 局 0 失败 0 拒绝，`hashAgg=c53a8b73b7c76cd3` |
| `npm run check`（全量） | **当前挡在并行会话的两处**：`game-actions/responses/direct-damage.ts` 从 `./shared` 引 `lieshiOptionUsable` 但没这个导出（esbuild 构建失败，`_checks-xusheng` 起全挂）；`_images-check` 原画映射/只留 webp 两项 |

## 相关文档

- [接手成本复评（第二轮）](./2026-12-10-onboarding-review-2.md)：本文是其 §3 的 B2 展开
- [触发器模型](../../docs/design/arch-trigger-model.md)
- [架构总览](../../docs/design/arch-overview.md)
