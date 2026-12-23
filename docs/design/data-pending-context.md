# 待响应上下文（pending.context）的字段归属与命名

`client/src/engine/pending-context.ts` 的 `PendingContext` 类型目前有 870 个可选字段。
它被当作整条响应链的公共背包：任何技能都能往里塞键，读取方靠字符串键取回。
`context` 的静态类型是 `Record<string, unknown>`，键名写错 `tsc` 不会报，症状只会是「结算里少了一步」。

这篇定两件事：字段怎么命名才能一眼看出归属，以及存量怎么还。

## 命名规则

新字段一律 `<skillId>_<语义>`：

```ts
luotong_jinjian_attackerIndex?: number      // 进谏：伤害来源的座位
zhangjiao_zhi_zhongxin_ownerIndex?: number  // 志张角众信：牌主
```

- `skillId` 取 `generals.ts` 里技能条目的 `id` 原值，不做缩写。前缀里已经带了武将拼音，
  不必再拼第二个前缀，也不要为了短而删字（`xuanqiuCaster` 这种读不出是谁的字段就是反例）。
- 语义段用 camelCase 名词短语：`_attackerIndex`、`_cardId`、`_opts`、`_deleteAfter`。
- 前缀必须真能对上 `generals.ts` 的某个 `id`，否则断言会拦。共享字段见下方白名单。

### 共享字段白名单

这些字段被几十个技能共用，按归属命名反而失义，保持短名：

| 字段 | 用途 |
|---|---|
| `skillId` | 当前正在结算的技能 id（响应链的入口参数） |
| `count` | 数量参数（摸几张、弃几张） |
| `mode` | 子阶段/模式分支 |
| `candidateCardIds` | 候选牌集合 |
| `attackCard` / `attackCardId` | 杀的目标牌与 id |
| `wanshaOwnerIndex` | 完杀拥有者：濒死入队时记下，`skill-state` 的完杀压制据此判「这条技能还发不发」 |
| `wanshaCardId` / `wanshaDyingIndex` / `wanshaUserIndex` | 完杀判定点的牌 id、濒死者与持有者下标：极略·完杀改成濒死时不再自动发动后，由响应询问回读这三个键 |
| `simayiWanshaCheckedCardId` | 神司马懿·完杀：同一张牌只压制一次，记下已判定过的牌 id |
| `watchHandCards` / `watchHandOwnerIndex` | 观看手牌类询问下发给界面的整手牌副本与归属下标（`respond-skill-pick-card-other` 读） |
| `onlyHand` | 拆/顺类选牌协议（`TRICK_TARGET_CARD_PICK`）只允许选目标手牌，手牌不公开时随机抽一张（族王昶【开济】等） |

新增共享字段要在本表登记后再放宽，否则按新字段处理。

### 技能私有上下文的窄读取

已按 `<skillId>_<语义>` 前缀化的技能，读取私有字段时用 `skillPendingCtx(pending, '<skillId>')`（定义在
`pending-context.ts`），不再直接 `pendingCtx(pending) as ...` 或逐字段断言：

```ts
const ctx = skillPendingCtx(pending, LAIYINGER_XIAOWU)
const dirList = ctx.laiyinger_xiaowu_dirList // 只会匹配公共协议键与 laiyinger_xiaowu_ 前缀
```

`SkillPendingContext<K>` 是 `PendingContext` 的 `Pick` 窄视图，只暴露 `SHARED_PENDING_KEYS` 与 `${K}_` 前缀字段；
运行时仍复用 `pendingCtx()`，不改变上下文形状，也不影响 `_context-keys-check` 与 `map:ctx` 的扫描。
迁移按技能族逐个进行，未前缀化或跨技能共享的字段继续走 `pendingCtx()`。

## 存量

一次性把几百个字段全改名会让 review 不可读，所以存量走基线文件：

