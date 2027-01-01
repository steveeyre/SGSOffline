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


**以上在 §13 已全部落地**（含 4 个调用点、运行时建表与两条结构断言）。

## 13. 两段式落地：装配挪到运行时，9 个本地实现搬出 index

结果先行：**`index.ts` 1,861 → 1,568 行、55 → 46 个顶层符号；`responses/*` 对 index 的反向引用清零；
`--edge=index->card-play`、`--edge=index->skill-core` 都由「会成环」变「无环」；641 条响应处理器逐字不变。**

### 13.1 两段式装配

失败模式是「index 在模块体里遍历响应表」，于是「响应表模块先于 index 求值」成了隐性契约。现在把它改成运行时：

- 新增 `game-actions/lifecycle.ts`（29 行）：`onGameActionsInit(fn)` 供 index 登记，`initGameActions()` 幂等执行；
  在 index 求值前调用会**直接抛错**，而不是留下空注册表（这条比静默白板更值钱）。
- `index.ts` 模块体只剩 `onGameActionsInit(() => { registerResponseTables(buildResponseTables()); registerSkillPackages(SKILL_PACKAGE_DEPS) })`。
- 调用点四处：`engine/local-match.ts` 的 `createLocalMatch`（应用与检查的共同建局入口）、`checks/harness.ts` 顶层、
  `engine/local-dispatch.ts`、`engine/selfplay-step.ts`。
- **为什么多一个 lifecycle 文件**：桶文件 `game-actions/index.ts` 按规则 A 不允许被新代码引用，而
  `RESPONSE_TABLES` / `SKILL_PACKAGE_DEPS` 里混着 index 本地实现，装配函数只能在 index 里定义。lifecycle 只做传话筒、零 import。
- `checks/harness.ts` 里另加一句 `import '../src/engine/game-actions'`：结算层必须先求值，否则 `initGameActions` 按设计抛错。

### 13.2 表本身也要运行时构造（这次没崩，但差点）

`registerResponseTables` 的新诊断（带表序号）一上线就指到「第 3 张表是 undefined」——**常量在模块体拼**的老问题没跟着搬走：

- `responses/index.ts` 的 `ARCHETYPE_RESPONSE_TABLES` 常量在模块体把 7 张表拼成数组，此时 `control` 还在环里，
  CJS 返回的导出对象上还没有这张表，读到 `undefined` 并被**永久捕获**进数组（迟到求值也救不回来）。
- 改为 `buildArchetypeResponseTables()` 函数；index 内的 `UNCLASSIFIED_RESPONSES` / `RESPONSE_TABLES` 同样改成
  `buildUnclassifiedResponses()` / `buildResponseTables()`。三条装配线现在都发生在 `initGameActions` 之后。

### 13.3 63 个名字拆回真源 + 9 个本地实现搬家

- 6 个 `responses/*` 文件里的 72 个名字：63 个找到真实定义模块（`skill-resolve` 12、`card-play` 5、`card-play-tail` 6、
  `respond-tail` 5、`skill-core` 4…），逐条改写 import。
- 剩下 9 个是 index 本地实现（`CHENGQI_SELF_NAMES`、`continuePlayPhaseEnd`、`applyJieli`、`chengqiTargetsOf`、
  `xianzhuReuseTargets`、`takeShandaoCard`、`pushJungongTarget`、`canHuiyunUse`、`startGezhi`）→ 新建
  `game-actions/response-impls.ts`（174 行）。闭包探针显示这 9 个**都不引用 index 的其他顶层符号**，所以能整体搬；
  `index` 与 6 个 responses 都改从它取，`export { continuePlayPhaseEnd }` 保住对外接口。
- 反向引用从此清零：`BACK_IMPORT_NAME_CAP` 六项全部收到 **0**，`RESPONSE_BACK_IMPORTS` 白名单清空
  （以后任何一处 `responses → index` 都算新问题）。

### 13.4 守卫：原规则 H 退役，换成两条结构断言

原 H「响应表不得直连结算层」是两段式之前的止血带；它守的失败模式（模块体读表）已被结构性消除，继续留着会把 13.3 的拆分堵死。替换为：

1. **响应表与技能包只在 onGameActionsInit 回调里注册**——反证：在模块体再写一次 `registerSkillPackages(SKILL_PACKAGE_DEPS)` → FAIL。
2. **流派响应表只在运行时汇总**——反证：另起一个模块级 `ARCHETYPE_RESPONSE_TABLES` 常量 → FAIL。

两条都验证过「破坏后必红、还原后必绿」。

### 13.5 验证

- `_legal-check`：响应处理器全部可查（51 个 / 共 641）。
- `_import-guard-check`：A–H 全绿（含清空后的反向引用白名单、6 项名字上限 0）。
- `npm run check` 全量 113 片：只剩与本次无关的「原画目录只保留 webp」（并行会话的 `huangfusong.png`）。
- `npx tsc -b --force`：只剩并行会话未完成的 `checks/repo/_design-token-check.ts` TS2554。

### 13.6 下一步（P2-① 余下）

`index.ts` 还剩 46 个顶层符号：17 个 `init*` 装配、`guardSkill`、`SKILL_PACKAGE_DEPS`、`registerResponseTables` 等装配件，
以及仍写在其模块体的零散 `registerSkillHandler` / `registerDamageHook`（后者不是响应表，不受 §13.1 影响，可以单独搬）。

## 14. index 模块体里零散的登记搬进 skill-wiring（P2-① 收尾一档）

**`index.ts` 1,568 → 1,345 行；`skill-wiring.ts` 233 → 460 行；641 / 461 两个计数都没动。**

做法是先把「能不能搬」量出来，而不是按文件手感搬：扫 index 模块体的顶层 `register*/set*/init*` 调用，逐块算它引用的
index 本地符号。64 处里 38 处只引用 import 来的实现 → 原样搬进 `skill-wiring.ts`（该文件本就是「处理器在别的模块」的登记处，
import `'./skill-wiring'` 在 index 的 import 区的最后一行，装配顺序不受影响）。

第二刀是 `guardSkill`：它只是「角色还拥有该技能」的统一包装（`hasSkill` 来自 base），把它下放到
`skill-primitives.ts` 后，7 条族系列 `registerSkillHandler` 也跟着变成可搬的。

- 合计 **45 条登记** 从 index 搬到 wiring（38 + 7）。
- 搬之前先做了**静态重复键扫描**：两文件合计 221 个登记键、重复 0，所以「先执行 wiring、后执行 index 模块体」不会改变
  谁生效（技能处理器是 Map 后写覆盖，响应表是先登先生效，两种都不允许重键）。
- `initCardUse` / `initAutoExecute` / `initPindian` 这类**带依赖的装配**反而搬不动：它们的参数对象里直接引用
  index 本地实现（`expirePingjian`、`zuojunCleanupUse`、`applyXiubeiGain` 等），这正是剩余工作的形状。

### 剩下什么

19 条登记仍被 index 本地实现堵住，涉及 19 个实现：`applyXiubeiGain`、`dropSlashDodgePrompts`、`applyLingshuResponse`、
`applyDongxuDodge`、`expirePingjian`、`resumeXuanqiuExtra`、`zuojunCleanupUse`、`zuojunUseNextStep`、`expShefuNegateAvailable`、
`machaoMouyiOption`、`resumeLuotongJinjian`、`applyZhongxinGainRecorded`、`pushZhongxinDelete`、`startQiuxin`、`giveYingtuCard`、
`daoshuHandler`、`bingjiHandler`、`xiaofanHandler`、`continueYingtuGive`。这些是真技能实现（承启/灵枢/中枢/秋心/英图/导书/兵机/小樊），
搬它们要么整体进既有 `*-skills.ts` 包，要么先补 `response-impls` 式的共用件——每个都要先算闭包，不能按行搬。

### 验证

`legal` 641、`map:skills` 461 与搬前逐字相同；`npm run check` 全量 113 片只剩无关的 webp 红；
`tsc -b --force` 只剩并行会话的 `_design-token-check.ts`。

