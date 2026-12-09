# index.ts 拆分第一步：纯登记搬到 skill-wiring.ts（2026-12-09）

## 0. 结论

`index.ts` 的 238 处技能登记里，有 192 处只是「把一个别处定义的处理器交给注册表」——没有任何实现逻辑。
这批搬到新建的 `skill-wiring.ts`，桶文件从 2,328 行降到 2,068 行，登记集中到一个可通读的装配文件；
实现与依赖注入（17 个 `init*`）仍留在 `index.ts`，因为它们和实现写在一起才好读。

登记总数仍是 461 条、响应键 0 重复，`npx tsc -b` 与 6 项检查全绿。

## 1. 为什么先做这一步

12-08 的体检把 `index.ts` 记为「桶文件 + 60 handler 登记 + 54 处 `init*` 装配 + re-export」，
但真去拆才会发现它不是三块拼在一起，而是**实现与登记逐段交织**：`registerSkillResponse(...)` 常常紧挨着
它调用的实现写在同一段注释下。整块搬迁等于把实现也拔出来，那是按武将迁包的活儿（数十小时）。

仓库自己的规矩是「先立护栏再搬东西」（`_import-guard-check.ts` 头注释）。所以第一步只取**零逻辑**的那部分：
`register*` 一行、处理器来自别的模块、不含内联闭包。搬完再谈实现。

## 2. 分类口径（238 处）

| 形态 | 处理 | 数量 |
|---|---|---|
| 顶格单行，处理器从别的模块 import | 搬到 `skill-wiring.ts` | 192 |
| 调用跨多行（参数换行） | 留在 `index.ts` | 27 |
| 处理器是本文件的 `function` / `const` | 留在 `index.ts`（和实现挨着） | 11 |
| 内联箭头 `(state, …) => …` | 留在 `index.ts` | 6 |
| 嵌在别的表达式尾部（如 `}))) registerSkillOption(…)`） | 留在 `index.ts` | 2 |

判据靠一层脚本：`^(?:export )?function` / `^(?:export )?const` 收集本文件声明，`import { … } from` 收集外部符号；
登记行里的字符串字面量先剔除，再看有没有命中本地声明（命中的就判为「和实现绑在一起」）。

搬前先验了安全条件：**响应键 0 重复**（166 个键，重复 0），所以登记顺序不影响谁覆盖谁；
涉及的外部模块只有 6 个（`skill-response` / `skill-resolve` / `skill-asks` / `card-play` / `respond-batch` / `pindian`）。

## 3. 落点

- 新增 `client/src/engine/game-actions/skill-wiring.ts`（233 行）：只含 `import` 与 `register*` 调用，
  按原文件顺序排列，组前保留原来那两行段注释（有的话）。
- `index.ts` 在「所有 import / 再导出」之后插入 `import './skill-wiring'`：
  放最后是为了让被登记的处理器模块先求值完，避免 ESM 循环里的 TDZ（顺序放前面就可能读到未初始化的 `const`）。
- `checks/repo/_skill-map-check.ts` 新增断言 7：`index.ts` 的顶格登记 ≤ 44（只减不增），
  且 `skill-wiring.ts` 里不许出现 `function` / `const x =` / 箭头块——装配文件只做登记。

## 4. 验证与反证

```text
npx tsc -b                                         → 退出 0
npm run check -- skill-map                         → 461 条登记不变、44 条留在桶文件、6 项全过
npm run check -- import-guard skill-packages legal _checks-skill-asks variant → 6 项全过
往 index.ts 加一条 registerSkillHandler('__probe', …) → 断言 7 FAIL（45 > 44），随后还原
```

## 5. 已知取舍

- `index.ts` 里有些段注释（如「陆凯 / 郤正：响应、阶段收尾与…」）现在只描述剩下的实现与装配，
  登记的对应行在 `skill-wiring.ts`。登记行本身带武将 id（`registerSkillHandler('lukai_xuanzhu', …)`），
  grep 与 `npm run map:skills` 都不受影响，所以没有再复制一份注释过去——重复的注释比缺失更容易漂移。
- 这是**持久的分家**，不是临时文件：以后新技能应在自己的包里登记；确实要集中写的补进 `skill-wiring.ts`。

## 6. 下一步（未做）

1. 17 个 `init*` 装配：依赖对象在 `index.ts` 里就地构造，搬出去要把构造出来的函数也导出，属于实现搬迁，
   与第 2 步一起做更省事。