- `client/checks/data/ctx-unprefixed.txt` — 一个字段一行，是「还没带前缀」的名单（行数看命令输出，不写死在这里）。
- 规则是**只减不增**：新字段不在名单里、又没有技能 id 前缀，`_context-keys-check` 直接红。
- 每批只搬一类：按武将包把 `xxx-yyy-skills.ts` 里出现的字段改名前缀化，改完重写基线，
  名单只往下掉。已前缀化的技能族：骆统进谏、谋马超铁骑谋弈、谋沮授佐军、陈珪营图、伏皇后求援、
  志张角众信、乌突骨悍勇、黄权（谋）巧对 / 推城、荀氏（族）清绝、钟琰（族）观骨、张志洗墨、
  糜芳活饿、蒋干（SP）对辩、王基（界）奇制 / 进趋、麻袋（星）阴风、李严赴汉、赵云（转）诈夺、
  张春华缄灭、董允舍宴、孙乾说梦、马谡智满、马超（转）追命、张郃（星）智略、肉鸽兵临。
- 全仓零引用的死字段已删除（`911 → 870`），并加第三条断言防回流：
  「没有声明了却没人读的上下文键」。
- 只写不读的字段（净删 43 个，`870 → 826`）也已删除，并加第四条断言：「没有只写不读的上下文键」。
  这批的判断依据见 [data-context-stages.md](data-context-stages.md)：出现在 `pendingResponseQueue.push`
  的对象字面量里、却没有任何 `ctx.xxx` / 解构读取，就是只写不读。
  判断读取方时**必须把 `checks/` 算进去**：`pindianStage` 只被检查代码读，第一版探针漏掉 `checks/`
  就误删了它（已按 HEAD 恢复 6 处写点并放回基线）。
- 基线里的字段允许出现在老代码里；**新增代码读到基线字段不算违规，写下新基线字段算违规**。

### 白名单（`ctx-shared.txt`）

有些键压根不属于某个技能，按技能 id 前缀化会让读者以为它归某个武将。这类键单独放
`client/checks/data/ctx-shared.txt`，基线在写盘时先扣掉它们，剩下的才是「真·待还」。

只收三种，其余一律不许进：

- **询问协议词**：`candidateCardIds` / `targetIndices` / `minCount` / `maxPicks` / `maxCards` / `minCards` /
  `mode` / `options` / `optionCardCounts` / `optionTargetCandidates` / `skillId` / `skillName` / `description` / `label`
  —— 描述「一次询问的形状」，任何技能都会写；
  其中 `maxCards`/`minCards` 是 `cardSelectOnActivate` 一族的「选牌上下界」，被 `game-state.ts` 大范围读写；
  `optionCardCounts`/`optionTargetCandidates` 是「选项即确认」一族的**选项级**输入（每个选项各自要的牌数 / 目标），
  界面据此把“先选好的目标与手牌”挂到对应按钮上。
- **响应链公共语义**：`attackCard` / `attackerIndex` / `dodgeCardIds` / `dodgeCards` / `requiredDodges` /
  `damageAmount` / `dyingGeneralIndex` / `chainTargetIndices` —— 在出牌、响应、伤害、濒死链上传递，不属于单个技能。
  装备技专用字段（`iceTargetIndex`、`zhuqueTargetIndex`）也在这里，因为它们没有武将技能 id 可挂。
- **链路协议族**（同属上一条，但按链段归堆，便于查）：
  - 判定链：`judgingGeneralIndex` / `judgeCardId` / `currentJudgeIndex` / `toJudgeCardIds` /
    `delayedTrickCardId` / `delayedTrickName`；
  - 濒死链：`neededHp` / `damageFlippedAt`；
  - 询问链：`stage` / `remainingAskers` / `declinedIntervenors` / `candidateSlots`；
  - 决斗链：`requiredAttacks`；拼点链：`opponentIndex` / `pindianStage`；杀链：`killTargetIndex`；
  - 选牌形状：`remainingPicks`（还能选几张）/ `discardCount`（本次弃几张）/
    `targetSelectOnRespond`（响应阶段先选目标，与 `targetSelectOnActivate` 同族）/
    `virtualTrickNoSelf`（虚拟锦囊不能选自己）/ `otherIndex`（「另一名角色」的通用指代）；
  - 额外目标使用：`extraCardId` / `extraSourceIndex`（`extra_target_use` 不是真技能 id，属通用流程）；
  - 观星协议：`guanxingCards` / `guanxingTopLabel` / `guanxingBottomLabel` / `guanxingEndPhase`
    （观星、潜流、罪论等多个技能共用同一套「看牌堆顶 + 分堆」询问）；
  - 装备协议：`equipSlots` / `eightTrigramsUsed` / `eightTrigramsJudgedFor`；
  - 牌面展示：`shownCard`（火攻展示的牌，在 `FIRE_ATTACK_SHOW` 阶段链上传递）。