## 15. 第一批技能实现搬出 index（19 → 15）

**`index.ts` 1,345 → 1,255 行；桶内登记 39 → 9 条；新增两个武将包；641 / 461 两个计数未动。**

按 §14 的结论，先算闭包再搬，不再按行搬。闭包探针（`p2-19-closure.mjs`）量出 19 个实现里有 14 个「只依赖 import」：

| 实现 | 本体 | 闭包 | 归位 |
|---|---|---|---|
| `resumeLuotongJinjian` | 47 行 | 0 | 既有包 `luotong-skills.ts`（与进谏同处，+45 行） |
| `startQiuxin` | 27 行 | 0 | 新建 `wanglun-zu-skills.ts`（26 行） |
| `giveYingtuCard` / `continueYingtuGive` | 23 + 14 行 | 0 | 新建 `chengui-skills.ts`（49 行） |

- 两处注册随包走：`luotong_jinjian_atk/def` 两条 `registerSkillResponse`、`wanglun_zu_qiuxin` 的 `registerSkillHandler`、`chengui_yingtu_give`。
- `continueYingtuGive` 是响应链的 Deps 字段，包内 `export`，index 从包取（`initRespondConfirm` 的注入对象不变）。
- 两个新包进 `SKILL_PACKAGES` 清单（142 个），`_skill-packages-check` 绿。
- `BARREL_REG_BASELINE` 39 → **9**，把「还剩几条」钉成数字。

### 踩到的坑（第一版搬错、已回滚重做）

第一版用「登记行之前的最后一个 `}`」当块尾，结果把 `continueYingtuGive` 到登记行之间的**149 行**整段搬进了新包（含制衡/佐军等无关函数），tsc 报一串
`Cannot find name 'PendingContext'` 才发现。改成**从声明行括号配平**再搬，块尾才准（34 行）。
教训同 §11：按行号猜边界都会出事，边界必须由语法结构判定。

### 守卫调整

`_skill-map-check` 的「wiring 不写实现」原来用 `=>\s*{` 判定，把「登记行里的内联 lambda」也算成实现；
搬进来的 45 条登记里有若干内联处理器。现在只禁**具名实现**（`^function` / `^const x =` / `^class`），
内联 lambda 视为登记的一部分；wiring 现无任何具名声明。锚点表用 `npm run map:anchors` 重新生成（172 行）。

### 验证

`legal` 641、`map:skills` 461 与搬前逐字相同；技能 1/3 片、`skill-packages`、`skill-map` 全绿；
全量 113 片只剩无关的 webp 红；`tsc -b --force` 只剩并行会话的 `_design-token-check.ts`。

### 还剩 15 个

`applyXiubeiGain`、`dropSlashDodgePrompts`、`applyLingshuResponse`、`applyDongxuDodge`、`expirePingjian`、`resumeXuanqiuExtra`、
`zuojunCleanupUse`、`zuojunUseNextStep`、`expShefuNegateAvailable`、`machaoMouyiOption`、`applyZhongxinGainRecorded`、
`pushZhongxinDelete`、`daoshuHandler`、`bingjiHandler`、`xiaofanHandler`。其中前 9 个是响应链的注入件（`initAutoExecute` / `initCardUse` /
`initDodgeResponse` 等），后 6 个是具体武将（马超谋弈、张角中枢、蒋干导书、赵俨兵机、彭羕小樊）。

## 16. 响应链注入件搬进 stage-impls，7 条 init* 装配随之离开 index

**`index.ts` 1,255 → 956 行；`stage-impls.ts`（217 行）收 14 个符号；`skill-wiring.ts` 460 → 584 行；桶内登记 9 → 7；641 / 461 未动。**

上一节剩下的 15 个里，前 9 个是响应链注入件（修备/平鉴/旋丘/摄伏/灵枢/东虚/佐军），它们的共同特征是
被 `dodge-response` / `auto-execute` / `card-use` / `pindian` 的 Deps 对象注入，自己不注册任何东西：

```text
applyXiubeiGain(isRedCardSuit) · expirePingjian · resumeXuanqiuExtra · expShefuNegateAvailable
dropSlashDodgePrompts · applyLingshuResponse · applyDongxuDodge
zuojunUseNextStep / zuojunCleanupUse / scheduleZuojunCleanup / zuojunTryUse / zuojunTargetsFor / zuojunPickEnemy
```

闭包探针显示这 14 个只依赖 import 与彼此（佐军的 5 个互引，修备引 `isRedCardSuit`），整体搬进新建的 `stage-impls.ts`。
index 改成 `import { ... } from './stage-impls'` 并再导出，Deps 注入对象一行没改。

实现动的第二步：9 个实现搬走之后，7 条装配也不再被 index 本地符号堵住 ——
`initPindian`、`initDuelResponse`、`initDodgeResponse`、`initAutoExecute`、`initCardUse`、`initRespondConfirm`、`initRespondBatch`
一并搬进 `skill-wiring.ts`（该文件现在 584 行、只有 import + 登记调用，无具名实现）。

`BARREL_REG_BASELINE` 9 → **7**；锚点表重新生成（172 行）。

### 验证与一处并行红

- `legal` 641、`map:skills` 461、`import-guard`、`skill-map`、`skill-packages` 全绿。
- 全量 113 片：**`_checks-skills-4b` 新增的 2 条「绝烈」断言红**——该文件与 `card-play.ts` / `card-play-tail.ts` / `shared/types/general.ts`
  是并行会话在改的（`git diff` 里 4b 多了 28 行断言，含「询问排在【闪】询问之前」），本轮未触碰。
  连同 `tsc` 里 `GamePage.tsx` 的 2 个报错，都属并行会话未完成的工作。
- 我这边引入的红是 0。

### 还剩 9 个

`machaoMouyiOption`（65 行 + 闭包 1 `mouyiChoices`）、`applyZhongxinGainRecorded`（11）、`pushZhongxinDelete`（131）、
`daoshuHandler`（30）、`bingjiHandler`（44）、`xiaofanHandler`（113 + 闭包 3：`continueYingtuGive`/`applyDongxuDodge`/`applyLingshuResponse`）。
除小樊外都只依赖 import，下一步可以按武将包推。

## 17. 最后 5 个武将搬出：桶内登记归零，index 只剩装配

**`index.ts` 956 → 652 行、顶层符号 20 个；`registerSkill*` 在 index 里 **0 条**；`BARREL_REG_BASELINE = 0`。641 / 461 未动。**

按 §16 的清单，剩下 5 个都是具体武将，只依赖 import（小樊额外依赖 `continueYingtuGive` 与灵枢/东虚，后两者已在 `stage-impls`）。
按既有范式「包内自带登记 + index 只 import 包」各建一个包：

| 武将 | 实现 | 新包 | 登记 |
|---|---|---|---|
| 谋马超 · 铁骑谋弈 | `mouyiChoices` + `machaoMouyiOption` | `machao-mou-skills.ts` | 1 条选项 |
| 蒋干 · 导书 | `daoshuHandler` | `jianggan-skills.ts` | 1 条 |
| 赵俨(SP) · 兵机 | `bingjiHandler` | `zhaoyan-sp-skills.ts` | 1 条 |
| 张角(至) · 众信 | `applyZhongxinGainRecorded` + `pushZhongxinDelete` | `zhangjiao-zhi-skills.ts` | 3 条（选项 2 + 选牌 1） |
| 彭羕 · 小樊 | `xiaofanHandler` | `pengyang-skills.ts` | 1 条 |

登记随包走，`SKILL_PACKAGES` 清单 142 → 147。

### P2-① 收口

```text
index.ts 行数   2,328 → 652（-72%）
顶层符号           55 → 20
桶内技能登记       192+ → 0
```

现在的 `index.ts` 只做四件事：import 各技能包（副作用注册）、`buildResponseTables()` / `buildUnclassifiedResponses()`、
`SKILL_PACKAGE_DEPS`、`onGameActionsInit(...)` 与对外再导出。不再有任何技能实现、也不再有模块体登记。

