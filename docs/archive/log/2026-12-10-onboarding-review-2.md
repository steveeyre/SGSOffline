# 接手成本复评（第二轮）：P0–P2 之后还剩什么贵

> 结论先说：**「机械成本」已经还完了，「理解成本」还剩三块，都在引擎热区。**
> 第一轮报告里那些能靠改名/搬文件解决的东西（文件名记日期、`Deps` 里的 `any`、
> `pending.context` 无前缀、`index.ts` 与 `GamePage.tsx` 两个巨文件）现在都已清掉；
> 剩下的贵，不是因为乱，而是因为**三处实现长到必须整段读完**、**一张分发表被维护了五份**。

数据基准：`client/src` + `shared/src`，2026-12-10。

---

## 1. 现在这套代码的规模账

| | 文件 | 行 |
|---|---|---|
| 源码（含 shared） | 495 | 166,277 |
| 检查（`client/checks`） | 157 | 57,419 |

新人改一处规则，平均要读**源码 + 一份同规模的断言**。这不是坏事（检查就是防线），但意味着
「读懂 = 记住两份口径」，所以下面所有方案都优先做**减少需要读的入口数**，而不是继续拆文件。

- `>2000` 行：16 个文件；`>1000` 行：39 个；`>500` 行：78 个。
- 最大的五个：`generals.ts` 7,676、`roguelike-battle.ts` 3,437、`roguelike-run.ts` 3,380、
  `ai-respond-targets.ts` 3,084、`ai-respond-branches.ts` 3,027`。

文件大不是原罪（`generals.ts` 是数据）。真正的问题是**单函数**大：

| 函数 | 行数 | 位置 |
|---|---|---|
| `respondChooseTarget()` | **2,193** | `engine/ai-respond-targets.ts:55–2248` |
| `createOptionHandlers()` | **≈2,050** | `engine/game-actions/options.ts:82–2137`（整个文件就这一个函数） |
| `respondSkillActivateConfirm()` | **1,599** | `engine/ai-respond-branches.ts:158–1757` |

这三个函数是当前认知成本的主要来源：改任何一个技能的 AI 选择或选项结算，都得在这两三千行里
靠注释定位；IDE 的大纲视图只有三个条目，跳转基本失效。

---

## 2. 五类具体障碍（都带现数）

### 2.1 一张枚举，五张表：`ResponseType` 的子集各自漂移

`ResponseType` 有 **66** 个成员（当晚删掉 7 个 0 引用成员后为 59，见[拆块清单 §9](./2026-12-10-ai-respond-registry-plan.md)），而"哪种询问该谁处理"被维护在五个地方：

| 位置 | 覆盖 | 作用 |
|---|---|---|
| `pages/game/dock/respond/handled-types.ts` | 47 | 兜底按钮不该接管哪些类型 |
| `pages/game/respond-desc.ts` | 51 | 横幅文案 |
| `engine/game-actions/respond.ts` | 53 | 引擎侧受理 |
| `engine/game-actions/respond-confirm-cases.ts` | 18 | 确认类结算 |
| `engine/ai-respond-branches.ts` | 50 | AI 侧应答 |

**五个位置全部出现的类型只有 2 个。** 这不算错——不同层职责不同——但意味着新增一个询问类型时，
没有任何编译期提示告诉你「还有哪几处没实现」。上一轮刚踩过同构的问题：兜底块的手写排除清单
漏了 `SKILL_SHANGYI_PICK`，两层按钮同时渲染（见 `2026-12-10-context-shared.md` §4.19）。

### 2.2 出处式命名：16 个文件的注释在讲"它是从哪拆出来的"

`respond-skill-activate.ts` 的头注释是「由 `respond.ts` 拆出」，`card-play-tail.ts`、
`respond-tail.ts`、`local-ai-play-tail.ts` 的 `-tail` 记录的是"当初写到文件末尾没写完"，
`respond-simple.ts` / `respond-confirm-cases.ts` 的 `-simple` / `-cases` 也不是领域词。

`respond` 家族现状：9 个文件、13,092 行，名字分别是
`respond` / `respond-confirm` / `respond-confirm-cases` / `respond-simple` / `respond-target-pick` /
`respond-batch` / `respond-tail` / `respond-helpers` / `respond-skill-activate`。
**新人对这九个名字的第一反应是"它们按什么切的"，而答案是"按当初谁先写完"。**

### 2.3 `PendingContext` 是个 856 字段的共享黑板

字段数 856，`pendingCtx(pendingResponse)` 在 **124 个文件里出现 720 次**。
好处是"任何询问的任何上下文都能读到"，代价是：

- 读一个技能的结算，你无法从类型上知道它**该**读哪些字段；
- `as any` / `: any` 共 189 处，最集中的是 `auto-execute.ts`（18）、`card-use.ts`（15）、
  `turn-end-phase.ts`（15）——正是"不知道字段叫什么，先断言成 any"的地方；
- 另有 `as unknown as` 20 处、`!.` 125 处。

### 2.4 重复的隐式契约：一条规则写几遍

| 契约 | 次数 / 文件数 |
|---|---|
| `pendingCtx(...)` | 720 / 124 |
| `getGeneralById(...)` 取技能表 | 171 / 51 |
| `handleRespond(...)` | 132 / 34 |
| `emit.xxx(...)` | 92 / 21 |
| `pendingResponse?.type === ResponseType.X` | 75 / 32 |

其中「这名武将有没有这个技能」在引擎里已经收成 `generalHasSkill`（P1 做过棘轮），但仍有
8 处手写 `skills.some(s => s.id === ...)`；`acquiredSkills?.includes` 3 处。**新增一个"技能是否存在"
的口径，就要改十几处。**

### 2.5 悬空契约：注释承诺了、代码没有

`options.ts:2135` 是函数体最后一行：

```ts
        // ── 覆斗（谋曹爽）：与其各摸一张牌（红牌）/ 各失去1点体力（黑牌）
}
```

注释下面直接是 `}` `}`——**这一条 handler 不存在**。相邻的渐专（`caoshuang_mou_jianzhuan_target`）
是有实现的。两种可能：覆斗的选项处理被搬走时漏了，或本来就不该有。这条待作者确认，
在没有确认前不要补，因为"补"和"删注释"是两种相反的结论。

---

## 3. 简化方案

排序依据：**降低"必须读多少行"** ÷ **改动风险**。三档都给了验收方式。

### A 档：只动类型与文档，不改运行时（1–2 天，低风险）

**A1 把 `ResponseType` 的五个子集做成编译期互锁。**
在 shared 里加一张 `RESPONSE_HANDLERS: Record<ResponseType, { ui?: true; desc?: true; engine?: true; ai?: true; confirm?: true }>`，
各层现有代码改为**从这个表派生**（`RESPOND_BLOCKS` 的顺序表、`HANDLED_RESPONSE_TYPES`、
`respond-desc` 的查表、AI 分支的 switch 断言）。收益：新增类型时 `tsc` 直接报「ui/ai 未实现」，
不用再靠人肉比对。UI 侧已经是这个形状（`handled-types.ts` + 注册表），照抄到另外三层即可。

**A2 `pendingCtx` 改成按 `type` 收窄的重载。**
`pendingCtx(r)` 现在是 `PendingContext`（856 字段全可见）；改成
`function pendingCtx<E extends ResponseType>(r: PendingResponseOf<E>): PendingContextOf<E>`，
用一张 `ResponseType → 字段子集` 的映射表（可以先用"阶段"粒度：出牌 / 响应 / 技能询问 / 判定），
让每一处只看见本阶段字段。**运行时代码零改动**，只加类型；`as any` 的 189 处会有一批自然消失。

**A3 出处式命名的对照表（只给表，不批量改名）。**
先把 §2.2 那 16 个文件按"它负责哪一类询问/结算"填一张对照表，作者确认后再改；
改名要一次提交完成并让 `npm run check` 通过，别边移边改逻辑（仓库约定）。

**验收**：`tsc -b --force`、`vite build`、`npm run check` 全绿；A2 之后 `as any` 数量下降且不新增。

### B 档：结构化拆分，每步配 A/B（2–3 周，分批）

**B1 `options.ts` 的 2,050 行函数按技能包切开。**
现在它一个函数撑满整份文件，靠 **54 处** `// ── 技能名` 注释分段（`Select-String -Pattern '^\s{8}// ──'` 实测）。做法与上一轮拆 `index.ts`
相同：按现有注释边界切成 `option-handlers/<武将或家族>.ts`，`createOptionHandlers` 只做组装。
**行为零风险**：技能包注册表（147 包）与 `_skill-map-check` 已有锚点可比对，切完跑一次
`npm run map:anchors` 看锚点表是否只变了行号。