2. 实现按武将迁包：`index.ts` 里仍有 ~40 个技能的实现在本文件（含 11 条本地登记），
   逐武将搬到 `*-skills.ts` 并用锚点接回；每搬一个跑一次 `check:swing` 做成对 A/B。
3. 拆完之后再看「桶文件」是否还需要存在：`BARREL_IMPORTERS` 白名单逐个还清，最后只留对外导出。

## 7. 第二步：响应链注入的小工具迁出（注入字段的 `any` 从 8 收到 1）

第一步只搬了「处理器在别的模块」的登记，`index.ts` 里还剩 17 个 `init*` 装配。先量了一遍：
17 个装配里 9 个的实参全来自外部模块，8 个引用本文件实现，所以「整体搬装配」会把注入关系拆到两处，
比现在更难读——装配这一步暂时搁置，先只挖真正卡住类型的那部分。

`Deps` 里剩的 8 个 `any` 字段对应 7 个本地辅助 + 2 个 `WeakMap` 状态。这 7 个名字在 `index.ts` 里
**只出现 2 次**（定义 + 作为 `init*` 实参），没有任何本文件调用点，属于纯注入物，可以整体外迁。

落点 `game-actions/respond-helpers.ts`，收了 6 个：

| 名字 | 用途 | 注入给 |
|------|------|--------|
| `gainedHandBaseline` / `ownershipBaseline` | 牌区变化的两处基线 | `initRespondBatch` |
| `tuxiShownCard` / `tuxiPickCap` | 突袭的日志口径与取牌上限 | `initRespondBatch`、`initRespondSimple` |
| `dropLuoyingAskFor` | 抽出改判替换牌上提前排队的落英询问 | `initRespondSimple` |
| `pushHuiyunOptions` | 晖云（胡班）的选项构造 | `initRespondSimple` |

第 7 个 `continueYingtuGive` **留在 index**：它依赖 `responses/shared` 的 `askPickCard`，
环探测显示 `responses/shared` 与 `respond-batch` 本就互相可达，放进新模块等于再造一条回边。
于是 `DEPS_ANY_ALLOWED` 从 8 条收到 1 条，而不是清零——剩下的这一条是真实的依赖方向约束，不是懒。

新模块只 import `base`（`hasSkill` / `currentRound`）、`pending-context`、`card-utils`、`generals`，
四条边逐条探测均无环。三个响应模块的注入字段改写为 `typeof import('./respond-helpers').x`。

`index.ts` 2,072 → 2,005 行（−67）。

新断言 F「响应链小工具没有回流进 index.ts」：`RESPOND_HELPER_NAMES` 名字冻结，
`index.ts` 里再出现 `function|const <name>` 即失败。反证：往 index 尾部加一行 `const tuxiPickCap = 1` → FAIL，还原后绿。

验证：技能登记 461 条、响应处理器 641 个与搬前逐字相同（`legal` 输出未变）；`import-guard` 全部 12 条通过；
`tsc -b --force` 退出 0。

## 8. 第三步：两个武将按「登记与实现同包」迁走（index 2,005 → 1,931）

前两步之后 `index.ts` 里还剩约 40 个技能实现。先做了可搬性盘点：对 62 个顶层符号逐个算「本地依赖闭包 + 全仓引用面」，
按「闭包 0 个、外部只被 index 引用」筛出 8 个候选，最终搬走两个最干净的：

| 武将 | 技能 | 新包 | 行数 | 依赖 |
|------|------|------|------|------|
| 族王浑 | 抚循（`startFuxun` / `fuxunOnlyChangedByThis` / `offerFuxunConvert`） | `wanghun-zu-skills.ts` | 66 | `base`、`game-state`、`generals`、`skill-registry` |
| 陈琳 | 笔伐（`chenlinBifaMatched`） | `chenlin-skills.ts` | 34 | `base`、`pending-context`、`generals`、`skill-registry` |

范式即第 26 行写的目标态：**包内自带登记**，`index.ts` 只 `import './<包>'` 做加载。链式代价是清单，
所以 `skill-packages.ts` 同时加了两行；`offerFuxunConvert` 原本经 `index.ts` 转给 `responses/support.ts`，
现在 `support.ts` 直接从 `../wanghun-zu-skills` 取——`responses/* → ../index` 的回指因此少一条。