- **共享实现族**：`shefu*`（三个设伏共用一份实现）、`fubing*`（设伏族的伏兵子询问）、`jinjin*`（
  `promptVirtualTrickTargets` 的公共询问形状）、`tiandu*`、`mouyiGain` 所在的谋弈子阶段、
  `baozu*`（暴卒：钟会族 / 钟琰族 / 钟繇族 / 钟毓族）、`daojie*`（蹈节七族）—— 一份实现服务
  多个技能，字段用**实现名**做前缀而不是武将 id。这类如果留在待还基线里，数字永远不会掉，因为它们永远
  不可能以「某个技能 id」开头。

**变体共享族不进白名单**：同一技能的「界 / 谋 / SP」几个版本共用一份实现时（叶例：利驭只有界吕布
`lvbu_jie_liyu` 与谋吕布 `lvbu_mou_liyu`），前缀用 `<武将>_<技能名>`，即 `lvbu_liyu_targetIndex`。
守卫允许两种前缀：**技能 id** 或 **武将 id**（`generals.ts` 里带 `maxHp` 的条目）。这样共用实现不会
被判给其中某一个变体，也不需要进白名单把「待还」数字做假。

判据一句话：**它描述的是「一次询问 / 结算的形状」，还是「某个技能的私有参数」**。落到后者就必须前缀化，
哪怕它被十几个文件读到——「被谁读得多」不等于「公共」。

白名单不是豁免通道，两条守则跟着一起上（`_context-keys-check`）：

1. 每个白名单键必须在代码里真有出现（标识符出现 ≥ 2 次），否则删掉；
2. 白名单键不许同时留在待还基线里，否则「待还」的数字是假的。

### 待还字段挂在哪

`npm run map:ctx -- --dist` 给出分布：只出现在 1 个文件的、跨文件的各有多少，以及字段最集中的文件。
判读方式：

- **只在一个文件**（多为某个武将包）→ 归属干净，可直接按包整批改名。
- **跨多个文件**（`attackCard`、`allowEquip`、`anxuReceiverIndex` 这类）→ 是响应链上的公共语义，
  改名要先定它属于哪条响应阶段，别按「谁用得最多」判。
- **一个实现服务多个技能**（`shefu.ts` 的 8 个 `shefu*` 字段服务吕伯奢 / 陈宫（SP）/ 程昱三个设伏）→
  不按武将 id 前缀化，保持技能名做前缀（`shefu`），归入共享实现族。

## 命令

```bash
npm run map:ctx              # 只读：打印覆盖率与待还数量
npm run map:ctx -- --dist    # 额外打印分布：按文件聚合的待还字段
npm run map:ctx -- --write   # 重写基线文件（只应在改名之后跑；写盘前已扣掉白名单）
npm run map:ctx:owner        # 按 context 字面量里的 skillId 推归属，产出 checks/data/ctx-owner.tsv
```

### 归属怎么定：不要按「写点附近找技能 id」

`context: { ... }` 字面量里本来就写着 `skillId`，归属直接读它就行——`scripts/audit/context-owner.mjs`
就是这么做的（TypeScript AST 解析 `context:` 属性对象，取 `skillId`；若 `skillId` 是形参，
再到调用点取实参字面量）。这样不受「注册调用与处理器体隔多远」影响。

**三种载体都要认**（只认 `context:` 会漏掉一半）：