### 验证

`legal` 641、`map:skills` 461、`skill-packages`（147 包）、`skill-map`、`import-guard`、`doc-links` 全绿；
全量 113 片只剩无关的 webp 红；`tsc` 里仅剩并行会话的 `_design-token-check.ts` 与 `GamePage.tsx` 两处。

### 后续（不在 P2-① 范围）

- `index.ts` 仍是对外 barrel（`responses/*` 已无回指，剩余引用方是 `local-ai` / `local-dispatch` / `selfplay-step` / `turn-manager`）。
  若要进一步降耦合，可以把「引擎入口」与「对外 API」拆成两个文件，但那是结构改动，宜单独一批做。
- `registerDamageHook` / `registerDiscardBatchHook` 等钩子登记仍在 index 模块体（它们不是技能登记，未纳入 `BARREL_REG_BASELINE`）；
  数量不大，可留待与钩子层一起收。

## §18 P2-②：上下文字段按归属命名（第一批 16 个）

- 归属推断不能靠「对象字面量里有 `skillId`」：这样只能覆盖 244/911，其余 667 个字段写在
  `pending? { skillId, ... }` 之外的地方。改用「新武将包里出现的字段」量爆炸半径 —— 每个字段 3–9 处，
  3 个文件内可改完，才谈得上批量。

- 第一批 16 个字段、15 个文件，按 `<skillId>_<语义>` 改名：

  | 旧名 | 新名 | 归属 |
  |---|---|---|
  | `luotongAttackerIndex` / `luotongTargetIndex` / `luotongAmount` / `luotongCardId` / `luotongOpts` | `luotong_jinjian_*` | 骆统进谏 |
  | `mouyiSide` / `mouyiAttackerIndex` / `mouyiVictimIndex` | `machao_mou_tieqi_mouyi_*` | 谋马超铁骑谋弈 |
  | `zuojunUseIds` | `jushou_mou_zuojun_useIds` | 谋沮授佐军 |
  | `yingtuRecipientIndex` | `chengui_yingtu_recipientIndex` | 陈珪营图 |
  | `xuanqiuCasterIndex` / `xuanqiuExtraTarget` / `xuanqiuCardId` | `fuhuanghou_xuanqiu_*` | 伏皇后求援 |
  | `zhongxinCardName` / `zhongxinDeleteAfter` / `zhongxinOwnerIndex` | `zhangjiao_zhi_zhongxin_*` | 志张角众信 |

- 共享字段进白名单，不改名：`skillId`(1989 处)、`count`(669)、`mode`(429)、`candidateCardIds`(174)、
  `attackCard`(164)、`attackCardId`(62)。

- 守卫落成：`checks/engine/_context-keys-check.ts` 增第二条断言「新增的上下文键都以技能 id 开头」，
  存量走基线 `checks/data/ctx-unprefixed.txt`（895 行，只减不增）；覆盖率 16/911。
  反证：往 `PendingContext` 里加 `zzzProbeField?: number` 即红，删掉即绿。

- 前缀判定的技能 id 集合必须两边都取：注册调用里的裸字符串（`registerSkill*('...')`、
  `skillId: '...'`、`guardSkill('...')`）**加上** `generals.ts` 里全部 `id: '...'`。
  只取前者时骆统进谏的字段全部误判 —— 它注册用的阶段名是 `jinjian`，真技能 id 是 `luotong_jinjian`。

- 顺带发现一处字符串契约不一致（本批未动，需单独确认）：`machao-mou-skills.ts:83`
  注册了 `registerSkillOption('machao_mou_tieqi_mouyi', ...)`，但 `generals.ts` 里谋马超只有
  `machao_mou_tieqi` 这个技能条目，没有 `machao_mou_tieqi_mouyi`。

- 命令与文档：`npm run map:ctx`（只读覆盖率）/ `npm run map:ctx -- --write`（重写基线）；
  `docs/design/data-pending-context.md` 写规则、白名单、存量还法与反证。

- 验证：`npx tsc -b --force` 仅剩并行会话的 `_design-token-check.ts(109,1) TS2554`；
  `context-keys` 绿（含新断言）、`legal` 641 绿、`doc-links` 绿；全量 `npm run check` 只剩
  并行会话未转 webp 的 `_images-check`「原画目录只保留 webp → ['huangfusong.png']」一条红。

- 下一步（仍在 P2-② 内）：按武将包继续还 895 个基线字段，每批改完重跑 `map:ctx -- --write`；
  共享白名单是否定稿待用户表态。

## §19 P2-② 第二批：删死字段 + 再还 31 个

- 先量「字段在几个文件里出现」，而不是凭文件名猜归属：待还 895 个里，
  **只在 1 个文件出现 41 个**（且只出现在 `pending-context.ts` 自己），2 个文件 184 个，3 个 358 个，>3 个 312 个。
  只在一处的 41 个根本没人读 —— 这是「声明了却没人读」，不是命名问题。

- 删掉 41 个全仓零引用字段（911 → 870）：`chengfanPrepMax`、`feijunTargetIndex`、
  `lianhuanCandidateIndices`、`xianyingTrickSuit` 等。删前审计过动态键访问：
  全引擎没有 `context[...]` 形式，也没有对 context 做 `Object.keys`/`entries`。
  新增第三条断言「没有声明了却没人读的上下文键」防回流，反证：加 `zzzDeadOnly?: number` 即红。

- 再还 31 个（8 个文件），按包整批改：
  乌突骨悍勇 2、黄权（谋）巧对 3 + 推城 3、荀氏（族）清绝 1、钟琰（族）观骨 5、
  张志洗墨 1、糜芳活饿 5、蒋干（SP）对辩 5、王基（界）奇制 1 + 进趋 1。
  覆盖率 16/911 → **43/870**，基线 895 → 827。

- 踩到一个必须记下来的坑：`bixinStage` / `bixinCategory` / `bixinCardIds` / `qizhiJiePartner`
  同时是 `shared/src/types/general.ts` 里 `GeneralInstance` 的字段。改名只动了 `src` 与 `checks`，
  `tsc` 立刻在 `brawl31-skills.ts` 与 `_checks-brawl32.ts` 报 `Property 'zhangzhi_bixin_stage' does not
  exist on type 'GeneralInstance'`（9 处）。回退这 4 个字段，并补回 3 条 PendingContext 声明 ——
  撤回过程中又发现 `ctx.bixinCardIds` 确有读取，说明「PendingContext 声明 + general 同名字段」两者都在用。
  结论：前缀化必须连 `shared` 一起改，且要先看读取前缀是 `ctx.` 还是 `general.`。

- 验证：`tsc -b --force` 干净（并行会话的 `_design-token-check` 已修）；
  `context-keys` 三条断言全绿、`legal` 641 绿。
- 文档同步：`docs/design/data-pending-context.md` 更新为 870/43/827，新增「两个坑」一节。

## §20 P2-② 第三批：23 个 + 一张分布图

- 归属推断升级了三轮才可用：只看「字面量里有没有 skillId」覆盖 244/911（不可用）；
  看「注册调用 / skillId 邻近行」得到 181 个单一归属；再把「函数名 → 注册 id」映射加进来，
  单一归属 172 个（其中 94 个仍判不出 → 说明这些字段写在通用引擎代码里，不是某个技能的私产）。

- 本批按「单一归属 + 名字本身就是技能名」挑了 23 个改名（10 个文件）：
  麻袋（星）阴风 3、李严赴汉 2、赵云（转）诈夺 2、张春华缄灭 2、董允舍宴 2、孙乾说梦 2、
  马谡智满 2、马超（转）追命 2、张郃（星）智略 2、肉鸽兵临 4。
  覆盖率 43 → **66/870**，基线 827 → 804。