**B2 AI 侧两个巨型函数按 `ResponseType` 拆，和 UI 注册表同构。**
`respondChooseTarget()` 2,193 行、`respondSkillActivateConfirm()` 1,599 行，切法与 UI 的
`dock/respond/*.tsx` 一模一样：一个类型一个文件 + 一张顺序表。做完之后新人只需认识**一张表**
就能同时看懂"界面上出现什么"和"AI 会怎么选"，这是本轮收益最大的一步，也最费时间。

**B3 `PendingContext` 分片（只分类型，不动物理布局）。**
`PendingBase & ActionPhasePending & RespondPending & JudgePending`，字段名一个不改，
序列化与 `RESUME_VERSION` 不受影响。做完后每个 `pendingCtx()` 调用点能看出"这属于哪个阶段"，
856 字段不再是每处都要背的负担。

**验收**：每一步单独提交；`npm run check` + `npm run check:regression`；
涉及 AI 的用 `npm run selfplay:review -- --count=4` 看失误分类没有新增。

### 明确不建议现在做

1. **把 `PendingContext` 拆成多个独立对象**（改序列化/存档，风险远大于收益）；
2. **重写 AI 评分与候选生成**（`local-ai*.ts` 合计 5,000+ 行，没有回归基准前不动）；
3. **按武将拆 `generals.ts`**（它是数据表，拆了反而要维护 import 图）；
4. **给 `engine` 拆包**（收益是"看起来整齐"，代价是全仓 import 路径改动）。