| 载体 | 例子 | 归属来自 |
|---|---|---|
| `context: { ... }` | `context: { skillId: 'xunyou_qice', ... }` | 字面量里的 `skillId` |
| 调用实参对象的 `extra` | `askPickCard(state, t, 'xunchen_zu_sankuang_give', ..., { extra: { sankuangMin } })` | 同一调用的技能 id 实参 |
| 直接作为实参的对象 | `askChooseTarget(state, g, 'xunchen_zu_sankuang_target', ..., { sankuangCardId })` | 同上 |

子阶段 id（`xunchen_zu_sankuang_give`、`zhanghe_qiaobian_resume`）不是 `generals.ts` 里的真技能 id，
工具按 `_` 分段从左往右回退，取最长的真技能 id 前缀（`xunchen_zu_sankuang`）。

`skillId` 的解析按降级顺序进行，前四级可静态求解：

| 形态 | 例子 | 可解 |
|---|---|---|
| 1. 字符串字面量 | `skillId: 'xunyou_qice'` | 是 |
| 2. 文件内 const | `const DENGFENG = 'zhangliao_mou_dengfeng'` → `skillId: DENGFENG` | 是 |
| 3. 模板拼接 | ``skillId: `${DENGFENG}_target` `` | 是（每个插值都是常量时） |
| 4. 简写属性 | `{ skillId }`（局部变量是字面量/常量） | 是（跟随声明） |
| 5. 形参 / 局部函数返回值 | `skillId: data.skillId`、`baozuSkillOf(owner)` | 否，落进无归属 |

产出 `checks/data/ctx-owner.tsv` 四列：`字段 / 归属 / 归属数 / 出现于几个 context`。判读：

| 形态 | 含义 | 处理 |
|---|---|---|
| 归属数 1、出现于 1 个 context | 真·技能私有 | 可直接按 `<skillId>_<语义>` 改名 |
| 归属数 1、出现于多个 context | 该技能创建，但被公共流程复用 | 先看复用方；真公共就进白名单 |
| 归属数 >1 | 多个技能共写同一键 | 不按技能改名，属共享语义 |
| 无归属 | 键写在 `ctx.x = v` / `ctx.x.push(v)` 这类变异式写法里，或 `skillId` 是变量/局部函数返回值 | 静态推不出，需要运行时或先收进 `ctxOf()`；后者应从 `PendingContext` 摘出去 |

`ctx-owner-proposals.tsv` 是给「真·技能私有」那一档的改名建议（去掉与技能 id 重复的领词），
可直接喂给改名脚本；参考 `.batch/p2-owner-apply.mjs`（含新名冲突检查）。

前缀判定的技能 id 集合 = 注册调用里的裸字符串（`registerSkillHandler('...')`、`skillId: '...'`、
`guardSkill('...')`）+ `generals.ts` 里全部 `id: '...'`。少任何一边都会误判：
骆统进谏注册用的阶段名是 `jinjian`，真正的技能 id 是 `luotong_jinjian`。

## 守护

`client/checks/engine/_context-keys-check.ts` 十二条断言，按执行顺序：

| # | 断言 | 拦什么 |
|---|---|---|
| 1 | 读取方覆盖 `game-actions/index.ts` | 扫描器本身失效（读不到 barrel 就静默漏检） |
| 2 | 扫描到 N 个被读取的上下文键 | 同上，数量兜底（N 骤降说明正则坏了） |
| 3 | 每个被读取的键都有对应写入 | 写得进读不出 |
| 4 | 新增的上下文键都以技能 id 开头 | 新字段不前缀化（存量在 `ctx-unprefixed.txt`） |
| 5 | 没有声明了却没人读的上下文键 | 死字段靠改名蒙混过关 |
| 6 | 没有只经 `effect.extra` 使用的上下文键 | `PendingContext` 又被当成锦囊效果的万能袋子 |
| 7 | 没有只写不读的上下文键 | 键位出现次数 = 总出现次数，说明只有 `foo:` 没有 `ctx.foo` |
| 8 | 白名单里的键都真被用到（标识符 ≥ 2 次） | 白名单当不改名的借口 |
| 9 | 白名单与待还基线不重叠 | 「待还」数字造假 |
| 10 | 白名单条目都是现存的上下文键 | 字段搬走后留下僵尸条目 |
| 11 | 归属快照覆盖全部待还字段 | 快照过期（`npm run map:ctx:owner`） |
| 12 | 无归属字段数不超过基线（当前 6） | 新写技能私有 `context` 却漏 `skillId` |