- 新增 `npm run map:ctx -- --dist`：打印待还字段的文件分布。当前读数是
  「只出现在 1 个文件的 138 个，跨文件 666 个」——这说明**多数待还字段不是某个武将的私产**，
  而是响应链上的公共语义（`attackCard`、`allowEquip` 这类横跨 20+ 个技能）。
  继续按武将包批量改名只能再吃掉那 138 个，剩下 666 个必须按响应阶段归类，是另一个量级的工作。

- 归类口径写进 `docs/design/data-pending-context.md`「待还字段挂在哪」：单文件的按包改；
  跨文件的先定响应阶段；一个实现服务多个技能的（`shefu.ts` 8 个字段服务三个设伏）保留技能名前缀，
  不进武将 id 前缀。

- 验证：`context-keys` 三条断言全绿（基线 804）、`legal` 641 绿。
  `tsc` 本批新增文件无报错；仅 `local-ai-play-candidates.ts`（并行会话 +59 行）报
  `'kill'/'support' is not assignable to type 'PlanKind'` 两处，与本批改动无关，等并行会话收。

## §21 P2-② 分类表：先判语义，再判归属

- 起因：`map:ctx --dist` 显示待还 804 个里只有约 138 个是单文件私有，666 个横跨多个文件。
  于是把「归属推断」改成两级：先判**语义类别**（角色 / 素材 / 数量 / 进度 / 候选 / 续跑 / 标记 / 开关 / 私有参数），
  再判归属（私有 → `<skillId>`；公共 → 响应阶段）。顺序反了会得到「20 个技能都在用，算谁的」这种无解问题。

- 新增 `scripts/audit/context-taxonomy.mjs` + `npm run map:ctx:tax`（`-- --write` 产出
  `checks/data/ctx-taxonomy.tsv`：逐字段的类别 / 单文件或跨文件 / 出现文件）。分类是关键词初筛，
  会错分（`allowEquip` 落到素材、`beigeVictimIndex` 落到数量），文档里写明「批量改名之前先修正错分」。

- 初筛分布（804 个待还）：锚点与角色 280、牌与素材 162、数量 98、候选与可选 79、私有参数 71、
  进度与子阶段 61、结果标记 26、续跑快照 15、开关与强制 12。

- 最刺眼的一桶：14 个单字母占位名 `benyuX` / `chengqiX` / `chenyaX` / `huaiyiX` / `huanghanX` /
  `jianzhuanX` / `jiejianX` / `jieliY` / `jinjinX` / `sankuangX` / `shanjiaX` / `xiaofanX` /
  `xieshuX` / `xinchuanX`。名字里没有任何语义，等于把含义留在了编码者脑子里 —— 这是「需要大量上下文才能理解」
  的极端样本，也是下一批的首选目标。
  另有 `xuanhuoResumeIndex` 这种「续跑却叫 Index」的容器名。

- 新增文档 `docs/design/data-context-taxonomy.md`（类别表 + 命名模板 + 三个必须先读代码的桶 + 推进顺序），
  `docs/README.md` 索引已补；`doc-links` 绿。

- 推进顺序定为：占位名 14 个 → 单文件私有约 138 个 → 私有参数 → 跨文件公共语义（最后做，且要先补「阶段 → 字段」表）。

## §22 P2-② 收尾：14 个占位名读出语义

- 14 个单字母占位名逐个读了结算代码，按语义改名 13 个（覆盖率 66 → **79/870**，基线 804 → 791）：

  | 旧名 | 新名 | 依据 |
  |---|---|---|
  | `benyuX` | `chengyu_benyu_attackerHandCount` | `damage-triggers.ts` 的 `byX = attacker.hand.length` |
  | `chenyaX` | `wanghun_zu_chenya_nameLength` | `skill-use.ts` 里 `cardNameLength(c) === chenyaX` |
  | `huaiyiX` | `gongsunyuan_huaiyi_maxPicks` | `options.ts` 的 `maxPicks` |
  | `huanghanX` | `zhongyu_zu_huanghan_drawCount` | 「摸 X 张」 |
  | `jianzhuanX` | `caoshuang_mou_jianzhuan_activateCount` | `card-play.ts` 的「本阶段第 X 次发动」 |
  | `jiejianX` | `zhongyu_zu_jiejian_cardOrdinal` | 「本回合使用的第 X 张牌」 |
  | `jieliY` | `zhongyao_zu_jieli_maxNameLength` | `skill-hooks.ts` 的 `jieliY(general)` 求牌名字数最大值 |
  | `jinjinX` | `qinlang_sp_jinjin_handLimitGap` | `Math.abs(limit - owner.hp)` |
  | `sankuangX` | `xunchen_zu_sankuang_givenCardCount` | `settleSankuang(..., { x })` 的给出牌数 |
  | `shanjiaX` | `caochun_shanjia_discardCount` | 「摸三张后弃 X 张」 |
  | `xiaofanX` | `pengyang_xiaofan_lostCategoryCount` | `xiaofanCategoryCount()`，观看张数 = X+1 |
  | `xieshuX` | `zhonghui_zu_xieshu_discardCount` | 「弃 X 张」 |
  | `xinchuanX` | `xizhicai_mou_xinchuan_drawCount` | 「先摸 X 张」 |

- 一个改名顺序坑：`jieliY` 同时是 `skill-hooks.ts` 里的辅助函数名。直接把单词替换会把函数一起改成
  `zhongyao_zu_jieli_maxNameLength(general)`，所以先把函数改成 `jieliMaxNameLengthOf`，再改字段。

- 第二次踩同一个坑：`chengqiX` 也是 `shared` 里 `GeneralInstance` 的字段（`owner.chengqiX`），
  改名后 `card-advantage.ts` / `skill-resolve.ts` 立刻报 `Property does not exist`。本批退回归入
  「shared 同名，押后到 shared 批」。这是 P2-② 里第二次因为「字段同时在 `PendingContext` 与
  `GeneralInstance` 上」翻车，文档已把这条写成硬规则。

- 验证：`context-keys` 三条断言绿（基线 791）、`legal` 641 绿。
  `tsc` 剩余报错都在并行会话的 AI 出牌文件（`EquipSlot` 未导入、`PlanKind` 收窄），与本批无关。

## §23 承启与诫厉分开处理

### A. 诫厉（jieli）：补掉同族最后一个字段

- `jieliCandidates` → `zhongyao_zu_jieli_candidateIndices`（4 个文件：
  `pending-context.ts`、`ai-respond-branches.ts`、`skill-hooks.ts`、`responses/card-advantage.ts`）。
- 诫厉在 `skill-hooks.ts` 里还有一个同名辅助函数 `jieliY(general)`，§22 已先改成
  `jieliMaxNameLengthOf`，这次不再受影响。

### B. 承启（chengqi）：连 `shared` 一起改，三个字段一次到位

- `shared/src/types/general.ts` 与引擎同时改名：
  `chengqiX` → `zhongyao_zu_chengqi_nameLength`（X = 转化后牌名字数之和）、
  `chengqiName` → `zhongyao_zu_chengqi_name`（本次选定的牌名）、
  `chengqiCostIds` → `zhongyao_zu_chengqi_costIds`（本次转化的牌）。
  命中 5 个文件（shared 1 + 引擎 4）。
- 这次说明白了 §22 那个「押后」不是无解：**同名字段只要把 `shared` 一起改就可以前缀化**，
  前提是先确认没有别的地方按字符串访问它。承启这 3 个字段没有字符串访问点，所以能改。

### C. 顺带发现：批量改名会作废旧存档

- `local-dispatch.ts` 的断点续局会把整局 `state`（含 `pending.context` 与 `GeneralInstance`
  私有字段）写进 `localStorage`，读取时用 `RESUME_VERSION` 校验版本。
- 改了字段名之后，旧存档里的键读不出来 —— `chengqiX` 这种「读不到就当 0」的字段会静默改变结算。
  所以把 `RESUME_VERSION` 由 1 提到 **2**，让版本校验直接丢弃旧存档，而不是带着半套键继续跑。
  这条以后每轮批量改名都要跟着做。