两条「只减不增」的基线按提示收紧：`BARREL_REG_BASELINE` 44 → 42，`HAS_SKILL_OUTSIDE_BASELINE` 的
`index.ts` 13 → 9。

**没搬的那一个，和原因**：`sunluyuMumuMatched`（穆穆）依赖 `skill-asks.ts` 的 `expTakeAreaCard`，
而 `skill-asks` 能到达 `index`（`--edge=index->skill-asks` 报成环），包再 import 它就会连成
`包 → skill-asks → index → 包`。要搬得先把 `expTakeAreaCard` 一类「取区域牌」的通用动作下移到 `base.ts`，
那是另一条独立的小工序，不在这一轮混做。

验证：登记总数仍是 **461**；`import-guard`（含新基线）、`skill-packages`、`skill-map`、`legal` 全绿；
抚循 7 条与笔伐 4 条用例全过（`check -- skills-2b skills-3.ts`）；`tsc -b --force` 退出 0。
`index.ts` 2,005 → **1,931** 行。

## 9. 第四步：拆掉挡在包前面的环，再搬三个武将（index 1,931 → 1,860）

第三步留下的阻力是「想搬的实现要 import `responses/shared` 或 `skill-asks`，而这两个都能到达 index」。
与其逐个判环，先把三件共享物下移到新模块 `game-actions/skill-primitives.ts`（65 行）：

| 共享物 | 原位置 | 依赖 | 旧位置的处理 |
|--------|--------|------|--------------|
| `askPickCard` | `responses/shared.ts` | `indexOfGeneral` | 原样再导出 |
| `expTakeAreaCard` | `skill-asks.ts` | `base` 的 `clearEquipSlot` / `triggerXiaoji` + `damage` 的 `triggerNishou` | import + 再导出（本文件内部仍用一次） |
| `LIESHI_OPTIONS` | `responses/shared.ts` | 纯数据 | 原样再导出 |

`skill-primitives` 只依赖 `base` / `damage` / shared 类型。探针确认：`damage` 不到 index、`base` 不到 index，
所以 `index → skill-primitives` 无环——技能包从此可以放心 import 它。

环解开后，原来卡住的三名武将一次搬完：

| 武将 | 技能 | 落点 | 依赖 |
|------|------|------|------|
| 孙鲁育 | 穆穆 | 新包 `sunluyu-skills.ts` | `skill-primitives.expTakeAreaCard`、`card-utils`、`pending-context` |
| 族王广 | 离论 | 新包 `wangguang-zu-skills.ts` | `skill-primitives.askPickCard`、`base` 的 `currentPhaseKey` |
| 族荀采 | 烈誓 | 既有包 `xuncai-zu-skills.ts`（与还阴同处） | `skill-primitives.LIESHI_OPTIONS`、`base` |

烈誓这一条顺便验证了「归位到既有包」比新建包更省：清单与加载都不用动，只加代码。

基线继续跟着现实收紧：`BARREL_REG_BASELINE` 42 → **39**（离论、烈誓的单行登记迁走，另有一条此前已减）；
`HAS_SKILL_OUTSIDE_BASELINE` 的 `index.ts` 9 → **7**。

验证：登记总数 **461** 不变；`skill-packages` / `skill-map` / `import-guard` / `legal` 全绿；
15 个技能片全过，其中离论 6 条、烈誓 9 条用例逐条 ok；`tsc -b --force` 退出 0。
`index.ts` 1,931 → **1,860** 行。

## 10. 第五步盘点：index 剩余 55 个符号的归属，与唯一的解堵点

搬走 14 个武将技能与 3 件共享物之后，`index.ts` 里还剩 **55 个顶层符号**。用依赖探针按「被谁引用 + 依赖到哪」
分成四类，结论是：**继续按武将搬已经不再是力气活，而是被三条回指卡住。**