第 4 条挡不住「写了没人读」——写点本身就是一次出现，所以第 5 条也拦不住它，第 7 条才拦。

**反证记录**（每条都亲手试过会红）：

- 第 4 条：加 `zzzProbeField?: number` 即红；
- 第 5 条：加 `zzzDeadOnly?: number` 即红；
- 第 7 条：加 `zzzWriteOnly?: number` + 一处 `{ zzzWriteOnly: 1 }`，只红第 7 条；
- 第 8、10 条：往 `ctx-shared.txt` 追加 `zzzStaleProbe`，两条一起红；
- 第 9 条：把基线改小，立刻红并点名无归属字段；
- 第 6 条：把 `duelCardId` 的豁免键改成 `duelCardIdX`，立刻红并点名 `duelCardId`。

### 第十条为什么存在：`PendingContext` 曾经是万能 extra 袋

`negate.ts` 的 `DeferredTrickEffect.extra` 早先直接写成 `extra?: PendingContext`，于是任何上下文键
都能塞进「延迟锦囊效果」里，反过来也把 `effectLabel` / `trickSuit` / `zhenlieCancelled` /
`wangyi_zhenlie_declined` 这四个**根本不是上下文键**的字段养进了 `PendingContext`。

现在 `extra` 有自己的窄类型 `TrickEffectExtra`（`negate.ts`），只放「跟着这一张锦囊走」的值；
那四个字段随之迁出（`PendingContext` 828 → 824）。第十条就是这个边界的守卫：
`PendingContext` 字段一旦被 `effect.extra?.x` 读到，说明它其实属于 `TrickEffectExtra`，直接红。

允许两边都用的只有 6 个，因为它们是「上下文键，锦囊效果顺手带一程」，代码里登记在
`EXTRA_SHARED_ALLOW`：`targetIndices`、`zhanjueUserIndex`、`killTargetIndex`、`duelCardId`、
`sourceCardId`、`fireAttackCardId`。

注意第十条只认 `effect.extra` / `eff.extra` / `deferred.extra` 三个名字：`data.extra` 是玩家意图的
`Record<string, unknown>`，跟 `PendingContext` 没关系，混进来会误报 9 个键。


## 归属的唯一入口

归属**只认** `context: { skillId }`，不看写点位置、不看文件目录。理由是写点邻域判据在大函数里
不可靠：`skill-use.ts` 一个函数能同时给三四个技能铺路，邻域窗口一放宽就串。

因此技能私有的上下文必须自带 `skillId`：

```ts
context: { skillId: 'jiaxu_luanwu', luanwuUserIndex: generalIdx, remainingIndices: [...] }
```

`skillId` 允许三种取值形态，`map:ctx:owner` 逐级降级：

| 形态 | 例子 | 可静态归属 |
|---|---|---|
| 字面量 | `skillId: 'xunyou_qice'` | 是 |
| 函数内常量 | `skills.ts` 里 `const sid = 'weiyan_qimou'` | 是（跟随声明） |
| 形参 / 局部函数调用 | `skillId: data.skillId`、`baozuSkillOf(owner)` | 否，落进无归属 |

第三种落进无归属不算欠账——它由运行时决定，改不成字面量。这也是「无归属 73」里最大的一块。

链阶段协议（`requiredAttacks`、`neededHp`、`judgingGeneralIndex`、`remainingPicks`、
`fuqiNoRespond` 等）本来就跨技能，正确地**没有** `skillId`，判据上归白名单而不是靠补 `skillId` 硬凑。



## 已还清单（按语义改名的收尾）

`shensuPhase` → `xiahouyuan_shensu_phase`（1 = 神速①跳过判定+摸牌、2 = 神速②弃装备跳过出牌阶段；
界神速多选项不写）。原来写了两个值却没人读，接上读取方后由日志标注与「②出牌阶段必须已跳过」的幂等校正消费，
基神速一/二 的 9 条断言在 `_checks-skills-3b.ts`。