- 验证：`tsc -b --force` 只剩并行会话的 `EquipSlot` / `PlanKind` 两处；
  `context-keys` 三条断言绿（基线 787）、`legal` 641 绿；覆盖率 79 → **83/870**。

## §24 P2-② 整批还单文件私有字段：60 个

- 先按「只出现在一个文件」筛出 136 个，再按「字段名里本身就带技能名」判定归属，人工定了 60 个映射，
  涉及 34 个文件、47 个技能前缀。覆盖率 83 → **141/870**，基线 787 → 729。

- 定名口径：新名 = `<generals.ts 里的真技能 id>_<语义>`。**不拿阶段名当前缀** ——
  `xizhicai_mou_xinchuan_discard` / `liyan_fuhan_pick` 这类是注册阶段名，不是技能 id，
  用它做前缀等于把阶段当归属。所以凡字段名与技能名对不上的（26 个）全部跳过，留给人工命名。

- 典型映射（全量见 `.batch/p2-ctx-single-apply.mjs` 的 MAP）：
  `xuanzhuName/Suit/Value/YangForm` → `lukai_xuanzhu_cardName/_suit/_value/_yangForm`；
  `sheyanCardId/Extra/ExtraTarget` → `dongyun_sheyan_*`；
  `anGuoStep/Gained/SlashCardId` → `zhuzhi_anguo_*`；
  `runweiTargetIndex/OwnerIndex` → `luyusheng_runwei_*`；
  `shiyuStep` → `wangyuanji_shiyu_step`；`zuojunDrawnIds` → `jushou_mou_zuojun_drawnIds`。

- 第三次踩「同名字段在 GeneralInstance 上」：`shiyuGuesses`（王元姬诗娱）与 `qizhiJiePartner`
  （王基奇制）也是 `shared` 的字段，改名后 `tsc` 在 `brawl8-skills.ts` / `wangji-jie-skills.ts` /
  `_checks-skills-4b.ts` 报 `Property does not exist`，已退回原名。累计这类字段：`bixin`×3、
  `qizhiJiePartner`、`shiyuGuesses`、`chengqiX/chengqiName`（这三个改了 shared）。

- 按 §23 的规则把 `RESUME_VERSION` 由 2 提到 **3**：本批又改了 `pending.context` 的 60 个键，
  旧续局存档读到这些键会是 undefined。

- 验证：`tsc -b --force` 除并行会话的 `EquipSlot` / `PlanKind` 外干净；
  `context-keys` 三条断言绿（基线 729）、`legal` 641 绿。

## §25 集中处理「同时在 shared 上」的字段：18 个

- 判别方法：对 671 个待还字段做一次全量扫描，找出同时满足「`ctx.x` 有读」与
  「`general.x` / `state.x` 有访问」的 —— 得到 28 个候选，人工排除 10 个（`faction`、`mode`、
  `phase` 这类本来就是公共语义），剩下 18 个是真·两处存同一值。

- 18 个一起改 `shared/src/types/general.ts` 与引擎（32 个文件）：
  `bixinCardIds/Category/Stage` → `zhangzhi_bixin_*`；`fumanCardId` → `mazhong_fuman_cardId`；
  `huiyunShownCardId/TargetIndex` → `huban_huiyun_*`；`jueweiRepeatCardId` → `lujing_zu_juewei_repeatCardId`；
  `manwangStep` → `menghuo_sp_manwang_step`；`mituOpponentIndex` → `fuhuanghou_sp_mitu_opponentIndex`；
  `qizhiJiePartner` → `wangji_jie_qizhi_partner`；`tieqiVictimIndex` → `machao_mou_tieqi_victimIndex`；
  `xingbuMode` → `qiaozhou_xingbu_mode`；`xianyingDiscardCounts` → `qinlang_xianying_discardCounts`；
  `daoshuPhaseKey` → `jianggan_daoshu_phaseKey`；`weifengYang` → `zhangliao_xing_weifeng_yang`；
  `shiyuGuesses` → `wangyuanji_shiyu_guesses`；`congfengYang` → `luxun_sp_congfeng_yang`；
  `guanguSourceIndex` → `zhongyan_zu_guangu_sourceIndex`。

- 5 个同名但不同义的保持原样：`extraTargetIndex`（多个技能共用的「额外目标」）、`fendiTargetIndex`、
  `tianduYang`（四个天妒共享形态位）、`pingjianTiming`、`xiantuTargetIndex`。
  判据是「值是不是两处存同一份」，不是「名字撞没撞」。

- 覆盖率 141 → **159/870**；`RESUME_VERSION` 4 → 5（又动了一批 state 字段）。

## §26 私有参数：40 个逐个读完结算再定名

- 读法：把每个字段的 1–3 个使用点连上下文打出来，判断它是「次数 / 标记 / 结构体 / 牌」，
  再回 `generals.ts` 确认前缀用哪个技能 id。

- 典型：`bingjiAs` → `zhaoyan_sp_bingji_asCard`（选择当作桃还是杀）；
  `cangqiUpgrade` → `simayi_jing_cangqi_upgradeOwnerIndex`（藏器升级对象）；
  `hyRed` / `hyBlack` → `gongsunyuan_huaiyi_redCount` / `_blackCount`（怀异数红黑）；
  `jinjuQizhi` → `wangji_jinqu_qizhiLimit`（进趋弃至几张）；
  `moukuiSlash` → `fuwan_moukui_slashInfo`；`xiaoguoJie` → `yuejin_xiaoguo_areaPick`（可从装备区选）；
  `zhongyongAll` → `zhoucang_zhongyong_allCards`。

- 没改的 8 个进了白名单：`description`、`faction`、`options`、`killDamage`、`prepSkill`（跨技能通用）
  + `liyu`（吕布谋/界）、`mouyiGain`（全部谋弈）、`tianduYang`（四个天妒）—— 共享实现族。

- 覆盖率 159 → **199/870**，基线 711 → **671**；`RESUME_VERSION` 最终为 **5**（本批两段合并成一次升版）。
  私有参数桶剩 8 个，全部是上一条的白名单项 —— 该桶已清空。

## §27 响应阶段 → 字段表

- 先试了按 `ResponseType` 归阶段桶（无懈 / 技能交互 / 选牌 / 基础牌 / 判定）：726 个字段里 643 个落在
  「技能交互」，因为绝大多数 push 都是 `SKILL_*`。这个切法证明没用 —— `ResponseType` 是「问什么」，
  不是「在流程的哪一段」。

- 改用**出现位置**切：询问（在 `pendingResponseQueue.push` 的括号块里）、结算（在 `ctx.xxx` 读取集合里）、
  续跑（在 `function resume*` / `function continue*` 的函数体里）。三段可以叠加，得到七种组合：

  | 组合 | 字段数 | 判读 |
  |---|---|---|
  | 询问 + 结算 | 540 | 正常参数：提问写入、作答读取，可安全前缀化 |
  | 询问 + 结算 + 续跑 | 115 | 跨二次询问，改名必须连 `resume*` 一起看 |
  | 只在结算 | 112 | 写入源在更早的步骤，可能落在 `general` 上 → 属于两处存 |
  | 只在询问 | 66 | 先确认读取方（AI 侧可能换写法），确认没人读就是死字段 |
  | 未判定 | 20 | 三段都不出现，按死字段处理 |
  | 结算 + 续跑 / 询问 + 续跑 / 只在续跑 | 11 / 5 / 1 | 少见，逐个看 |

- 落成 `scripts/audit/context-stages.mjs` + `npm run map:ctx:stage`（`-- --write` 产出
  `checks/data/ctx-stages.tsv`），文档 `docs/design/data-context-stages.md`（阶段入口、组合命名要求、判读注意），
  `docs/README.md` 索引已补，`doc-links` 绿。

- 结论（对下一步的影响）：改名风险不在「跨文件」，在「跨续跑」——115 个三段字段改名时要同时追 `resume*`
  函数体，漏一处就是续跑后状态丢失；66 个「只在询问」和 20 个「未判定」则先查读取方/写入源，
  是真死字段就删声明，比改名更省事。