| 类别 | 符号 | 能否搬 | 原因 |
|------|------|--------|------|
| 装配（index 的本职） | `guardSkill`、`registerResponseTables`、`UNCLASSIFIED_RESPONSES`、`RESPONSE_TABLES`、`SKILL_PACKAGE_DEPS`、17 个 `init*` 调用 | 不搬 | 这些东西的定义就是「入口把依赖装好再分派」 |
| 技能实现 | `expShefuNegateAvailable`、`pushZhongxinDelete`、`daoshuHandler`、`bingjiHandler`、`xiaofanHandler`、`chengqiTargetsOf`、`applyXiubeiGain`、`applyJieli`、`pushJungongTarget`、`takeShandaoCard`、`restoreChuanwu`、`xianzhuReuseTargets`、`yiliePair`、`startGezhi`、`startQiuxin`、`resumeJizhiUse`、`resumeLuotongJinjian`、`resumeXuanqiuExtra`、`grantJilue`、`grantJieQingxiBonus`、`mouyiChoices` 等 | **想搬，被堵** | 依赖 `card-play` / `respond` / `skill-asks` 的符号：众信的 `zhongxinAvailableOf` 在 `card-play`、`zhongxinOptionLabel` 在 `respond`；佐军的 `dispatchCardUse` 在 `card-play` |
| 数据与状态 | `jianmiePendingColors` 及 `set/take/export/importJianmieColors`、`CHENGQI_SELF_NAMES`、`isRedCardSuit` | 暂不搬 | 被多处跨模块共享，单独搬只是换个地方存放 |
| 注入的响应应用 | `applyLingshuResponse`、`applyDongxuDodge`、`continuePlayPhaseEnd`、`continueYingtuGive`、`zuojun*` 一组 | 暂不搬 | 作为 `init*` 的实参传给 `dodge-response` / `duel-response` / `respond-batch` |

**为什么「被堵」这个词是准确的**：这些函数不是懒在原地，而是它们的依赖在 `card-play` / `skill-asks` / `skill-core`，
而这三个模块又能到达 `index`。包一 import 它们，就闭合成 `包 → card-play → … → index → 包`。

**唯一的解堵点在六个文件上**。全仓只有这 6 个文件直接 `import ... from '../index'`：

```
responses/card-advantage.ts  responses/control.ts  responses/defense.ts
responses/direct-damage.ts   responses/slash.ts    responses/support.ts
```

`card-play` / `skill-asks` / `skill-core` 正是经由它们到达 index。所以只要把这 6 条回指拆掉，
「包不能 import 结算层」这条限制会一起消失，index 里剩下的技能实现也就能按武将批量搬。

计数普查（这 6 个文件从 index 取的名字）：

| 文件 | 名字数 | 其中 index 本地实现 | 只是经 index 转手 |
|------|--------|----------------------|--------------------|
| `card-advantage.ts` | 29 | 4 | 25 |
| `control.ts` | 8 | 0 | 8 |
| `defense.ts` | 3 | 1 | 2 |
| `direct-damage.ts` | 3 | 1 | 2 |
| `slash.ts` | 14 | 1 | 13 |
| `support.ts` | 15 | 2 | 13 |
| **合计** | **72** | **9** | **63** |

63 个纯转手名字里，绝大多数在 `skill-resolve`（一组 12 个）、`card-play-tail`、`respond-tail`、`base`、
`skill-core` 有定义（已做过一次 dry-run 分组：每个文件会拆成 8–10 条指向具体子模块的 import）。
真正需要留在 index 的只有 9 个：`CHENGQI_SELF_NAMES`、`continuePlayPhaseEnd`、`applyJieli`、
`chengqiTargetsOf`、`xianzhuReuseTargets`、`takeShandaoCard`、`pushJungongTarget`、`canHuiyunUse`、`startGezhi`。

> 后一条实测没走通：把这 63 个名字改写完之后，`_checks-core` 在初始化阶段就崩了。
> 原因和结论见 §11——「拆 import」不是充分条件，先得改初始化顺序。

新增断言 G「响应表从 index 取的名字只减不增」：六个文件各设上限（29 / 8 / 3 / 3 / 14 / 15），
只减不增，防止一边拆一边往里加。反证：把 `card-advantage` 的上限从 29 调到 28 → FAIL，还原后绿。

复算命令（等价于当时的脚本）：

```powershell
# 谁在 import index
Select-String -Path client\src\engine\game-actions\responses\*.ts -Pattern "from '\.\./index'" | Select-Object Filename
# 每个文件从 index 取了几个名字
Select-String -Path client\src\engine\game-actions\responses\*.ts -Pattern "import \{([^}]+)\} from '\.\./index'" -AllMatches |
  ForEach-Object { "$($_.Filename): $($_.Matches[0].Groups[1].Value.Split(',').Count)" }
```

## 11. 第六步（试了，回滚）：拆 import 撞上初始化顺序