`X` / `Y` 这种单字母占位名已全部读出语义并改名（`chengqiX` 除外，见下）：

| 旧名 | 新名 | 语义来源 |
|---|---|---|
| `benyuX` | `chengyu_benyu_attackerHandCount` | 贲育：伤害来源的手牌数，作为「摸至 / 弃至」的基准 |
| `chenyaX` | `wanghun_zu_chenya_nameLength` | 沉雅：要求重铸的牌名字数（取目标手牌数） |
| `huaiyiX` | `gongsunyuan_huaiyi_maxPicks` | 怀异：本次最多可选的牌数 |
| `huanghanX` | `zhongyu_zu_huanghan_drawCount` | 惶汗：摸牌数 |
| `jianzhuanX` | `caoshuang_mou_jianzhuan_activateCount` | 渐专：本阶段第几次发动（X） |
| `jiejianX` | `zhongyu_zu_jiejian_cardOrdinal` | 捷谏：本回合使用的第几张牌 |
| `jieliY` | `zhongyao_zu_jieli_maxNameLength` | 诫厉：本回合用过的牌名字数最大值（Y） |
| `jinjinX` | `qinlang_sp_jinjin_handLimitGap` | 竲谨：手牌上限与体力的差值 |
| `sankuangX` | `xunchen_zu_sankuang_givenCardCount` | 三恇：本次给出的牌数 |
| `shanjiaX` | `caochun_shanjia_discardCount` | 缮甲：摸完后需弃置的张数 |
| `xiaofanX` | `pengyang_xiaofan_lostCategoryCount` | 嚣翻：已损失牌类别的计数（X，决定观看张数 X+1） |
| `xieshuX` | `zhonghui_zu_xieshu_discardCount` | 挟术：弃置张数 |
| `xinchuanX` | `xizhicai_mou_xinchuan_drawCount` | 薪传：先摸的张数 |
| `jieliCandidates` | `zhongyao_zu_jieli_candidateIndices` | 诫厉：可选目标的座位集合 |
| `chengqiX`（`GeneralInstance` 上也有一份） | `zhongyao_zu_chengqi_nameLength` | 承启：转化牌的名字数之和 X；`shared` 与引擎一起改 |
| `chengqiName`（同上） | `zhongyao_zu_chengqi_name` | 承启：本次选定的牌名 |
| `chengqiCostIds` | `zhongyao_zu_chengqi_costIds` | 承启：本次转化的牌 id |

按「单文件私有包」整批还的 60 个（47 个技能前缀，涉及 34 个文件），挑几个典型的：

| 旧名 | 新名 |
|---|---|
| `xuanzhuName` / `xuanzhuSuit` / `xuanzhuValue` / `xuanzhuYangForm` | `lukai_xuanzhu_cardName` / `_suit` / `_value` / `_yangForm` |
| `sheyanCardId` / `sheyanExtra` / `sheyanExtraTarget` | `dongyun_sheyan_cardId` / `_extra` / `_extraTarget` |
| `anGuoStep` / `anGuoGained` / `anGuoSlashCardId` | `zhuzhi_anguo_step` / `_gained` / `_slashCardId` |
| `runweiTargetIndex` / `runweiOwnerIndex` | `luyusheng_runwei_targetIndex` / `_ownerIndex` |
| `shiyuStep`（`shiyuGuesses` 保留原名） | `wangyuanji_shiyu_step` |

两个字段没能改：`shiyuGuesses`（王元姬诗娱）与 `qizhiJiePartner`（王基奇制）同时是
`GeneralInstance` 的字段，前缀化要连 `shared` 一起改，退回原名留在基线。
全量映射见 `docs/log/2026-12-09-index-wiring.md` §24。