## §28 清掉写而不读的上下文字段

- 判据（承接 §27）：字段出现在 `pendingResponseQueue.push` 的对象字面量里、但全仓没有一处
  `.字段` / `{ 字段 }` / `['字段']` 形态的读取 —— 就是只写不读。先把 86 个「只在询问 / 未判定」
  逐个过一遍，其中 41 个零读取；再全量扫 828 个字段，又抓出 3 个（`xianyingOwnerIndex`、
  `zhongyongFromIndex`、`zhongyongTargetIndex`）和 2 个「只在中转」的
  （`fuhuanghou_sp_mitu_participantIndex`、`pindianStage`，在 `resume*` 里只被搬进下一段 context，从没被读）。
  合计删掉 44 个字段的声明 + 写点，`870 → 826`。

- 逐字段复核过的例外（都在写点里有多次出现，全部是写、无读）：
  `aiConfirm`（9 处，都是「AI 自动确认」的标记）、`killedName`、`pairReward`（濒死结算写、没人显示）、
  `shensuPhase`（写了 1 / 2 两段，**没有读取方** —— 两段流程实际靠别的条件区分，这里疑似历史残留）、
  `optional`、`shijiOwnerIndex`、`qiceCostCount`、`piaoilingOwnerIndex`、`wangyi_miji_endPhase`。

- 踩坑：删属性要处理 **JSON 尾逗号**。`endPhaseSkill: true, aiConfirm: true,` 删掉后半句后
  剩下 `endPhaseSkill: true` 没有逗号，`tsc` 报 6 处 `TS1005: ',' expected`（`turn-end-phase.ts` ×4、
  `turn-finish.ts`、`turn-manager.ts`）。用「报错行号 - 1 补逗号、循环跑到无错」的脚本收口，
  三轮归零。改进后的删属性脚本在 `.batch/p2-stage-dead-apply2.mjs`（按括号配平找值结尾，
  删完顺带清 `{,` / `,}` 残渣、丢掉变空的行）。

- 新增第四条断言「没有只写不读的上下文键」（`_context-keys-check.ts`）：键位出现次数 == 总出现次数即红。
  反证：加 `zzzWriteOnly?: number` 声明 + 一处 `{ zzzWriteOnly: 1 }`，第四条红（前三条仍绿，说明
  前三条确实拦不住这一类），回滚即绿。注意反证要在 `export type PendingContext = {` 上插，
  它现在不是 `interface`，插错地方会静默不生效（第一次反证就白跑了一轮）。

- 数字：字段 `870 → 826`；基线 `671 → 651`；已前缀化 `199 → 175`（删掉的 44 个里 24 个已经带前缀）；
  `RESUME_VERSION = 6`（删字段同样影响旧续局存档的自洽性，一起 bump）。

- 回归：`tsc` 只剩并行会话那 7 处（`EquipSlot`、`PlanKind`、`display-parts.tsx` 的 `lie`/`zhongyi`）；
  `npm run check -- context legal skill` 23 片绿。`check:regression` 见下条。

## §29 神速：把 `shensuPhase` 接上（补基夏侯渊神速一 / 二）

- 起因：§28 把 `shensuPhase` 判成「写了两段、零读取」。按 `generals.ts` 的文本补完，而不是删掉：
  ①「跳过判定和摸牌阶段」、②「跳过出牌阶段并弃置一张装备牌」，两张【杀】都走同一个
  `SKILL_SHENSU_TARGET`，只能靠标记区分来历。

- 按前缀规则改名落地：`shensuPhase` → `xiahouyuan_shensu_phase`，值 1 / 2。
  界神速的多选项不写这个键（它靠 `shensuRemaining` 计数、逐张选目标，没有单一「哪一项」）。

- 写点：神速一（`confirmCaseXiahouyuanShensu1` 推选目标时）、神速二（`SKILL_SHENSU_EQUIP`
  弃装备后推选目标时）。读点：`SKILL_SHENSU_TARGET`，用它做两件事 ——
  1. 日志标注：`【夏侯渊】【神速一】视为对【X】使用了【杀】`（原来只写「视为对…使用了【杀】」，两张看起来一样）；
  2. phase=2 时幂等校正 `turnPhase = DISCARD`：② 的出牌阶段已跳过，任何后续改动把它改回 ACTION 都会在这里被纠回。

- 断言（`_checks-skills-3b.ts` 新增 9 条；基神速此前**零覆盖**）：
  询问存在 → confirm 后推选目标且 phase=1 → 停在 ACTION（判定+摸牌确实被跳）→ 不选目标被拒且询问不消失 →
  选目标后 DODGE 的攻方是夏侯渊；② 询问存在 → 先要装备 → 弃装备后 phase=2 且 turnPhase=DISCARD。
  实现前 2 条红（`phase=1/2` 两条），实现后全绿 —— 其余 7 条证明「流程本身是对的，缺的只是这个标记」。

- 顺带修一处回归：§28 的 44 个删字段里，`pindianStage` 被**检查代码**读
  （`_checks-skills-2b.ts:298` 断言「轮到对手拼点」），而我的探针只扫 `src` + `shared`，漏了 `checks/`，
  结果 `tsc` 报 `Property 'pindianStage' does not exist`。已按 HEAD 恢复 6 处写点
  （`pindian.ts` ×4、`respond-target-pick.ts` ×1、`support.ts` ×1）与声明，并放回基线
  （`map:ctx -- --write` 会自然把它算进去，不是手工豁免）。实际净删 **43** 个，不是 44。
  教训：判断「有没有人读」必须把 `checks/` 算进读取方，测试也会读上下文。

- 数字：字段 828（826 + `pindianStage` + `xiahouyuan_shensu_phase`）；基线 652；`RESUME_VERSION = 7`。
- 第二处回归：`_resume-check.ts` 里把 `version: 1` 写死，bump 到 7 之后「旧键存档可被识别 / 从存档恢复成功」
  连带三条断言红。这不是产品问题——存档本就该按版本丢弃——是**检查把版本号钉死了**。
  改法：`RESUME_VERSION` 从 `local-dispatch.ts` 导出，检查直接引用，下次 bump 不再需要改测试。
  （`resume` 单片跑 133 秒，是全量 check 里最慢的一片之一。）

## §30 P1⑥ 收尾：Deps 里最后一个 any

- 全仓 `game-actions/*.ts` 的 `X: any` 只剩 `respond-confirm.ts` 的 `continueYingtuGive`，
  改成 `typeof import('./chengui-skills').continueYingtuGive`：用类型位置引用，不给这一行签名引入运行期环
  （`chengui-skills` 反过来 import 了 `card-play`，加值导入会把环写实）。
- 结果：Deps 里 `any` 归零（169 → 1 → 0），P1 六项全部收口。
- 验证：`tsc` 无新增错误（只剩并行会话的 `EquipSlot` / `PlanKind` 那 7 处）；
  `npm run check -- legal import-guard engine-rules` 4 片绿。

## §31 P2⑩ 第一步：四张档案表的覆盖断言（先断言后改表）

- 现状量出来的（`client/.batch/p2-tables-*.mjs`）：`generals.ts` 武将 416；`GENERAL_ROLES` 287、
  流派行 411、`GENERAL_TAGS` 363、`POSITION_ROLE_BY_ID` 46。
- **真缺口 5 个**：`feishi / xumu / xuhuang_sp / lijue_guosi / caozhang` —— 都在 `BRAWL_POOL_IDS` 里出场，
  但既没有 `GENERAL_ROLES` 也没有流派行。AI 对它们只能吃兜底（`?? ['core']`、默认流派），
  这正是 ⑩ 说「漏配静默漂移」的样子。