按 §10 的结论动手：把 6 个响应文件对 index 的 import 按原模块拆开——`control.ts` 1 行变 6 行，
`card-advantage.ts` 29 个名字拆成 10 条 import，`support.ts` 15 个拆成 10 条，其余同理，只留 9 个 index 本地名字。

`tsc -b --force` 干净通过，但 `_checks-core` 一启动就崩：

```
TypeError: Cannot convert undefined or null to object
    for (const [key, handler] of Object.entries(table))
    at registerResponseTables (game-actions/index.ts)
```

`registerResponseTables` 在 `index.ts` 的**模块求值期**就遍历 `RESPONSE_TABLES` 往 registry 登记。
改了 import 图之后，部分响应表模块的求值被排到 index 之后，于是 index 读到的表还是 `undefined`。

结论：**这不是 import 卫生问题，是初始化顺序问题。** 拆回指的前提是先把「响应表注册」改成两段式——
`registerResponseTables()` 不在 index 模块体里跑，改由入口在所有表模块求值完之后显式调用一次
（或让表走惰性 getter）。在这之前，63 个名字改完也不能让结算层脱离 index。

已整体回滚 6 个文件的 import（`git checkout`），复核：`_checks-core` / `legal` / `engine-rules` 与 15 个技能片全绿。

**回滚带来的一个副作用，已修好**：`support.ts` 回到 HEAD 时，把并行会话刚做的「空城判据单点化」
（内联 `hasSkill(g,'zhugeliang_kongcheng') && g.hand.length === 0` → `kongchengBlocksTarget(g)`）一起带回了旧写法，
`import-guard` 的「空城判据只有一处」当场变红。已按 `target-predicates.ts` 的单点实现恢复，
抚循的 `offerFuxunConvert` 仍从 `wanghun-zu-skills` 取；现在 `support.ts` 相对 HEAD 只有这两处差异。
教训记在这里：**回滚一个多人共写的文件，先看它 HEAD 里是否已含别人的未提交迁移**。

## 12. 把「求值顺序」这条隐性契约变成显式的

§11 崩掉之后，先不急着做两段式，而是把那条一直只存在于注释里的前提写成会响的东西。

`index.ts` 在**模块体**里遍历 `RESPONSE_TABLES` 登记，隐含前提是「响应表模块的模块体先于 index 的模块体执行」。
这条契约违反了以前只表现为 `Object.entries(undefined)` 的 TypeError，看不出是谁的锅。两处加固：

1. `registerResponseTables` 遇到空表时抛出带原因的错，直接指向 §11 与「responses/* 不得直接 import 结算层」。
2. 新断言 H「响应表没有新增对结算层的直连」：禁 `card-play` / `card-play-tail` / `skill-core` / `skill-asks` /
   `respond` / `respond-tail` / `skill-resolve` / `pindian` / `judge` / `expansion-cards` / `card-use` /
   `options` / `auto-execute` 这 13 个模块；存量 3 条直连进白名单（`support → pindian`、
   `direct-damage → judge`、`direct-damage → damage-triggers`）。
   反证：给 `control.ts` 末尾加一行 `import { hasSkill } from '../skill-core'` → **FAIL**，还原后绿。

验证：`响应处理器全部可查（51 个 / 共 641）` 与改动前一致；`_checks-core` / `legal` / `engine-rules`、
技能 1/3 片全绿。

**仍然没做：两段式注册。** 设计如下，但需要同步改消费方，否则会出现「武将永远白板」的静默失败：

- `index.ts` 导出幂等的 `initGameActions()`，内容是 `registerResponseTables(RESPONSE_TABLES)` + `registerSkillPackages(SKILL_PACKAGE_DEPS)`；
- 调用点：`engine/local-match.ts` 的 `createLocalMatch`（应用与 harness 共同的建局入口）、`checks/harness.ts` 顶层、
  `engine/local-dispatch.ts` / `selfplay-step.ts` 的自对弈入口；
- 验收标准：`legal` 的 641 与 `map:skills` 的 461 逐字不变；之后再做 §10 的 63 个名字拆分，并用
  `--edge=index->card-play` 确认从「会成环」变「无环」。

## 相关文档

- 认知成本体检（上游，§3 P2-①）：[2026-12-08-onboarding-review.md](2026-12-08-onboarding-review.md)
- 结构与依赖债：[2026-12-07-engine-structure-review.md](2026-12-07-engine-structure-review.md)
- 守卫实现：[../../client/checks/repo/_skill-map-check.ts](../../client/checks/repo/_skill-map-check.ts)