**shared 同名集中处理（18 个）**：先按「`general.x` / `state.x` 与 `ctx.x` 同时出现」筛出真·两处存的字段，
`shared/src/types/general.ts` 与引擎一起改：`bixinCardIds/Category/Stage` → `zhangzhi_bixin_*`、
`fumanCardId` → `mazhong_fuman_cardId`、`huiyunShownCardId/TargetIndex` → `huban_huiyun_*`、
`jueweiRepeatCardId` → `lujing_zu_juewei_repeatCardId`、`manwangStep` → `menghuo_sp_manwang_step`、
`mituOpponentIndex` → `fuhuanghou_sp_mitu_opponentIndex`、`qizhiJiePartner` → `wangji_jie_qizhi_partner`、
`tieqiVictimIndex` → `machao_mou_tieqi_victimIndex`、`xingbuMode` → `qiaozhou_xingbu_mode`、
`xianyingDiscardCounts` → `qinlang_xianying_discardCounts`、`daoshuPhaseKey` → `jianggan_daoshu_phaseKey`、
`weifengYang` → `zhangliao_xing_weifeng_yang`、`shiyuGuesses` → `wangyuanji_shiyu_guesses`、
`congfengYang` → `luxun_sp_congfeng_yang`、`guanguSourceIndex` → `zhongyan_zu_guangu_sourceIndex`。

同名但不是「两处存同一值」的（`extraTargetIndex`、`fendiTargetIndex`、`tianduYang`、`pingjianTiming`、
`xiantuTargetIndex`）保持原样 —— 它们确实是公共语义，按武将前缀反而错。

**私有参数（40 个）**：逐个读完结算再定名，例如 `bingjiAs` → `zhaoyan_sp_bingji_asCard`、
`cangqiUpgrade` → `simayi_jing_cangqi_upgradeOwnerIndex`、`hyRed/hyBlack` → `gongsunyuan_huaiyi_redCount/blackCount`、
`jinjuQizhi` → `wangji_jinqu_qizhiLimit`、`moukuiSlash` → `fuwan_moukui_slashInfo`、
`xiaoguoJie` → `yuejin_xiaoguo_areaPick`、`zhongyongAll` → `zhoucang_zhongyong_allCards`。
剩下 8 个是跨技能通用或共享实现族，进白名单：`description`、`faction`、`options`、`killDamage`、
`prepSkill`、`liyu`、`mouyiGain`、`tianduYang`。

**单文件字段再收一批（39 个，22 个文件）**：基线从 652 降到 613，前缀化 176 → 215。
做法是先把「只出现在 1 个文件」的 55 个列出来，再用「字段名首词的拼音 → `generals.ts` 里唯一匹配的技能 id」
生成候选，人工复核后定名：

| 旧名 | 新名 | 依据 |
|---|---|---|
| `bolongOwnerIndex` / `bolongTargetIndex` | `wangling_zu_bolong_ownerIndex` / `_targetIndex` | 驳龙是族王凌唯一技能 |
| `chenqingOwnerIndex` | `caiwenji_sp_chenqing_ownerIndex` | 陈情（SP蔡文姬） |
| `moshiCategory` / `moshiName` | `caiwenji_sp_moshi_category` / `_name` | 模式（SP蔡文姬） |
| `fuxunGiveToIndex` / `fuxunConvertName` / `fuxunCostCardId` | `wanghun_zu_fuxun_*` | 抚循（族王浑）三个子阶段 |
| `daoshuTargetIndex` / `daoshuCardSuit` | `jianggan_daoshu_*` | 稻述（蒋干） |
| `shijiHolderIndex` / `shijiSuit` / `shijiValue` | `zhoubuyi_shiji_*` | 识记（周不疑）虚拟锦囊三元组 |
| `tuxiMouGainIds` / `tuxiMouDiscardCount` | `zhangliao_mou_tuxi_*` | 突袭（谋）与界版分开 |
| `tuxiJieSkipAction` | `zhangliao_jie_tuxi_skipAction` | 突袭（界） |
| `fendiMax` | `zhujun_shan_fendi_max` | 分地（朱儁·山） |
| `xuanqiuCtx` | `fuhuanghou_xuanqiu_resumeCtx` | 旋丘续跑快照 |
| `zhenlieDeclined` | `wangyi_zhenlie_declined` | 贞烈（王异，界版共用同一键） |