- 幽灵反向为 0：流派行 411 个全部是真实武将；标签表唯一的池外键是 `landlord`（地主技标记，不是武将）。
- 断言（`_checks-core.ts` 新增「武将档案：四张表的覆盖一致性」）：键必须是真实武将（`landlord` 白名单）、
  已在 `GENERAL_ROLES` 或 `BRAWL_POOL_IDS` 的武将必须有流派行，缺口按 `ARCHETYPE_GAP_BASELINE` 只许减少。
  反证：删掉 `['liubei_jie', ...]` 这一行流派，断言红并点名 `liubei_jie`，恢复即绿。
- **没有动表**：给这 5 个补流派/定位会改 AI 评分，按报告纪律必须先成对 A/B，留作 ⑩ 第二步。
- 文档：`docs/design/ai-keep-tendency.md` 补「档案缺口守卫」段（只写判据、不抄名单）。

## §32 更正 §31：那 5 个不是缺口，是缩进

- §31 说「`feishi / xumu / xuhuang_sp / lijue_guosi / caozhang` 五个真缺口」——**错了**。
  它们本来就在 `GENERAL_ARCHETYPE_LIST` 里（第 555–559 行），只是那 5 行少了 4 个空格缩进，
  我的文本探针按 `^\s{4}\[` 扫，正好扫不到。
- 用运行时导入重新核对（写了一个临时 check 跑 `GENERAL_ARCHETYPE_LIST` / `GENERAL_ROLES` /
  `GENERAL_TAGS` / `POSITION_ROLE_BY_ID`）：`arch=416`、`roles=287`、`tags=362`、`pos=416`；
  `roles` 里每个 id 都有流派行、乱斗池 `⊆` 流派行、四张表都没有非武将键 → **缺口为 0**。
- 处置：① 把那 5 行缩进补齐（纯排版）；② `ARCHETYPE_GAP_BASELINE` 从 5 收到 `[]`，
  断言变成「新增武将必须同时配流派行」的硬约束；③ 断言本身不改（它读运行时数组，不受排版影响，
  这也是为什么它一直绿、而我的文本探针红）。
- 教训：**能用运行时导入核对就别用正则扫源码**。文本探针把排版问题当数据问题，
  差点让我去给已经存在的条目重复补行（会变成数组里两个同 id，`byId` 后者覆盖前者，静默改流派）。
- ⑩ 真正的欠账仍然在：`GENERAL_ROLES` 只登记 287 / 416，剩下 129 个走 `rolesOf ?? ['core']` 兜底，
  等于「没定位的武将一律当核心」；`_checks-ai-b.ts:890` 的「定位表缺口不扩大（≤129）」就是守这个的。
  补齐这 129 需要逐武将定主定位，属数据决策，未动。

## 33. P2⑩：定位表兜底改按流派派生（128 → 0 缺口）

**问题归属**：数据表口径。四张表各自维护名单，`GENERAL_ROLES` 缺登记的武将走 `?? ['core']`，
把「没登记」和「真的是核心」混成一件事——`ai-strategy` 给 core +8 抓将权重、`ai-respond-helpers`
把 core 当 `canDamage`，辅助型武将会被当成核心去抢、去出杀。

**读过的证据**：运行时探针（`checks/engine/_zzz-roles-map.ts`，用后删）跑出乱斗池 362 人里 128 人未登记，
按 (主分类|副标签) 的经验多数反推定位时样本极度分散（`牌差|多摸牌` 5/34、`辅助|受伤补牌` 2/7、
`牌差|利用废牌` 2/11），说明既有登记本身口径不一，**不能用多数投票回填**。

**改动**（`src/engine/general-meta.ts`）：
- 新增 `ROLE_BY_ARCHETYPE`（主分类 → 主定位）：辅助/回复 → support、防御 → tank、菜刀/直伤 → damage、
  控制 → control、牌差/特殊 → core。
- `rolesOf` 改成「显式登记 → 流派派生 → 最后才 `['core']`」；两文件都是纯数据模块，无环。
- 效果：128 人分布 core 43 / damage 35 / support 25 / control 15 / tank 10，**85 人不再带 core**。

**守卫**（`checks/engine/_checks-core.ts`，接在「四张表覆盖一致性」块后）：
「武将不会因缺定位而被当成核心」——遍历有流派行的武将，未显式登记的、主分类属于
辅助/回复/防御/菜刀/直伤/控制 却拿到单元素 `['core']` 即红。反证已做：把 `rolesOf` 临时还原成
`return ['core']`，该条报红；恢复后全绿。
第一版断言把显式登记也算进去，误抓 `luxun_jie`（流派 辅助|条件补牌、定位人工登记 `['core']`，
界陆逊确实是核心），改成只查兜底路径。

**AI 行为 A/B**（固定种子，`selfplay:bug` 2400–2439 各 40 局）：
新兜底 完成 40 / 卡死 0 / 拒绝 0，暖冷 18:22；旧兜底 完成 40 / 卡死 0 / 拒绝 0，暖冷 20:20。
差异落在 ±10pp 噪声内，**不作为强度结论**；`check:swing` 的 `--patch` 只改候选分/否决，切不了角色表，
要结论需 200 局同种子段或另做开关。

**口径落盘**：`docs/design/data-general-calibration.md` 新增「定位表（roles）与流派表（archetype）的关系」
（四表分工、兜底链、影响面、A/B 现状、「四表收一表」下一步是让 `POSITION_ROLE_BY_ID` 也派生）。

## 34. P2⑧：index 再分三片，先把边界找对再动手

**目标**：`game-actions/index.ts` 只留再导出与装配表，不含函数体。

**改动**：
- `jianmie-colors.ts`：翦灭暂存色（WeakMap 挂对局对象）四个函数整体搬出。它是「既不进 `GameState`、
  也不进待响应上下文」的特例，留在 index 会让人以为这两处有地方放。
- `response-assembly.ts`：`registerResponseTables` / `buildResponseTables` / `buildUnclassifiedResponses`
  与集智续跑 `resumeJizhiUse` 一起搬出；index 只保留 `onGameActionsInit` 里那一行调用。
  `_import-guard-check`「响应表与技能包只在 onGameActionsInit 回调里注册」按旧字符串校验，
  所以调用表达式保持 `registerResponseTables(buildResponseTables())` 不变。
- `skill-side-effects.ts`：`nearestOtherIndexes` / `visitorWeakness` / `grantJilue` / `xunyouZuDaojieOption`
  四个没有独立武将包的收尾函数搬出，文件头写明「新增技能不要再往这里加」。
- 结尾：index 2,328（§0 起点）→ 703（§17）→ **527 行**；顶层符号 55 → 11（`SKILL_PACKAGE_DEPS` +
  5 个逐技能函数 + 3 个新导入）。

**这一轮踩的坑（比改动本身更值钱）**：
1. 第一次抽函数时用「先找注释、再找第一个 `{` 配平」，注释起点可能落在花括号之后（`const x = () => {`
   的注释在等号前），于是 `slice(0, start) + slice(i + 1)` 把同一段插了第二遍，index 从 580 行长到 720 行，
   并出现两份 `import './skill-wiring'`、两份 `onGameActionsInit`。**判据：同名行出现次数 > 1 就说明重复了。**
2. 修重复不能靠「逐块删」——重复块是错位重叠的（96 行、82 行、18 行三段），迭代删到无重复后，
   边界正好切在 `export * from './respond-batch'` 中间，留下 `})from './respond-batch'` 和文件末尾的裸 `})`；
   装配块还漂到了文件中间。**修法**：先把 `})from` 补成 `})\nexport * from`，再把初始化块整体移到文件末尾。
3. 全程不要按行号猜边界。`tsc -b` 每次只报第一个语法错，靠它对位比肉眼翻 500 行快得多；
   删除导入后 `npx tsc -b --force` 能一次列出所有「已导入但没人用」的残留（本轮清 8 个）。