---

## 4. 如果只做一件事

做 **B2**：把 AI 侧按 `ResponseType` 拆成与 UI 同构的注册表。
理由：它同时消掉全仓最长的两个函数（3,792 行），并且让「询问类型 → 界面 / 引擎 / AI」三处
**共用一张表**——新人接手时的心智模型从"三套并列实现"变成"一张表 + 三个消费者"。

---

## 5. 复算命令

```bash
cd client
node .batch/review2-stats.mjs        # 规模、类型逃逸、PendingContext 字段数
node .batch/review2-stats2.mjs       # any 落点、ResponseType 分布、命名模式、魔法字面量
node .batch/review2-stats3.mjs       # 隐式契约次数、>150 行的函数
node .batch/review2-dispatch.mjs     # 五个位置的 ResponseType 覆盖对比
node .batch/review2-stats4.mjs       # 出处式命名文件数、源码/检查规模
```

## 相关文档

- [2026-12-08-onboarding-review.md](./2026-12-08-onboarding-review.md) — 第一轮体检与 P0/P1/P2 落地
- [2026-12-10-context-shared.md](./2026-12-10-context-shared.md) — P2⑧–P2⑪ 实施记录（`index.ts`、`context` 前缀化、定位链、`GamePage` 拆分、操作坞注册表）
- [../design/arch-overview.md](../../design/arch-overview.md) — 当前架构地图