这一批又踩到「同名字段在 `GeneralInstance` 上」：`dinganDrewIndices` 与 `silunRemaining` 两处
`tsc` 报 `Property does not exist`，必须连 `shared/src/types/general.ts` 一起改（见下「两个坑」）。

同批判定为**不该按武将前缀**、留在基线的：`shefu*`（8 个，三个设伏共用 `shefu.ts`）、
`jinjin*`（3 个，`promptVirtualTrickTargets` 的 `kind: 'jinjin'` 公共询问形状）、
`fubingName` / `fubingCount`（同在 `shefu.ts`，属设伏族的「伏兵」子询问）、
`virtualTrickNoSelf`、`discardedCardId`、`firstOwnerIndex`、`declinedIntervenors`（响应链公共语义）。

**批量收口（335 个，128 个文件）**：基线从 613 降到 **278**，前缀化 215 → 550。
前两批靠「字段只出现在一个文件 / 只被一处写」，这批剩下的都是跨 2–3 个文件的，改用**两条互证的机械判据**，
不靠读名字猜归属：

1. 取该字段每个写入点的前 50 行，只保留其中**唯一**出现的技能 id（从 `generals.ts` 的 1625 个真 id 里匹配，
   `baseOf` 把 `_jie_` / `_jing_` / `_mou_` / `_sp_` 变体归到基 id）；
2. 「字段名首词」要与该 id 的片段互证（`anxuReceiverIndex` ↔ `bulianshi_anxu`）。

两条都满足才出候选，任一不满足就留空待人工判断——这条纪律来自用户明确的「不接受按名字猜归属」。
产物 `.batch/p2-attr-map.json`（335 条旧→新），全仓替换 `src` / `checks` / `shared/src`。

为什么必须用写入点而不是读取点：一个公共字段（`attackCard`）会被几十个技能读，写入点却只有出牌流程一处；
按读取点取邻域 id 会把它错判给「最后一个读它的武将」。这也是剩下 278 个迟迟不能继续的原因——
它们多是响应链公共语义（`attackerIndex`、`allowEquip`、`attackCardId` 这类），要先扩白名单再谈前缀化。

## 两个坑

- **同名字段可能在别的类型上**：`shared/src/types/general.ts` 里的 `GeneralInstance` 有一批与
  `PendingContext` 同名的字段（`bixin*`、`chengqi*`、`qizhi*`、`shiyu*` 等）。只改引擎侧会报
  `Property does not exist`。这类字段已经集中处理过一轮：**要改就连 `shared` 一起改**；
  做不到就留在基线里，不要只改一半。判别方法：先看客户端有没有 `general.x` / `state.x` 与 `ctx.x` 同时出现。
- **改字段会作废旧存档**：`local-dispatch.ts` 的断点续局把整局 `state`（含 `pending.context` 与
  `GeneralInstance` 上的私有字段）写进 `localStorage`。批量改名后旧存档里的键读不出来，
  `chengqiX` 这种「读不到就当 0」的字段会静默改变结算。所以每轮批量改名要同步 bump
  `RESUME_VERSION`（当前 23），让版本校验把旧存档直接丢弃。
- **归属 ≠ 出现位置**：一个字段出现在某个武将包里，不代表它归该武将 ——
  `bixinCardIds` 写在 `zhongyan-zu-skills.ts`，实际载体却是 `general`。
  改名前的判据要看读取的前缀是 `ctx.` 还是 `general.`。

## 相关文档

- [arch-trigger-model.md](arch-trigger-model.md) — 五种挂法与响应链的阶段划分（字段在哪个阶段被写）
- [arch-overview.md](arch-overview.md) — `game-actions/` 各模块职责，字段读写方分布在这些模块
- [../log/2026-12-08-onboarding-review.md](../log/2026-12-08-onboarding-review.md) — 评审里「908 个上下文字段」的来源与九项方案
- [../log/2026-12-09-index-wiring.md](../log/2026-12-09-index-wiring.md) — P2-② 的实施记录（改名映射、基线与断言）
- [../log/2026-12-10-context-shared.md](../log/2026-12-10-context-shared.md) — 白名单的边界、分组数字与剩余 200 的下一步