**验证**：`tsc -b --force` 无新错（仅并行会话 7 处）；`_checks-core` / `_checks-skills-1` / `_checks-skills-2` /
`_import-guard` 全绿。全量 `npm run check` 只剩两处**并行会话在改**的红：`_checks-brawl37.ts`
（`brawl37-skills.ts` 17:52 被删掉 60 行「盟谟」处理器，检查仍按旧行为断言，`git diff` 可证）与
`_import-guard`「阶段键统一由 currentPhaseKey 生成」（`engine/local-ai-play-candidates.ts`，同一批在改）。
`_images-check`（`huangfusong.png`）为历史残留。

**未做的**：`SKILL_PACKAGE_DEPS`（65 行注入表）与 6 个逐技能收尾函数仍在 index，理由写在 §15：
它们是「装配」本身，硬塞进 `skill-side-effects.ts` 只会再造一个糊涂桶；要拆就得先确认每个函数该进哪个武将包。

## 35. P2⑨ 首批：单文件字段还 39 个（652 → 613）

**做法**：把「只出现在 1 个文件」的 55 个字段列出来，用「字段名首词的拼音 → `generals.ts` 里唯一匹配的
技能 id」自动生成候选，只接受模型唯一匹配的，其余留人工判断：

```bash
node .batch/p2-single-list.mjs      # 55 个单文件字段：字段 / 类别 / 唯一文件
node .batch/p2-rename-propose.mjs   # 每个字段的候选技能 id 与建议名（候选 >1 的留空）
node .batch/p2-single-39.mjs        # 按 MAP 全仓替换（src + checks，跳过 GamePage.tsx）
```

**结果**：39 个改名前缀化（22 个文件），`176 → 215` 带前缀，基线 `652 → 613` 行。
`RESUME_VERSION` 7 → **8**（改 `pending.context` 键会让旧存档读到空值）。

**又踩了一次 shared**：`xunyu_zu_dingan_drewIndices`（原 `dinganDrewIndices`）与
`zhoubuyi_silun_remaining`（原 `silunRemaining`）同时是 `GeneralInstance` 的字段，只改上下文侧会报
`TS2339 Property does not exist`，必须连 `shared/src/types/general.ts` 一起改。判别方法还是那条：
先看有没有 `general.x` 与 `ctx.x` 同时出现。

**判定为不该前缀化、留在基线的**：`shefu*` 8 个（三个设伏共用 `shefu.ts`）、`jinjin*` 3 个
（`promptVirtualTrickTargets` 的 `kind: 'jinjin'` 公共询问形状）、`fubingName` / `fubingCount`（同在设伏族）、
`virtualTrickNoSelf` / `discardedCardId` / `firstOwnerIndex` / `declinedIntervenors`（响应链公共语义）。

**验证**：`tsc -b --force` 0 错；`_context-keys-check` 四条断言全绿；`_resume-check` 全绿；
`_checks-brawl13 / _checks-brawl30 / _checks-skills-4`（受影响的三片）全绿。
全量 `npm run check` 只剩 `_import-guard`「阶段键统一由 currentPhaseKey 生成」一条红，
点名 `engine/local-ai-play-candidates.ts` —— 并行会话在改的文件，不属本批。

**下一批**：613 里绝大多数是响应链公共语义（`attackCard` / `allowEquip` / `attackerIndex` 这类跨 59 个文件），
按「技能归属」改会改错；应该先按 `data-context-taxonomy.md` 的 9 类模板把「锚点与角色」里跨文件的
公共字段收进白名单，再动单点字段。

## 36. P2⑨ 第二批：按「写点邻域互证」批量还 335 个（613 → 278）

**判据**（不接受按名字猜归属，必须是可复核的机械判据）：取该字段每个写入点的前 50 行，找出其中**唯一**出现的
技能 id（从 `generals.ts` 的 1625 个真 id 里匹配，`baseOf` 把 `_jie_`/`_jing_`/`_mou_`/`_sp_` 变体归到基 id），
再要求「字段名首词」与该 id 的片段互证；两个条件都满足才出候选，否则留空待人工判断。

```bash
node .batch/p2-attr.mjs          # 写点邻域 → 唯一技能 id
node .batch/p2-attr2.mjs         # 与字段名首词互证，得 .batch/p2-attr-map.json（335 条）
node .batch/p2-attr-apply.mjs    # 全仓替换 src / checks / shared/src（128 个文件）
```

**结果**：335 个改名前缀化，带前缀 `215 → 550`，基线 `613 → 278` 行；`RESUME_VERSION` 8 → **9**。

**踩的坑：`git` 不在 node 的 PATH 上**。`execSync('git ls-files ...')` 直接报
`'git' is not recognized`，改成 `readdirSync` 递归 walk（`src` + `checks` + `../shared/src`）才拿到文件清单。

**踩的坑：并行会话覆盖写**。`GamePage.tsx` 被并行会话持续保存，第一次全仓替换后被对方版本盖回，
`tsc` 报 13 个字段「不存在于 `PendingContext`」。补跑一次定向替换（`.batch/p2-apply-gamepage.mjs`，22 处命中）
才收口；同时 `checks/engine/_general-probe.ts` 出现 `Cannot find name 'seat'`——`seat` 声明在逐武将循环里、
打印却在循环外，是并行会话这半天的回归，顺手改成 `${seatArg ?? 'auto'}`。

**顺手补的数据缺口**：全量检查里 `_checks-core` 报 `gongsunyuan_jie` 无定位来源、且档案表缺行——
并行会话把界公孙渊加进了乱斗池（`generals.ts:3337` 已有定义），但四张表没跟上。按基版补两行
（`general-archetypes.ts` 控制/减少手牌/卖血、`general-meta.ts` `['control', 'damage']`），两片转绿。

**验证**：`tsc -b --force` **0 错**（当批改完时刻）；`_context-keys-check` 四条断言全绿（基线提示已变 278）；
`_resume-check`、`_checks-skills-4`、`_checks-brawl13`、`_checks-brawl30` 全绿。

**全量 `npm run check` 剩下的红都在并行会话的半成品上，逐条定位过**：

- `_checks-core`：`huangfusong` / `dongbai` / `menghuo_mou` / `gaoding` 已进乱斗池，但四张表还 grep 不到。
  定位档位要读技能文本，留给他们的批次。
- `_checks-skills-1`：`天香弃掉所选的♥牌` / `天香直接进入转移后续选择`。探针证实与改名无关——
  `confirmCaseXiaoqiaoTianxiang` 正常调用、`state.discard.push` 确实发生（观察到长度 0 → 1），
  随后 `resolveXiaoqiaoTianxiangTransfer` 的 `drawCards` 进 `ensureDeck`，牌堆为空就把弃牌堆洗回牌堆
  （`deck.ts:9 state.discard = []`），弃牌因此消失；第二条是基版小乔改成「伤害整份转移、立即结算」后
  不再入队 `SKILL_TIANXIANG_OPTION`。两条都是天香改行为后没同步夹具。
- `src/engine/game-actions/brawl47-skills.ts` 在 tsc 里报 5 处（`IntentRespond` 类型、额度字段等），
  并行会话正在写的新武将包。

**改名脚本要能重跑**：并行会话在我改完之后新建的 `brawl47-skills.ts` 里用的还是旧字段名，
再套一次 `p2-attr-apply.mjs` 把 3 处 `jixuCardId` 一类拉回新名。批量改名不是一次性动作，
合入前要再跑一遍（脚本按旧→新映射替换，天然幂等）。

**剩下 278 个的性质**：绝大多数是响应链公共语义（`attackCard` / `attackerIndex` / `allowEquip` 这类跨几十个文件），
按技能归属改必然改错。下一步只能先扩白名单（用 §30 的「响应阶段 → 字段」表判定谁是公共语义），
剩下的才是真·单点字段。

## 相关文档

- 认知成本体检（上游，§3 P2-①）：[2026-12-08-onboarding-review.md](./2026-12-08-onboarding-review.md)
- 结构与依赖债：[2026-12-07-engine-structure-review.md](./2026-12-07-engine-structure-review.md)
- 守卫实现：[../../client/checks/repo/_skill-map-check.ts](../../../client/checks/repo/_skill-map-check.ts)
