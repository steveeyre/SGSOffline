# 体检后实施记录（2026-12-05 起）

> 来源：原 `doc-engine-review-2026-12-05.md` 的 §6–§26，16 个「已落地」批次。
> 体检结论见 [2026-12-05-engine-review.md](./2026-12-05-engine-review.md)。
> 这里是时间流水：允许记录当时的片数、行号与结论，新批次继续往后追加。

## 6. P1 第一批（已落地，2026-12-05）

台账条目 `F-108`，改动 `local-ai.ts` + `ai-respond-branches.ts`，断言在 `_checks-ai.ts`。

- **补上 3 个主动技报价**：探锋（族陆景）、奋剑（族陈泰）、颂词（陈琳）。三者原来 AI 侧零引用，引擎侧实现齐全，属于"玩家能点、AI 不会用"。
- **27 条的分层**：2 条其实已有覆盖（势孙綝逆固、界关羽义绝走的是带后缀的 id）；5 条是觉醒技（德彰/潜心/渡江/昭讨/龙烬，条件触发、无选项，不需要报价）；本批补 3 条；**还剩 17 条主动技待补**。
- **验证**：`npm run check` 76 项全绿（224.8s）；`check:selfplay:fast` 20 局 0 失败 0 rejected。

下一批建议顺序（按收益/成本）：阳球扫奸、SP曹仁伪溃（都要补一个"看敌方手牌选牌"的 AI 分支，价值高）→ 族陈泰已完成 → 鲁芝清忠、董允秉正（阶段边界的"确认 + 选项"型）→ 族陆康孤城、陈登周旋（多段询问）→ 剩余低收益项（裴秀爵制、牵招威抚、桓阶谏立等）最后统一按语义兜底处理。

第二批同时要做的：`SKILL_SCORE` 覆盖率（119/746）与 13 个变体对账，二者都建议先补"审计口径"再动数值——盘点脚本的 `testRefs` 恒为 0（`checks/` 不在扫描范围），先把这个维度修好，否则补了分也看不出哪些技能仍然没有断言。

## 7. P1 第二批（已落地，2026-12-05）

台账条目 `F-113` `F-114` `F-115`。本批原计划只补阳球【扫奸】与 SP曹仁【伪溃】两条报价，落到代码时带出两个既有缺陷，一并修了——它们都属「自对弈拒绝率」这一口径，不修就过不了 `check:selfplay:fast`。

- **两条报价 + 两个选牌分支**（F-114）：扫奸挑手牌最多的敌人，伪溃要求体力 ≥2 且本回合未发动、目标残血优先。关键不在报价，而在后续询问——`yangqiu_saojian_pick` / `caoren_weikui_pick` 的候选牌在**别人手里**，`respondSkillPickCard` 的通用池只从自己手牌里过滤，交集为空就 `decline`；只补报价会变成「发完技能、弃 0 张」。扫奸的指定位置还跟弃牌量挂钩：引擎从 `hand[0]` 依次弃到指定那张（封顶 5），所以 AI 取候选第 `min(4, len-1)` 张，越末位弃得越多。
- **「出牌阶段限一次」的额度从不随阶段重置**（F-113）：`saojianUsed` 全仓只有写入没有清除点，阳球整局只能发一次扫奸；佐练的计数器只在回合开始清零，额外出牌阶段（殿军/贵相/观微）拿不到第二次。两处都收口到 `beginActionPhase`，删掉回合开始那份重复归属。
- **捷思硬报 3 字被引擎拒**（F-115）：`jsWant` 只判 4 与 2、兜底写死 3，牌堆里没有 3 字牌名时报价必被拒（自对弈 seed 1011，2 次 rejects 击穿预算）。改成在 1~5 里取第一个牌堆真实存在的字数，都不存在就不报价。

验证：`npx tsc -b` 通过；`_checks-ai.ts`（11 条新断言）与 `_checks-skills-4b.ts`（8 条新断言）全通过；`npm run check` 76 项全通过（252.9s）；`check:selfplay:fast` 20 局 0 失败 **0 rejected**；`check:regression` 通过；台账 115 条编号唯一递增。三个修复都做了「去掉修复行 → 对应断言必 FAIL」的探针确认。

**P1 剩余 15 条主动技**：鲁芝清忠、董允秉正（阶段边界的「确认 + 选项」型）→ 族陆康孤城、陈登周旋（多段询问）→ 裴秀爵制、牵招威抚、桓阶谏立等低收益项。每批仍按「一条根因一条断言」走，并先确认该技能的后续询问是「自己选牌」还是「替别人选牌」——本批两个坑都出在后者。

## 8. P1 第三批（已落地，2026-12-05）

台账条目 `F-117` `F-118` 写在根目录 `CHANGELOG.md` 的「问题修复台账」；`npm run check` 现为 75 片。

- **清忠（鲁芝）**（F-117）：这个技能没有「报价」，它是出牌阶段开始时弹一次 `SKILL_ACTIVATE_CONFIRM`，AI 的默认动作是 `decline`——拿到鲁芝等于少一个技能。补的判定：自己是（并列）手牌最少时确认（换不出去，白摸两张），或者手牌最少的是队友时确认（等于送牌）；最少的是敌人且自己手牌富余时放弃。阶段末真到「并列最少、要选人」时，通用兜底会按座位序挑第一个敌人，等于主动把手牌喂给对面，所以另加了 `respondChooseTarget` 分支：优先队友，只能选敌人时挑血最少的。
- **秉正（董允）**（F-117）：连报价都没有，二选一由 `safeSkillFallback` 取「选项顺序第一项」（固定 `discard`），既不看敌友也不看该往哪边推。补了 offer（优先「手牌与体力差 1」的队友，其次「手牌比体力多 1」的敌人）与选项规则（己方缺牌选摸、否则选弃），两种方向都把手牌数推向体力值，好触发董允自己那张白摸。
- **顺带记一条未改动的不一致**（F-118）：秉正文本写「出牌阶段结束时」，引擎却把它注册成出牌阶段内随时可用的主动技。改它会牵动阶段末的三段询问链，留给作者定口径（改实现或改文本）。
- **断言**：`_checks-ai.ts` 新增 12 条。清忠锁了「确认判定」「真的摸两张并挂上 `qingzhongActive`」「并列最少时选队友」；秉正锁了「进候选 → 能执行 → 弹二选一 → 选弃把队友推回体力值且自己摸一张 → 给牌询问被消化 → 无人可选不报价」。

验证：`npx tsc -b` 通过；`_checks-ai.ts` 全通过；`npm run check` 全部通过（75 项 / 250.0s）；`check:selfplay:fast` 20 局 0 失败 0 rejected；`check:regression` 见下。

> 并发说明：这一轮中途两次撞上另一路会话的落盘——14:21 的 `damage.ts` 重复导出（集智改造未收尾），以及 14:31 的台账迁移。前者等它自己收敛后重跑即绿；后者我按 `AGENTS.md` 新规则把本批条目写进 `CHANGELOG.md`，并核对了迁移后的 118 条编号唯一。

**P1 剩余 13 条主动技**：族陆康孤城、陈登周旋（多段询问）→ 裴秀爵制、牵招威抚、桓阶谏立等低收益项。下一批仍先问一句「这个技能的入口是 offer、confirm，还是 choose-target」——清忠/秉正这一批三个入口全占了。

## 9. P1 第四批（已落地，2026-12-05）

台账条目 `F-119` `F-120` `F-121` 写在根目录 `CHANGELOG.md` 的「问题修复台账」；`npm run check` 仍为 75 片。

本批和前两批不同：AI 侧依然是「零参与」，但两条技能下面各压着一个引擎 bug，而且两个 bug 是同一个根因——**阶段作用域字段只写了一半**。

- **探锋、孤城的「出牌阶段限一次」根本没生效**（F-119）：两个守卫都读 `tanfengPhaseKey` / `guchengPhaseKey` 去比 `currentPhaseKey(state)`，但全仓只有读、没有写，标记恒为 `undefined`。结果是同一出牌阶段可以把探锋的【杀】和孤城的拼点一直点下去。修法就是在入口问目标之前写一次标记；探针确认目标询问的结算不走这两个函数（`pindian` 的发起在别的通路），所以「先写」不会把正在生效的那一次挡住。
  - 这条也顺手把第一批的疏漏补上了：当时我只锁了「选目标询问被消化」，没锁「用过之后不能再点」，AI 侧那道 `tanfengPhaseKey !== currentPhaseKey(state)` 的门槛其实一直开着。
- **孤城的 X 会累积成整局拼点总数**（F-120）：`pindian.ts` 每次没赢都 `guchengCount + 1`，没有任何地方清零，于是第二轮、第三轮再发动时第一次拼点就是 X=4、X=5，白摸一大把；而「X 为 1」的弃牌＋【杀】不计次数只在整局第一次拼点出现。修法是在入口同处清零，`currentPhaseKey` 已带 `actionPhaseSerial`，不需要再往 `beginActionPhase` 里挂。
- **孤城 / 周旋的 AI 参与**（F-121）：三层都补了。孤城补报价（有手牌的敌人 + 手里有【杀】时分数更高）；`lukang_zu_gucheng_target` 补选目标（挑手牌最多的敌人，他更容易压着大点、也就更容易让我「没赢」）；拼点选牌补专门分支——通用策略是「取点数最大的」，孤城的奖励却全在**没赢**上，方向正好相反，改成按点数从小到大挑、同点数先弃不值钱的、【桃】尽量不拼。周旋补报价（成本取保留价值最低的非【桃】）与记录规则（手里还留着【杀】就记【闪】，本阶段自己就能逼出来；否则记【杀】；类别牌排后面）。

验证：`npx tsc -b` 通过；`_checks-ai.ts`（11 条新断言）与 `_checks-skills-4b.ts`（12 条新断言）全通过；`npm run check` 全部通过（75 项 / 251.4s）；`check:selfplay:fast` 20 局 0 失败 0 rejected（hashAgg `5421519bee68b556`，与上批一致——固定种子 1000–1019 没覆盖这两个武将，hash 不变属预期）；`check:regression` 通过（退出码 0，日志 `.batch/regression-p1-4.log`）。F-119 / F-120 都做了「去掉写入行 → 5 条断言必 FAIL」的探针确认（`key=undefined`、`count=5` 原样保留）。

**P1 剩余 11 条主动技**：裴秀爵制、牵招威抚、桓阶谏立等。下一批建议先做一次**全仓 `*PhaseKey` / `*UsesPhase` / `*Used` 的写入-读取配对扫描**——本批暴露的「只读不写」只是抽样命中（探锋、孤城），同一类字段还有 11 个 `PhaseKey` 候选没逐条核对（多数是正常写法，但值得一次性排干净），比继续逐条补武将性价比高。

## 10. 阶段额度字段全仓体检（已落地，2026-12-05）

台账条目 `F-122` `F-123` `F-124`。这一轮不做新武将，专门把上一批指出的那类问题排干净：**字段声明了、守卫读了，但写入（或复位）漏在别处**。`tsc` 与既有断言都静默，只能靠读写配对扫。

工具：`client/scripts/audit/phase-marks.mjs`（`node scripts/audit/phase-marks.mjs`）。从 `shared/src/types` 取字段声明，扫 `client/src/engine` 的点访问，按写入形态分类，输出四段。

| 段 | 含义 | 修复前 | 修复后现状 |
|----|------|--------|-----------|
| A 只读未写 | 守卫恒不成立＝没有限制 | 探锋、孤城（上批已修） | 1 个误报（`liyuGainCount` 只以字面量写进 `pending.context`） |
| B 只有复位、没有置位 | 条件恒成立/恒不成立 | 罪论 `discardedCardThisTurn` | 0 |
| C 只加不减 | 计数跨阶段累积 | 孤城 `guchengCount`（上批已修） | 4 个，均为设计如此 |
| D 声明后从未引用 | 重构残留 | 6 个 | 6 个（未删，见下） |

**这一轮新找到并修掉的两条**：

- **戚乱（何太后）的 X 会累积成整局的死亡总数**（F-122）。`state.turnDeathCount` 与 `state.turnKillCounts` 只在 `dying.ts` 里累加，全仓没有复位点（顺带把 `state.turn*` 字段扫了一遍，除本该单调的 `turnSerial/turnPhase` 外只有这两个中招）。修在 `runTurnStart` 里，紧跟 `attackUsedThisTurn/slashUsedThisTurn` 之后。X 的公式是「本回合击杀×2 + 本回合死亡」，以前第二个回合起就开始掺上一回合的数。
- **罪论的「本回合未弃置过牌」恒成立**（F-123）。`discardedCardThisTurn` 每回合被复位两次，但从来没人置位，于是选项 2 白送，X 至少 +1。修在弃牌原语 `discardCardsOf`（17 个调用点，正文与弃牌阶段都走它），只标记弃置者本人。**残差记在这里**：少数技能成本直接 `removeCardFromHandOrEquip` + `state.discard.push`，不经该原语，因此那类弃置不会让选项 2 失效——属「弃置」原语不统一的遗留，不是本轮引入的。

**C 段的 4 个是正常写法**，写在这里免得下一轮重复怀疑：`zhangyuGainedCount`（相谶获得的技能数，`zhangyuGainedSkills` 本身封顶 3，文本没写作用域）、`anranCount`（岸然的 X＝发动次数，文本同样没写作用域、封顶 4）、`shiyuUsedCount`（与 `shiyuUsedRound` 配对做「每轮」）、`skillUses`（战斗统计，另有减项）。

**D 段的 6 个死声明**：`zhongjiUses`、`dongxuPhaseKey`、`zhengbinPhaseKey`、`xianzhuPhaseKey`、`daqiaoMouGuoseUses`、`jianliUses`。逐条核过对应技能的实际额度：先著用 `xianzhuCategories` 做「每类型限一次」、整兵用 `zhengbinCount` 做「限三次」、国色与谏立用 `skillsUsedThisTurn` 计数，都没有破洞。所以这 6 个只是重构/改名后的残留，删不删不影响行为——按「结构改动与行为改动分开提交」的规矩，留到一次单独的类型清理。

验证：`tsc -b` 通过；`_checks-skills-4b.ts` 新增 4 条断言全绿；`npm run check` 75 项全通过（174.6s，比上轮快，因为前半批分片刚热过）；`check:selfplay:fast` 20 局 0 失败 0 rejected（hashAgg 仍 `5421519bee68b556`——戚乱、罪论不在固定种子阵容里，符合预期）；`check:regression` 通过。两处修复都做了「删掉写入行 → 对应断言必 FAIL」的探针（`deaths=9 kills=[4,…]`、`zuilunMet=["本回合未弃置过牌"]`）。

**下一步**：P1 剩 11 条武将（裴秀爵制、牵招威抚、桓阶谏立…）。这轮之后，「额度类字段」这条线可以认为收口了——再遇到同类症状，先跑 `scripts/audit/phase-marks.mjs` 而不是逐个 grep。

## 11. P1 第五批（已落地，2026-12-05）

台账条目 `F-128` `F-129` `F-130`。先把「AI 零引用的主动技」清单重建了一次，再挑了两条**逻辑完全实现、只差 AI 入口**的落地。

### 清单要按基础 id 复核，字面扫描会误报

按 `^ {16}id:` 锚定技能对象（武将对象是 8 空格缩进，上一版把武将 id 混进了清单）后得到 176 条主动技，剔除 `generals.ts` 自身与 AI 文件，再按 `skillBaseId`（只归一 `_jie_` / `_jing_`）回查一遍，结论是：

- **一条技能不等于一个 id**。界华佗【青囊】走经典 `huatuo_qingnang` 的 handler 与 `local-ai.ts:1401` 的报价；界姜维【挑衅】、界陈宫【明策】分别挂在 `jiangwei_tiaoxin` / `chengong_mingce` 上且 AI 已有分支。字面扫 `_jie_` id 会把它们记成「无实现」，实际是完整可用的。
- **真正缺 AI 的是 8 条**：密诏（刘协）、爵制（裴秀）、极略（神司马懿）、威抚（牵招）、定州（界鲁肃）、佐练（蔡瑁）、谏立（桓阶）、募讨（鲍信）。本批清掉 2 条，剩 6 条。

### 本批两条

- **国色（谋大乔）**（F-128）：出牌阶段两次，`ai-*.ts` 零引用，整局空转。补两个报价——「拆乐」（自己/队友判定区的【乐不思蜀】）是**零成本还摸一张**，给最高优先级；「放乐」拿最便宜的牌换一次判定干扰，只在手牌 ≥ 3 时发。注意 `skillBaseId` 不归一 `_mou_`，谋版与界版互不匹配，所以既有界大乔分支不会误接管。
- **荐言（界徐庶）**（F-129）：这是潜心觉醒后的**衍生技**（`grantedSkills`），觉醒后五种 kind 全被兜底放弃。补了报价 + `xushu_jianyan_kind` 的选项分支 + 获得者分支。口径上按「牌堆第一张符合条件的牌」估值——引擎就是 `state.deck.find`，所以按类别平均价值挑会为了「基本牌好」去拿一张实际是【闪】的牌。

### 剩 6 条的性质（一次更正）

先纠正上一版的两句话：

- **威抚不是引擎缺口**。`slashMaxTargets` 里已有分支：判定牌类别相同的下一张牌目标数上限 +1，`card-use.ts` 同时给 `card.noRange`。它缺的是 AI，而且缺的不只是报价——AI 的出杀候选只挑一个目标（`targetIndices: [slashTarget.index]`），也不看「无距离」。单加报价等于净亏一张，得**先做 AI 的多目标/无距离出杀规划**。
- **定州只算对了一半**：只发交牌询问，`SKILL_GIVE_CARDS` 里没有该 skillId 的后续分支，「获得其场上的所有牌」没有结算。这条已修，见 §12。
- **武将归属也记错了一处**：`lusu_jing_dingzhou` 挂在 `lusu_shen`（神鲁肃）的技能表里，不是界鲁肃。

剩下的极略、佐练、谏立、募讨都涉及二次确认或复合结算，需要先定口径（同 F-118 的处理方式）。爵制、密诏属于「净亏牌」，建议保持不报价。

验证：`tsc -b` 通过；`_checks-ai.ts` 新增 11 条断言全绿（临时在两处 `knowsSkill(...)` 前加 `false &&`，这 11 条全部 FAIL，可作修复前证据）；`npm run check` 75 项全通过（266.0s）；`check:selfplay:fast` 20 局 0 失败 0 rejected（hashAgg 由 `5421519bee68b556` 变为 `5257e17f4e205a6e`，因为国色/荐言的报价改变了决策路径，属预期）；`check:regression` 通过。

## 12. P1 第六批：定州的后半段（已落地，2026-12-05）

台账条目 `F-131`。按 §11 的排期，先把「定州只结算一半」补完——这也是上一批唯一一条既是引擎缺口、又在 AI 侧空转的技能。

### 改了什么

- **引擎**：`SKILL_GIVE_CARDS` 结算里新增 `lusu_jing_dingzhou` 分支——交牌日志之后，逐个装备槽 `clearEquipSlot`（顺带 `triggerXiaoji` / `checkTuntian`），再把目标判定区的牌整段 `splice(0)`，合并 push 进发动者手牌。按「获得」进手牌，不用 `applyFieldMove`（那是移动到自己的装备区）。
- **AI**：挑「场上牌最值钱」的敌人（武器/防具 +10、±1 马 +5、判定区每张 +8），要求手牌数 > X（留着底牌），付出牌均价超过 78 时按差额扣分，≥58 才报价。

### 验证

- 两个分片都「检查全部通过」：`_checks-skills-4b.ts` 两条（X=2 的询问、交牌后武器与判定区【乐不思蜀】进手牌且目标场上清空）+ `_checks-ai.ts` 三条（进入候选、可执行并弹询问、AI 交牌后拿到武器与防具）。
- `tsc -b` 通过；`npm run check` 75 项全通过（314.1s）；`check:selfplay:fast` 20 局 0 失败 0 rejected。

### 过程中被另一会话的重构打断过一次

跑「修复前必失败」探针时主树突然编译不过：另一会话把 `resolveNegateWindow` / `resolveXiantuCost` / `GOUDE_KINGDOM` / `applyShize` 抽到**新建但未纳入版本控制**的 `game-actions/skill-core.ts`，新文件没有 `export`，`index.ts` 仍按旧方式 import 与 re-export；另有一处 `equippedCount` 应为 `equipCountOf`。这不是本批改出来的，也没有擅自修他人的半成品——等了约几分钟对方补完，`tsc` 恢复 0 后再跑的验证。

**下一步**：威抚要先做 AI 的多目标/无距离出杀规划（单加报价是净亏一张）；然后极略 / 佐练 / 谏立 / 募讨定口径。

## 13. P1 第七批：威抚与多目标【杀】（已落地，2026-12-05）

台账条目 `F-132`。这一批顺带更正了 §11 / `F-130` 的结论三：「威抚引擎是完整的」只对了一半。

### 一个被探针推翻的假设

按 §11 的判断，威抚缺的只是 AI 报价。探针一跑就否掉了：补上报价后威抚能发动、标记能落下，但下一张【杀】指定两名目标时 `slash run false`，日志停在威抚那几条，**连「使用【杀】」都没出现**。

原因是「无距离」写在了流程的后段：`card-use.ts` 给 `card.noRange` 的位置是**「指定目标后」**，而目标数与距离是在 `handleSlashUse` 里**先校验**的；`legal-actions.ts` 的 `cardUseInfo` 候选列表也只认呼枭。三处口径差一步，范围外的第二个目标在候选层就被判不可用、在结算层被距离循环拒掉。

### 改了什么

- **AI 的多目标出杀**：`slashMaxTargets ≥ 2` 时补一名 `secondFoe`，范围外的敌人也进候选（靠威抚的无距离才够得到），第二目标的期望伤害计入收益，`offer('slash', …)` 传两名目标。
- **威抚报价**：手牌 ≥3 且有【杀】、本回合还没有同类别标记时才报价；代价取一张非【桃】的低价值牌；够不到任何人时加分（这时无距离是唯一能打开局面的手段）。标记口径与消费方一致（同一 `turnSerial` 且类别非空），避免连发两次覆盖判定类别。
- **引擎两处放行**：`card-play.ts` 的距离循环、`legal-actions.ts` 的【杀】候选列表，都按「同回合 + 同类别 + 是【杀】类牌」承认威抚的无距离。

### 验证

- `_checks-ai.ts` 6 条全过：报价入候选 / 可执行 / 标记落库；有标记时一杀打两名且其中一名原本在范围外（看「问了几个闪」）；无标记时只打一名（护栏）；短兵的额外目标只取距离1以内（额外目标要按「+1」的来源分别约束）。
- `tsc -b` 通过；`npm run check` 75 项全通过（186.2s）；`check:selfplay:fast` 20 局 0 失败 0 rejected（hashAgg `2d36b1aaae503514`）；`check:regression` 退出码 0。

### 推论（写进排期）

多目标出杀是通用能力，不只服务威抚：方天画戟、疠火、天义、誓仇、短兵这些「目标数上限 +1」的技能此前同样拿不到第二个目标——AI 一律单目标出杀，等于把这些技能的加目标收益全部浪费。这一批之后它们共用同一条路径。

**下一步**：极略 / 佐练 / 谏立 / 募讨需要先定口径（二次确认与复合结算）；爵制、密诏属净亏牌，建议保持不报价，等作者确认是否改成条件式。

## 14. P1 第八批：极略的复查（已落地，2026-12-05）

台账条目 `F-134`。这一批先纠正清单口径，再补上真正缺的那一项。

### 清单口径第三次修正

`F-130` 按单个技能 id 扫描，把「极略」判成白板。但极略是拜印觉醒后挂到 `acquiredSkills` 上的**衍生技**，真正干活的是五个子技能 id。逐条复核：制衡有报价（`local-ai.ts:1417`）、集智 3 处、放逐 2 处、完杀是锁定技（无需 AI 决策），**只有鬼才缺失**。

所以「极略白板」不成立，缺的是「鬼才」这一项。

### 改了什么

`turn-judge-phase.ts:403` 早就承认「有“忍”且手里有牌」的神司马懿可以介入判定，但 `ai-respond-branches.ts` 的改判分支只认 `simayi_guicai` / `simayi_jing_guicai`。补上 `isShenGuicai`（带「忍 > 0」门槛）并并入 `isGuicai`；取牌池本来就只取手牌，与引擎「极略·鬼才只能用手牌」一致，扣“忍”在引擎侧（`respond-simple.ts:659`）。

### 验证

- 断言 1 条：带 `JUDGE_INTERVENE`（盟友的【乐不思蜀】判到♠7、神司马懿手里有♥9【闪】、忍=1）时 `chosen=judge_intervene:card`，且忍从 1 归 0。把 `isShenGuicai` 摘掉后同一条断言 FAIL（`chosen=judge_intervene:decline`），已还原。
- `_checks-ai.ts` 全片通过；`tsc -b` 通过；`npm run check` 75 项全通过；`check:selfplay:fast` 20 局 0 失败 0 rejected；`check:regression` 退出码 0。

### 剩下三条要作者定口径

- **佐练（蔡瑁）**：把至多体力值数名角色的随机一张手牌换成牌堆/弃牌堆里的【火杀】。数量不变，等于「用对手一张随机牌换给他一张攻击牌」，正负都在小数点后——AI 该不该报、报多少，请作者定。
- **谏立（桓阶）**：交至多两张给一名角色、令其可以使用一张手牌；若其未造成伤害则自己吃 1 点。风险明确、收益看队友手牌，属条件式报价。
- **募讨（鲍信）**：选一名角色，把其手牌里的【杀】依次随机发给下家起的每名角色，再对最后一人造成至多 2 点伤害。多段延迟结算，要先确认「AI 选谁」的偏好。
- **爵制（裴秀）、密诏（刘协）**：判定净亏牌，维持不报价。

## 15. 文档口径清扫 + 盘点脚本 testRefs（已落地，2026-12-05）

台账条目 `F-135`。这一轮不动引擎，只清「文档说的和实际不一致」以及挡住后续统计的工具盲区。

### 逐条改了什么

| 文档 | 处理 |
| --- | --- |
| `docs/design/arch-overview.md` | 头部改「最后更新 2026-12-05」并写明核对口径（377 将 / 746 技能 / 75 片）；乱斗版 252→323；`options.ts` 68 条→59 条（并注明「其余仍在 index.ts」）；删掉不存在的 `docs/skill-implementation-plan.md` 引用；目录树补 `fx/`、`pages/game/`，模式补 Roguelike；模块表补 `ai-teach` / `teach-store` / `general-tags` / `tag-score` / `general-metrics` |
| `README.md` | 「3 个单机玩法」→ 四个（补肉鸽）；模式表加肉鸽一行；原画 268→347 张；`modes/` 目录说明补 Roguelike；check 注释改成四套 |
| `docs/log/2026-12-03-ui-polish.md` | 加口径提示：各节「全部 N 项通过」是当时快照，当前 75 片。历史验证记录不篡改 |
| `docs/design/test-selfplay.md` | 头部加口径提示：文中 248 将是当时快照，当前 323，重跑用 `selfplay:pair:calib` / `check:swing` |
| `docs/design/data-general-calibration.md` | 参数表补齐 `--max-steps`、`--out`、`--patch`、`--tags`、`--reuse`，`--lineup-seed` 写明默认同 `--from` |
| `docs/reports/position-scores.md` | 去掉头部 3 行 npm banner，保留「生成命令」 |
| `docs/design/AI决策链路/01..03` + `AI决策全链路与缺陷分析.md` | 每篇标题下加口径头：行号是 HEAD `1f268aa` 快照、已漂移（`aiPlayOne` 895→990、`aiAct` 3939→5042），定位按函数名；`docs/武将定位校验/` 已不存在，等价材料指到 `data-position-score.md` 与 `武将标签/generals-tags.xlsx`。另在 D-06【御策】补「2026-12-05 复核：缺陷仍在，只有记账没有分支」 |
| `docs/reports/audit/*` | 随盘点脚本重跑重新生成 |

### 盘点脚本的 testRefs

`skills-inventory.mjs` 原来只扫 `src/engine` + `src/modes`，`isTestFile` 又按文件名 `_` 前缀判断——engine 里没有 `_` 开头文件，746 个技能的 `testRefs` 恒为 0。

改法：扫描根加入 `checks/`，测试判定改成「路径以 `checks/` 开头 或 文件名命中旧规则」。重跑结果：

- 技能 746：有实现引用 744、有测试引用 **516**、有 AI 引用 603；
- `zeroImpl=2`、`baseOnly=10`、`normalizationGaps=0`、`noAi=143`（含被动技，与非「可主动决定」清单不是同一口径）。

这一维打通之后，`SKILL_SCORE` 覆盖率与 13 个变体对账才有可核对的底表。

## 16. SKILL_SCORE 覆盖：乱斗池非被动技从 37% 到 100%（已落地，2026-12-05）

台账条目 `F-137`。上一节的底表刚打通，这一批就先把 `SKILL_SCORE` 的缺口补上——它是选将唯一读的强度来源，落默认分等于「这武将没技能」。

### 探针

| 口径 | 修复前 | 修复后 |
| --- | --- | --- |
| 乱斗池技能 id（含 `grantedSkills`） | 678 | 678 |
| 直接命中表内条目 | 250（36.9%） | 440 |
| 靠 `skillBaseId` 继承命中 | 0（代码没这条路径） | 36 |
| 仍落默认 6 分 | 392（主动 87 / 限定 21 / 觉醒 7 / 锁定 75 / 被动 202） | 202（全是被动技） |
| 表内死键 | 2（`xujing_yuxu`、`xujing_shijian`，许靖技能已改名） | 0 |

### 改法

1. `local-ai.ts` 新增 `DEFAULT_SKILL_SCORE = 6` 与 `skillScoreOf(id)`：显式登记 → 用 `skillBaseId` 继承界/竞形态的基技能分 → 6。界关羽以前拿 6 分、关羽本体 16 分，现在是 16 分。
2. 补表 190 条：主动/限定/觉醒 115 条（8–18 分），锁定技 75 条（6–18 分）。档位沿用表内旧口径（8 弱 / 10–12 中 / 14–16 强 / 18–24 顶），每条都按「净牌差 / 刀数 / 团队性」分组写注释；锁定技的 6 分只给纯负面（中流、寸目、止息、崩坏等）。表从 325 条到 513 条。
3. `ai-draft.ts` 的 `scoreGeneral` 改走 `skillScoreOf`；前锋位 `FLANK_SKILL_SCORE` 同样加基继承。
4. 删两条死键。

### 断言与验证

- `_checks-ai.ts` 新增「[技能权重覆盖]」4 条：乱斗池非被动技无缺口（0/476）、表内无死键、未登记的被动技落默认分、界形态继承基分。
- 「继承」那条做了修复前必失败探针：把 `skillScoreOf` 的继承行摘掉后该断言 FAIL（输出 `6`），还原后通过。
- `tsc -b` 通过；`npm run check` 76/76（222.8s）；`check:selfplay:fast` 20 局 failures=0 / rejected=0，`hashAgg` `2d36b1aaae503514 → 7a59f139033820d2`、warmWins 12→9（选将变了，属预期漂移）。
- 受影响：139 名乱斗武将的 `base`，单将最高 +22（`caomao_sp`、`wangyun_zu`、`liyan`、`duyu`）。

### 还没碰的

- 202 个被动技仍落默认 6 分（被动技按类型分档，不逐条定价）——见 §17。
- `COMMANDER_FIT` / `PRESSURE_COMMANDERS` / `SUPPORT_COMMANDERS` 的覆盖率仍不足，且 `scoreGeneralForRole` 依旧没有调用点（D-03 的另一半）——见 §17。

## 17. 被动技评分补齐 + 主帅先验接进布阵（已落地，2026-12-05）

台账条目 `F-138`。§16 把非被动技补到 100% 之后还剩两处：202 个被动技全落默认 6 分；`COMMANDER_FIT` 那套「主帅/前锋先验」依旧没有任何调用点。

### 一、202 个被动技逐条定价

- 探针导出乱斗池 202 条被动技（`id / 武将 / 技能名 / 描述`），按「触发频率 × 单次收益」六档定价：6 只有纯负面或近乎无效（如 `caocao_jie_shuzhi`、`wuban_zu_muyin`），8/10/12 是常见档，14/16 给高频高收益（`ganning_shen_jieying`、`diaochan_sp_mihui`、`shenzhaoyun_longhun`、`lvboshe_qingjun`）。
- 表从 513 条增到 **715 条**；插入位置在锁定技 18 档之后，按档位分组带注释。
- 覆盖率：乱斗池 678 个技能 id（含 `grantedSkills`）**全部登记，678/678**，死键 0。

### 二、把主帅/前锋先验接进布阵（D-01 的另一半）

原来 `scoreGeneralForRole`（`COMMANDER_FIT` + `PRESSURE/SUPPORT_COMMANDERS` + 定位加减 + 前锋 `FLANK_SKILL_SCORE`）没有任何调用点，纯位置分 `positionScore` 只读 xlsx 标签分与七类定位，两层完全不交叉。

先量了一下「直接叠加」的代价：60 组随机三人阵，用 `rankDeployments` 对比「纯位置分」与「位置分 + 角色先验 × W」的主帅结果——

| 叠加方式 | 主帅变化的组数 |
| --- | --- |
| 原始先验 × 0.6 | 43/60 |
| × 0.35 | 33/60 |
| × 0.2 | 26/60 |
| × 0.1 | 19/60 |
| 归一化 `clamp(先验/4, ±6)` × 1 | 27/60 |
| 归一化 × 0.5 | 21/60 |
| **归一化 × 0.25（采用）** | **6/60** |

结论：这套先验的量级（±40）远大于位置总分的席位差，直接叠加会大面积重排布阵，等于用一张未校准表覆盖已按标签校准过的结果。所以改成只在近似并列时起作用：`deployRoleTerm = clamp(roleFitOf/4, ±6) × ROLE_FIT_WEIGHT(0.25)`，单项最大摆动 ±1.5 分。

- `ai-draft.ts`：`scoreGeneralForRole` 拆成 `roleFitOf`（只算适性增量）+ `scoreGeneralForRole`（整将分，保留给选将/让先口径）；新增 `ROLE_FIT_WEIGHT` 与 `deployRoleTerm`；`aiDraftRaw` 的 DEPLOY 回调改为 `positionScore(...).total + deployRoleTerm(def, position, aiFaction)`。
- `COMMANDER_FIT` 补 76 条，覆盖乱斗池全部「定位含 support / tank」的武将（`guojia_mou: 18`、`lusu_mou: 14` 到 `huaxiong_jie: 2`），表 71 → **147 条**，缺口 0。
- 顺手修 3 条死键：`wolong` / `lusu` / `taishici` 实际 id 是 `wolong_jie` / `lusu_jie` / `taishici_jie`，旧键永远命中不到（`roleFitOf` 接上后就是「静默 0 先验」）。

### 三、断言

- `_checks-ai-b.ts`「[技能权重覆盖]」四条改为含被动技口径：乱斗池技能全部登记（678/678）、无死键、未登记 id 落默认分、界形态继承基分。
- `_checks-ai-b.ts` 新增「[主帅角色先验]」五条：乱斗池主帅候选无缺口、适性表无死键、支援将主帅先验高于输出/控制将、前锋位先验与主帅位互补、折算后不超 ±1.5 分。
- `_checks-ai.ts` 新增两条布阵断言，用同一组三人（`zhanghe_xing / wuxian_zu / daqiao_mou`）：
  - 「布阵采纳角色先验（主帅换支援位）」→ 实际主帅是 `daqiao_mou`；
  - 「角色先验只做近似并列的取舍」→ 只用 `positionScore` 排名时主帅是 `zhanghe_xing`。
  两条一起才证明「先验进了回调，且不是空挂」。
- 修夹具：`唯一核心时先选` / `先选池不退让` 原来用 `dengai / fazheng_jie / xunyu / wolong_jie`，被动技补齐后四人分数差被压进 `CORE_GAP`，被判成 2 个并列核心（这本身是合理的让先，不是缺陷）；改用一强三弱的池 `dengai / zhangliao / wenpin / sunqian`，语义仍成立。

### 四、验证

- `tsc -b --pretty false` 通过；`npm run check` **77/77，235.8s**。
- `check:selfplay:fast`（种子 1000–1019）20 局 `failures=0 rejected=0`，`hashAgg=3dbb62b482d57e41`、warmWins=11（上一批是 `7a59f139033820d2` / 9）——布阵与选将都变了，属预期漂移。
- `check:regression` 6 个用例（3v3 暖/冷、pair 暖/冷、斗地主地主/农民）退出码 0，`mistakes` 十项全 0，见 `.batch/regression-rolefit.log`。

### 五、残留

- 权重 0.25 是「不重排布阵」的保守取值，没有胜率证据（`check:swing` 的补丁是决策规则 JSON，覆盖不到这类代码先验）；若要让它承担更多判断，需要先给一批评测样本。
- `PRESSURE_COMMANDERS` / `SUPPORT_COMMANDERS` 仍只覆盖少数武将（势力口味只在 6 分档上生效），未做全池补登。






## 18. P2 结构债第一批：蹈节的空 pending、死代码、爬塔检查（已落地，2026-12-05）

台账条目 `F-139`。这一轮把报告 §3 的 P2 前三项（4/5/6）清掉，第 7 项（单文件过大）只给方案不动手。

### 一、蹈节：结算函数在，但族荀彧没有结算入口

报告原来把 `xunyu_zu_daojie` 记成「零实现」，实际查下来是**半实现**：

- 触发在 `game-actions/card-play.ts:634 maybeDaojie`：按 `s.id.endsWith('_daojie')` 找技能，任何带该后缀的武将都会开 pending；
- 结算在 `game-actions/index.ts:503 xunyouZuDaojieOption`：读 `ctx.daojieCardId` / `ctx.daojieLockedSkillId`，二选一后把牌交给同族；
- 但 `game-actions/options.ts:1994-1998` 只登记了 `xunyou_zu` / `xuncai_zu` / `xunchen_zu` 三个 id。

后果：族荀彧用出第一张非伤害普通锦囊后，pending 会进队列但**没有 handler 消费**——界面/AI 怎么点都不结算。查的时候还确认了 `pending-context.ts` 的那两个 `daojie*` 键不是死字段（写入在 `card-play.ts:655`），所以 `_context-keys-check` 一直绿。

修法：把 `'xunyu_zu_daojie': xunyouZuDaojieOption` 加进选项表（同名同文本，共用一份实现），并在 `ai-skill-option.ts` 的蹈节分支加上同一个 id，避免 AI 走到通用兜底分支。

断言（`_checks-brawl13.ts`，新增 ⑩ 段与一条静态门禁）：

- 静态：`*_daojie` 的每个 id 都能在 `options.ts` 找到 `'<id>':` 键（修复前族荀彧那条会 FAIL）；
- 端到端：族荀彧打出【无中生有】→ 过无懈窗口 → 出现 `xunyu_zu_daojie` 询问；选项是 `loseHp,loseSkill`；`ctx.daojieCardId` 就是刚结算的牌；选失去体力后体力 −1、牌回到手里、pending 出队；同一回合第二张普通锦囊不再询问（每回合一次）。

### 二、死志：真的没实现，登记而不是硬补

`diaochan_sp_sizhi` 全仓只有 `generals.ts` 的定义和 `SKILL_SCORE` 的 10 分，没有触发器、没有选项处理。它要「准备阶段或受伤后摸两张并拼点，未赢则重复；回合结束阶段失去未赢次数点体力」，涉及拼点循环 + 跨阶段记忆，属于技能实现改动——按 AGENTS 的约定先不自己动手。

改法：新增 `client/scripts/audit/unimplemented-skills.json` 登记表，条目写清缺哪几段；`skills-inventory.mjs` 读它，在 findings 里分成「§1.5 只有 AI 引用、没有规则实现（未登记）」与「§1.6 已登记的未实现技能」。修复后 §1.5 未登记 0 条、§1.6 列出死志 1 条。

### 三、盘点口径：把「AI 认识」和「规则实现」分开

原来 `implRefs` 把 AI 文件里的引用也算实现，于是「只在 `SKILL_SCORE` 里有名字」的技能看起来像实现了——`xunyou_zu_daojie` 靠选项表 + 评分表拿到 `implRefs=3`，其实没有结算。现在 `refsFor` 多记一桶 `rulesRefs`（排除 `local-ai.ts` / `ai-*.ts`），`aiOnly = rulesRefs==0 && implRefs>0`，并新增 §1.5 清单。

这一条顺带解释了为什么报告当初只数出 2 个零实现：口径把它掩盖了。改完之后 `zeroImpl` 仍是 0，但「纯 AI 引用」从不可见变成显式 0 条（两条都已处理）。

### 四、死代码：ai-skill 的规则层

`decideSkill` / `SKILL_RULES` / `SKILL_RULE_BY_ID` / `rankSkillTargets` / `skillTarget` / `SkillTargets` 在 `src/` 里零调用，唯一消费者是 `_checks-ai-b.ts` 的「[技能决策]」段——测试在测一套生产不用的层，比没有更糟。

改法：删除这些导出与 `ai-policy` 的 import，`ai-skill.ts` 只留 `scoreSkillOption` + `decideUnregisteredSkill`（后者是生产入口）；检查段保留 4 条「未登记技能」语义断言，删掉 10 条只测死层的目标排序/强袭/势斩断言。`SkillDecision` 里恒为空的 `targets` 字段一起去掉。

`ai-upstream-tables.ts` 处理方式不同：生成器 `scripts/audit/upstream-ai-tables.mjs` 还在，数据本身是校准对照底表，删了会丢东西。改为新增 `_checks-upstream-tables.ts`（四表齐全 / 非空 / 取值 0–20 有限 / 射程 1–5 / 核心牌至少在一张价值表里），让它从「零引用」变成「被形状检查守卫的参考数据」，并在清单里注明「不接线」。

### 五、爬塔：补上规则检查

新增 `checks/modes/Roguelike/_checks-roguelike.ts`（33 条，登记进 `checks-manifest.json`），只测纯数据层：

- 地图：16 层、每层 1–3 个节点、固定层（1/9/14/15/16）单节点且类型固定、精英不早于第 6 层、营地/精英/宝箱不连续两层、每节点有入边、末层前无死路、连线只跨一层、同 seed 确定/不同 seed 不同、`nextNodes` 与出边一致、进度 0–1；
- 共用牌堆：52 张 / 四花色各 13 / id 唯一、加牌池 key 唯一且都能造牌、加牌 +1、删到 40 张后拒绝再删、升级保留花色点数换新 id、无该形态时拒绝；
- 难度与战法：D1–D6 修正单调、D6 封印、狂暴阈值 8→7 只在 5+、战法空表无改动、同名不叠加、多战法各落各字段、金币/价目合理；
- 旧档迁移：缺字段的旧档补齐后不崩、槽位上限于 1、旧地图节点补 `col`、狂暴阈值按难度重算。

战斗内结算没有新增覆盖，仍由 `_selfplay-roguelike.ts` 兜底——这条写进了文件头，避免被误读成"爬塔已有完整回归"。

### 六、验证与残留

- `tsc -b --pretty false` 通过；`npm run check` **79/79，233.8s**（从 77 片增到 79 片）。
- `check:selfplay:fast` 20 局 `failures=0 rejected=0`、`hashAgg=3dbb62b482d57e41`（与上一批一致：这 20 局没抽到族荀彧，蹈节修复不改其对局）。
- `check:regression` 6 个用例（3v3 暖/冷 1000/1001、pair 暖/冷 7000/7001、斗地主地主/农民 8000）`mistakes` 十项全 0，胜者与步数（307 / 229 / 162 / 172 / 45 / 135）和 F-138 那批逐项相同，无漂移；日志 `.batch/regression-p2.log`。
- 盘点脚本的输出目录已对齐到 `docs/reports/audit/`（脚本头注释写的是这里、`outDir` 常量却指向 `docs/audit`，造成两份快照并存）；`docs/audit/` 下本会话生成的三份副本已删。
- 残留：死志待作者确认后实现。`game-actions/index.ts` 的拆分已由并行重构完成（见 §19 与 P2 第 7 项），第二梯队（`respond.ts` 9510 / `local-ai.ts` 5414 / `ai-respond-branches.ts` 5248）未动。

## 19. P3 第一批：注释、标签表哈希、孤立脚本（2026-12-06）

### 一、`damage.ts` 的悬空注释

`damage.ts` 里 `confirmLingshuDamageGain` 之后挂着一整段：

```ts
/**
 * 濒死处理：从濒死者开始逆时针询问每个角色是否使用桃
 * 简化实现：自动检查所有角色手中的桃
 * TODO: 完整实现需要异步响应链
 */
```

这段注释下面**没有任何声明**——它原本描述的濒死链早搬到了 `dying.ts`（`enterDyingState` / `initDying`），停在原处只会让人以为濒死还是"自动检查桃"的简化版。整段删除，`damage.ts` 不再出现 `完整实现需要异步响应链` 字样。

纯注释改动，没有可断言的运行时行为；复现条件记在这里：`grep -n "完整实现需要异步响应链" src/engine/game-actions/damage.ts` 应返回 0 行。

### 二、标签表加源哈希

`general-tags.ts` 的 `TAG_SOURCE` 之前只有 `rows/slots`，没有任何"这是从哪份表、哪个版本生成的"信息，改了 xlsx 忘记重跑 `tags:gen` 时，生成物静默过期。

- 生成器 `scripts/gen-general-tags.mjs` 读表时顺带算 `sha256(readFileSync(xlsxPath))`，写进 `TAG_SOURCE.xlsxSha256`（放哈希而不是时间戳，重生成不会因为日期变动产生无意义 diff）。
- `checks/engine/_position-check.ts` 新增断言：现算 `docs/武将标签/generals-tags.xlsx` 的 sha256，与生成物里的值比对。

探针：把 `TAG_SOURCE.xlsxSha256` 改成 `ffff…` 后该条立即 FAIL（`FAIL 标签表哈希 = 源 xlsx 当前哈希`），复原后通过——断言确实咬得住。

### 三、孤立脚本

- `checks/engine/_probe-pairdet{2,4,5,6}-tmp.ts`：并发重构里已经删掉，目录里查不到。
- `checks/_probe-claims.ts`：一次性探针（固定 bug 档配置扫种子，把"声称能杀却没杀"的决策写成 JSON），结论已经进了台账，本轮删除；要复查历史版本可从 git 取回。
- `checks/engine/_value-calibrate.ts`：不是垃圾——它是价值先验权重的离线校准流程（train/holdout 切分、logistic 拟合、只在 holdout 明显更优时才建议改权重）。保留并加 `npm run calibrate:value`（`node scripts/run-engine-checks.mjs checks/engine/_value-calibrate.ts --games 12`），从"无调用方"变成有明确入口。

### 四、并行重构的核对

本轮开始时 `game-actions/index.ts` 还是 30037 行；核对时已经是 2343 行，同目录拆出 70 多个按主题命名的文件（`card-play.ts` 5851、`skill-asks.ts` 5049、`respond.ts` 9510、`damage.ts` 2642、各武将 `*-skills.ts` 等）。这活不是本轮做的，但结论要写清楚：**P2 第 7 项已落地**，`tsc -b` 与 `npm run check` 在拆分后的树上都是绿的。

### 五、验证

- `tsc -b --pretty false` 通过；`npm run check` **80/80，187.1s**（并行重构新增了一片，从 79 增到 80）。
- `_position-check.ts` 单跑通过，含新断言「标签表哈希 = 源 xlsx 当前哈希」。
- `check:selfplay` / `check:regression` 本轮未重跑：改动只涉及注释、生成元数据与脚本入口，不碰对局逻辑。

## 20. respond.ts 拆出 123 个确认类结算函数（2026-12-06）

### 一、切法

`game-actions/respond.ts` 9510 行里，自变量最大的一块是 123 个 `function confirmCase*`：它们是 `handleSkillActivateConfirm` 里那个巨型 `switch` 的各分支实现，入参统一是 `ConfirmCaseArgs`（state / targetGeneral / pending / data / ctx / action / name）。

这些函数跟 `switch` 交错分布在 644–4129 行之间（不是连续一段），所以按「以 `function confirmCase` 开头、以第一个顶格 `}` 结尾」切块，整块搬到新文件 `respond-confirm-cases.ts`：

- 新文件：文件头 + 原 `respond.ts` 的 import 段（1–169 行）+ 28 个共享助手的 import + 123 个函数（加了 `export`）；
- `respond.ts`：删掉这 2402 行，`switch`、`handleSkillActivateConfirm`、以及其余响应链逻辑原地不动；顶部加一条 `import { …123 } from './respond-confirm-cases'`。

### 二、那 28 个共享符号

统计方式是「先把 123 个函数体拼起来，再拿 `respond.ts` 里 222 个顶层声明逐个做词边界匹配」，命中 28 个：`startHongju` / `resolveTuntian` / `tryFreeUse` / `discardRandomHandCardOf` / `resolveSkillOption` / `resolveMoukui` / `ConfirmCaseArgs` / `settleZhuiyi` / `MOUYI_OPTIONS` / `applyFenweiNegate` / `applyFenweiAllFriends` / `pushTianxiangChoose` / `resumeAfterJieXuanhuo` / `resolveJiandjiangTarget` / `handleSkillActivateConfirm` / `resumeMituPindian` / `pushQianliuArrange` / `calcKillDamage` / `resolveQiangshiView` / `flipGeneral` / `drawToHandSize` / `pileCount` / `useVirtualDuel` / `qiaobianPhaseLabel` / `autoMoveEquip` / `applyJieming` / `resolveYonglueAttack` / `triggerKudu`。

它们从 `respond.ts` 导出、由新文件导入，于是两文件互相 import——这是纯函数级循环引用：两边顶层都只有声明，没有立即执行的调用；`MOUYI_OPTIONS` 这类常量只在函数调用时才被读。`tsc -b` 与全量检查都过，说明循环没有踩到 TDZ。

### 三、验证

- 行数：`respond.ts` 9510 → **7012**，`respond-confirm-cases.ts` **2733**。
- `tsc -b --pretty false`：`src/engine/game-actions` 下 0 错误。
- `npm run check` **80/80**（拆分当场 225.1s；收尾时并行会话合入 6 条修复后复跑 80/80 / 230.0s）。
- 行为等价做了 A/B：同一棵树上「有拆分 / 临时还原」各跑 20 局 `--fast`，两次 `games=20 warmWins=11 coolWins=9 failures=0 maxSteps=461 rejected=0 hashAgg=33e6fa0eef0aa4fb` 完全一致。注意这个 hash 与 F-139 记录的 `3dbb62b482d57e41` 不同，原因是并行会话正在改 `damage.ts`（耀武补 `opts.fromDuel`、铁索改待响应、流矢段删除），与本次拆分无关——A/B 用的是同一个当前树，hash 一样就说明拆分本身没改行为。
- 探针过程里撞到一次 `_checks-skills-1b.ts` 的「耀武：决斗造成的伤害也触发」FAIL：先按「拆分导致」怀疑，把 `respond.ts` 还原成拆分前版本复跑仍然 FAIL，随后发现并行会话已把判定改成 `(damageCardId || opts?.fromDuel)` 并修好，复跑通过。这条可作为「失败不一定是自己改出来的」的例子记着。

### 四、遗留

- `respond.ts` 还有 7012 行，下一刀建议按「触发钩子」切：文件尾部 `maybeTriggerFunan` / `resolveFunan` / `takeJudgeCardOf` / `applyYilieResponse` / `maybeJiushiDrawOnFlip` / `maybeShengzhiAfterSkill` 这几段（约 634 行）与 `maybe*` 触发链同源，可落 `respond-triggers.ts`；再往下的 `用牌/弃牌` 受理与 `skill-asks` 有交叉，需要先画依赖再动。
- `check:regression` 6 用例 mistakes 十项全 0，胜者与步数（307 / 229 / 162 / 172 / 45 / 135）与上一批一致（`.batch/regression-split.log`）；拆分 A/B 自对弈同 hash，行为等价有两条独立证据。
- 拆分脚本留在 `client/.batch/split-respond.mjs`（临时产物，未入库），切法可复用到下一次同类搬移。

## 21. 原画复用从"静默继承"改成"显式登记"（2026-12-06）

### 一、问题

`GENERAL_IMAGE` 有 378 条映射，`public/generals` 只有 347 个 webp。差的 31 个文件对应 64 名武将——同一个本体图被变体/SP 共用，例如 `fazheng_jie → fazheng.webp`、`shenzhaoyun → zhaoyun_shen.webp`、`xiahoudun_mou → xiahoudun_jing.webp`。

`_images-check.ts` 原来的断言只有"映射指向的文件存在"，这对"有专属图"和"借用别人的图"一视同仁：新加一名武将忘配图，检查照样绿，界面上就悄悄顶着别人的脸。

### 二、做法

- 新增 `src/data/generalArtFallbacks.ts`，`GENERAL_ART_FALLBACK` 把 64 条复用关系写成 `id: '借用的目标 id'`，文件头注明"补画后改映射指向自己、再删这行"。
- `_images-check.ts` 加三条断言：
  1. 每个映射的文件名（把 `-` 归一成 `_` 后）要么等于自己的 id，要么在共用表里且目标一致——**新增武将忘配图会红**；
  2. 共用表没有失效条目（映射已经指向自己、或武将已被删）；
  3. 共用表的目标文件都在目录里。
- 文件名归一化是为了兼容历史遗留的两条 `jiangwan-jing.webp` / `zhangyi-jing.webp`：其它条目都是 `<id>.webp`，这两条把下划线写成了连字符。

### 三、验证

- 探针：往 `generalImages.ts` 插一条 `fake_probe: '/generals/caocao.webp'`，`FAIL 非专属原画都登记在共用表` 并列出 `[ 'fake_probe -> /generals/caocao.webp' ]`；删除后恢复全绿。
- `_images-check.ts` 单跑 5 条断言全通过，输出「原画映射 378 条，目录文件 347 个」。
- `tsc -b --pretty false` 退出码 0；`npm run check` **80/80，215.3s**。

### 四、残留

64 张缺图本身要美术资源，代码侧只保证"缺图这件事被登记、新增缺口会红"，不解决画图。命名风格不统一的两条（`jiangwan-jing` / `zhangyi-jing`）留给后续统一。


## 22. 2026-12-06 第四批：respond.ts 第二刀 + 文档整合 + 死志 + 变体对账

本批四件事一起收尾：结构债、文档口径、P2 剩下的死志、P1 的变体对账。

### 一、respond.ts 第二刀（结构债）

- 现场：`respond.ts` 被并行会话改到 **6952 行**，其中 `handleRespondImpl` 1682 行、`respondSkillPickCard` 1228 行、`respondSkillChooseTarget` 1145 行。
- 做法：把后两条主干（选目标 / 选牌，共 **2360 行**）整体搬到新文件 `respond-target-pick.ts`，`respond.ts` 保留 `handleRespondImpl` 与 dispatch；顶部用 `import` + `export { ... } from` 保持对外 API 不变。
- 搬迁脚本按顶格 `}` 切块、自动统计被引用本地符号（31 个）、连同 import 段整段复制。
- 结果：`respond.ts` **6952 → 4594 行**，`respond-target-pick.ts` 2636 行。
- 验证：`tsc` 0；`_import-guard-check.ts` 全绿；`_selfplay 20 --fast` 与拆分前完全一致（`hashAgg=33e6fa0eef0aa4fb`、`failures=0 rejected=0`）——行为等价。
- 残留：`respond.ts` 仍 >3000 行（尾部还有一批 `maybe*` 触发钩子），以及 `card-play.ts` 5802 / `local-ai.ts` 5431 / `ai-respond-branches.ts` 5248 / `skill-asks.ts` 5000 未动。

### 二、文档整合（重复表述消歧）

- `docs/log/generals-changelog.md`（175KB）整段并入根 `CHANGELOG.md`，原文件删除；`docs/README.md` 的 `log/` 索引改成指向根文件并说明并入。
- `docs/reports/audit/inventory.md` 与 `findings.md` 删除：`scripts/audit/skills-inventory.mjs` 改成**只写 `inventory.json`**，findings 作为 `report.findings` 字段（303 条）挂进 JSON，md 生成段整段删除。
- `docs/design/data-position-score.md` §3.1 的 13 行权重表与 `TAG_SLOT_WEIGHTS` 重复：表整段换成指针（唯一源头 `general-tags.ts` + `npm run report:position`），保留其下 8 条「权重方向」解读。
- 说明：`position-scores.md` 本来就不在 `docs/design/`，生成物落在 `docs/reports/`（`.gitignore` 内），所以这一项实际是消除设计文档里的重复表，而不是搬文件。

### 三、死志（F-152，P2 最后一条零实现）

- 三段流程：准备阶段 / 受伤后询问 → 摸两张并拼点 → 没赢或赢得不是红牌就重复 → 本回合结束阶段失去没赢次数点体力。
- 依赖方向是这条的主要难点：`pindian` → `responses/shared` → `responses/control` 会回到 `index` 的响应表，属于晚初始化模块。因此拆成两半：
  - `brawl12-skills.ts` 放询问 / 摸牌 / 结束阶段扣体力（不碰 pindian，可被 `damage`、回合阶段直接引）；
  - `diaochan-sp-sizhi.ts` 只放选对手与发起拼点，由 `index.ts` 在响应表模块之后 import。
- `damage.ts` 的受伤后询问走 `initDiaochanSpSizhi` 注入，避免 `damage → 死志 → pindian → responses → index` 的静态环（第一次这么挂时 `registerResponseTables` 直接读到未定义表崩溃）。
- 结果：盘点 `aiOnly=1 → 0`、`unimplementedRegistry=1 → 0`；`_selfplay 20 --fast` `hashAgg` 变为 `dc24223e1317ead6`，属死志开始真实触发的预期变化。
- 断言：`_checks-skills-10.ts` 新增 20 条（询问 / 摸牌 / 选对手 / 没赢重复 / 红牌结束 / 结束阶段扣体力 / 跨回合不扣 / 受伤入口）。

### 四、变体对账（F-153，P1 最后一条）

- 现状：`variantGroups=71`，其中 `descConflicts=70`（46 条机制重做、24 条措辞改写），此前没有任何断言覆盖。
- 做法：新增 `checks/engine/_variant-text-util.ts`（哈希 + 差异量级分类）、`_variant-text-gen.ts`（生成快照）、`_variant-text-data.ts`（70 条快照），`_variant-check.ts` 加 3 条断言：
  1. 所有文本差异都已登记；2. 快照哈希与当前定义一致；3. 量级分类与登记一致。
- 效果：变体或基技能改描述而没重跑生成脚本，检查直接红；每处差异都成为显式确认。
- 验证：`_variant-check.ts` 10 条全绿；`npm run check` **80/80，285.2s**。

### 五、本轮验证汇总

- `tsc -b --pretty false` 退出码 0。
- `npm run check` **80/80，285.2s**（`.batch/check-final2.log`）。
- `_selfplay 20 --fast`：`games=20 warmWins=11 coolWins=9 failures=0 rejected=0 maxSteps=461`。
- 过程事故：一次批量改导入路径的脚本把三个文件里的 `i` 全替换成了 `m`（`import`→`mmport`），先按「HEAD + 非误替换 hunk」重建，再对撞上词表的残留 token（`mf/md/ms/cmd/dm`）定点还原，最后 `tsc` 与 80 片全绿确认无残余。

## 23. 2026-12-06 第五批：疠火 AI + 连字符命名 + 五个超大文件拆分

### 一、P1：基础版程普【疠火】（F-154）

- 引擎侧两条本来就都在：`card-play.ts` 的火【杀】目标上限 2、`card-use.ts` 的「【杀】改火【杀】」、`auto-execute.ts` 的未造成伤害反噬。
- 缺的是 AI：`local-ai.ts` 的报价条件写死 `chengpu_jie_lihuo`，基础版整局不报这张牌（盘点 `noAi=1`）。
- 改为双 id 支持，并按界/基础区分可选牌；基础版 1 血时不自报价（反噬会直接打死自己）。
- `_checks-skills-3b.ts` 新增 9 条断言（目标上限 / 转化口径 / 反噬代价 / AI 报价轨迹）。踩坑：`card()` 夹具不会自动带 `nature`，火【杀】必须显式 `{ nature: 'fire' }`。

### 二、P3：原画命名统一（F-155）

- `jiangwan-jing.webp` / `zhangyi-jing.webp` 改为下划线名；`generalImages.ts` 两行路径同步。
- `_images-check.ts` 删掉 `.replace(/-/g,'_')` 这层兼容，并新增「原画文件名不使用连字符」断言——检查不再替命名风格兜底。

### 三、P2：五个 5000+ 行文件拆分（F-156）

- 只有机械搬运：按顶层函数边界整块搬进新文件，函数体一字未改，跨文件引用由脚本补齐 import / re-export。
- 难点两处：
  1. 12 个模块级 `let`（`lastPlayTrace` / `draftTraces` / `rollout*` / `collectedPlayOptions` …）被两个文件同时读写，而 ESM 的 import 绑定只读 → 收进新增的 `local-ai-state.ts` 里的 `aiState` 对象。
  2. 新文件若继续从 `game-actions` 桶导入，依赖方向检查立刻红 → `xiaofanCardUsable` 从桶里搬进 `game-actions/xiaofan-usable.ts`，桶只做转发。
- 行数结果：`card-play 5803→2880`、`skill-asks 5001→2983`、`respond 4595→2948`、`ai-respond-branches 5249→2836`、`local-ai 5439→1699`（`aiPlayOne` 挪到 `local-ai-play.ts`，再拆尾段后 3867→2851）。
- `aiPlayOne` 分段（两刀）：全函数只有一处顶层 `return`（末尾 `return false`），且只改写 `objective`、`searchMeta` 两个局部，因此整段外移是等价变换。
  1. 尾段（原 2704–3727：候选排序 / 计划加权 / 执行 / 记账）→ `local-ai-play-tail.ts` 的 `playTail(deps)`，`PlayTailDeps` 30 项；
  2. 候选中段（原 1969–2705：杀/决斗收尾、群体锦囊、爬塔专属锦囊）→ `local-ai-play-candidates.ts` 的 `playCandidates(deps)`，`PlayCandidateDeps` 44 项；这段只调 `offer` 报价，不写局面；
  3. `type PlayOption` 提到模块作用域导出；调用点用「`undefined` 直通」保留 `return true` 语义。
- 结果：`aiPlayOne` **3728 → 1846 行**；`local-ai-play.ts 3867 → 2133`，另加 `local-ai-play-candidates.ts 948`、`local-ai-play-tail.ts 1210`。
- 等价性用自对弈哈希证明：`_selfplay 20 --fast` 的 `hashAgg=dc24223e1317ead6`，拆分前 / 五文件拆分后 / 尾段搬出后 / 中段搬出后四次一致。
- 剩余：`aiPlayOne` 余下 1846 行是「开局建快照 + 前半段技能报价」，还能再切一块锦囊/装备候选，但每刀都要多维护一份入参接口，收益递减。

### 四、本轮验证汇总

- `tsc -b --pretty false` 退出码 0。
- `_import-guard-check.ts` 全部通过。
- `npm run check` **79/80**（`.batch/check-split2.log`）：唯一失败是 `_images-check.ts`，因并行会话正在往 `public/generals` 落 png（20 个，14:09–14:27）且 `wangyi.webp` 尚未生成，与本批改动无关。
- `_selfplay 20 --fast`：`failures=0 rejected=0`，`hashAgg` 与拆分前一致。

## 24. 2026-12-06 第六批：原画接线（F-157）

美术侧把图补进 `public/generals` 后，"补完"并不自动等于"能用"：47 张是 png/jpg（检查要求 webp），6 条映射指向早已不存在的文件名，49 行共用表还挂着已被补图的武将。这批把三者一起收口。

### 一、命名口径（作者确认）

- 闪前缀五将（闪赵云 / 闪张辽 / 闪张郃 / 闪孙坚 / 闪朱儁）用 `<本体>_shan`，已存在，映射保持不变；
- 神赵云用 `zhaoyun_shen`；
- `承许攸` 改显示名为 **SP许攸**，原画用 `xuyou_sp.webp`；本批先只改显示名，id 与技能 id 在下一批（§25）一并改为 `xuyou_sp`。

### 二、图片与映射

- 47 张 png/jpg/jpeg 转 `<id>.webp`（Pillow，最长边 1024、q88），原图删除；`guotupangji_jie → guotu_jie`、`wolongzhuge_jie → wolong_jie`、`hanhaoshihuan_jie → hanhaoshihuan` 先按真实 id 改名；`liushan_jie.htm` 是抓下来的 wiki 页面，删除。
- `generalImages.ts` 改 50 条指向自己的图，顺带修 `pangtong_SP`（大小写）与 `zhaoyan_jing`（应为 `zhaoyan_sp`）两条错映射。
- `generalArtFallbacks.ts` 49 行摘除，剩 14 行：5 闪将 + 神赵云 + SP许攸 + 7 名仍缺图的武将。

### 三、新断言与两处连带

- `_images-check.ts` 新增「原画目录没有对不上武将的孤立文件」：修前报 18 个残骸（`fazheng`、`zhanghe`、`xuyou_mou` 等，已挪到 `.batch/art-orphans/`），现在 0。
- `_checks-skills-4.ts` 的「界伏完沿用伏完原画」随补图失效，改成「指向自己的图且不在共用表」。
- `card-play-skills.ts → card-play-tail.ts`：它是 `card-play.ts` 尾段的机械搬运，`-skills.ts` 后缀让 `_skill-packages-check` 误判成未登记技能包。

### 四、本轮验证汇总

- `_images-check.ts` 全部通过：378 条映射 / 375 张 webp / 共用表 14 行。
- `tsc -b --pretty false` 退出码 0；`_selfplay 20 --fast` 仍 `hashAgg=dc24223e1317ead6`。
- `node scripts/run-checks.mjs` **80/80**（`.batch/check-art3.log`），此前两次全量唯一的红（`_checks-skills-4` 的旧断言、`_skill-packages-check` 的假包）已随本批清掉。

## 25. 2026-12-06 第七批：第二批补图 + 两个 id 改名（F-158）

### 一、命名口径再收一格：id 就是文件名

- `承许攸` 的 id 由 `xuyou_cheng` 改成 **`xuyou_sp`**，技能 id 一并改：`xuyou_sp_lipan` / `xuyou_sp_qingxi` / `xuyou_sp_jinmie`；
- `刘衿刘佩` 的 id 由 `liujin_liupei` 改成 **`liujinliupei`**；
- 改名之后两名武将的原画正好等于 id，共用表里靠「借名」的两行自然消失。

全仓替换共 404 处（244 + 160）。旧 id 与许攸本体技能 `xuyou_chenglue` 共享前缀，改写用负向前瞻
`xuyou_cheng(?![a-zA-Z])`，改完确认 `xuyou_chenglue` 17 处原样保留。

### 二、第二批补图

- 五张 png → webp：界乐进 / 界李通 / 界刘禅 / 张虎乐綝 / 神张辽；其中 `zhanghuyuechen_jie.png` 的文件名按读音写（乐綝 = Yuè Chēn），按真实 id 输出成 `zhanghulelin.webp`。
- 王皑的 `wangai.webp` 同步就位；六名改指自己的图并退出共用表。
- `liushan.webp` 变孤立（定制池只有界刘禅），挪到 `.batch/art-orphans/`。

### 三、连带与验证

- `_archetypes-check.ts` 主分类指纹 `2c8697cf → 85ca50f0`（377 条分类与顺位没动，指纹输入含 id）。
- `_images-check.ts`：**378 条映射 / 378 个文件**，一一对应；共用表只剩 6 行（5 名闪将 + 神赵云），都是按口径借用。
- `tsc` 退出码 0；`_selfplay 20 --fast` 仍 `hashAgg=dc24223e1317ead6`（哈希不含 id）；`run-checks` **80/80**（`.batch/check-rename2.log`）。

## 26. 2026-12-06 第八批：id 收尾 + 七名新将登记 + 三条实测规则 bug（F-159）

### 一、`zhanghulelin → zhanghuyuechen`

上一批因为原画按读音命名，落成了旧 id 的 `zhanghulelin.webp`；这一批按作者口径把 id 与文件名一起改到位，
全仓 135 处 + 图片改名。脚本扫过 `client/.batch` 的历史备份与产物，另用 `restore-batch-zhanghu.mjs` 把
40 个历史文件的旧名还原（备份要按当时的样子留），阵容基线 `scripts/baselines/selfplay.json` 保留新 id。

同一轮把作者补的 `zhouyu_mou.png`、`zhugeliang_sp.png` 转 webp。核对发现这两名武将其实已经在
`generals.ts` 里（`zhugeliang_sp`：并驱 / 燔心；`zhouyu_mou`：醉锋 / 顾曲），此前缺的是流派、定位与原画接线，
于是空着的 `PENDING_GENERAL_ART` 白名单顺势清空，两条映射各自指向自己的 webp。

### 二、七名武将补登记（流派与定位）

`_archetypes-check.ts` 与 `_checks-core.ts` 报出 7 名「generals.ts 有、表里没有」：
`zhugeliang_sp`（特殊）、`zhouyu_mou`（控制 / 影响手牌）、`zuoci_jie`（牌差 / 多摸牌）、
`ganning_sp`（控制 / 减少手牌）、`dingfeng_xing`（控制 / 减少手牌）、`zhugejin_xing`（辅助 / 主动补牌）、
`zhaoyun_shi`（菜刀 / 多刀）。按主分类判定写进 `general-archetypes.ts`，再按行动次序写进
`position-roles.ts`（辅助 / 爆发 / 牌差 / 控制 / 控制 / 辅助 / 输出）。

条数断言随之 377 → 384（特殊 4→5、辅助 65→66、牌差 85→86、菜刀 72→73、控制 59→62），
主分类指纹 `85ca50f0 → 70d93322`。**副标签一条都没加**：`_archetypes-check` 的副标签是按校验报告
逐人锁死的（82 名 / 126 条），新将没有报告口径，加了就红。

### 三、求桃方向（种子 2989436278 / `mmxbn8p4p-1dftzsm.a14`）

- 报告：应从黄盖开始逆时针 黄盖 → 庞德 → 司马懿 → 诸葛亮 → 黄月英 → 华佗，实际先华佗后黄月英。
- 探针 `.batch/probe-peach-order.ts` 构造同一座次（冷 诸葛亮 0 / 黄月英 1 / 华佗 2，暖 黄盖 3 / 庞德 4 / 司马懿 5），
  旧实现输出 `huatuo → huangyueying → zhugeliang → simayi → pangde → huanggai`，与报告一致。
- 根因：起点取当前回合角色、方向按下标递减。改为 `startPos = targetPos`，循环 `(startPos + i) % len`。
- 断言四条：张飞 0 起、欢乐成双 `2,3,0,1`、3v3 `3,4,5,0,2`、黄盖局逐字 `3,4,5,0,1,2`。
  「放弃后轮转」用例的响应者换成 `AI_PLAYER_ID`——首个被问者现在是濒死者张飞（AI 侧），
  原先用人类 id 提交会被判成「不是你需要响应」，断言于是卡在 `before:0, after:0`。

### 四、明哲时机（种子 1973429898 / `mmxbmi7a1-wmxg96.a18`）

- 报告：诸葛瑾-竞打出【闪】后应立刻询问明哲，而不是等万箭齐发结算完。
- 根因：`checkMingzhe` 的竞版分支调 `askSkill(..., immediate=false)`，询问被 push 到队尾；
  它之所以写 `false`，是因为万箭/南蛮两条出牌分支在**出队之前**调用它——用 `unshift` 会被紧接着的
  `pendingResponseQueue.shift()` 吃掉，只好退让成队尾。
- 改法：`checkMingzhe` 增 `immediate` 参数，万箭与南蛮两条分支把调用挪到 `shift()` 之后并传 `true`，
  询问插到队首＝当场发问、早于其余目标响应。其余调用点保持默认值，行为不变。
- 断言：出闪后 `pendingResponseQueue[0]` 必须是 `SKILL_ACTIVATE_CONFIRM` 且 `skillId = zhugejin_jing_mingzhe`。

### 五、缓释选牌人（种子 1973429898 / `mmxbmi7a1-wmxg96.l60`）

- 权威文本：「当一名角色的判定牌生效前，你可以令其观看你的手牌和装备区，并选择你的一张牌」——
  发动权在诸葛瑾，选择权在判定者。
- 改法：`JUDGE_INTERVENE` 加 `huanshiStage`（`ask` / `pick`）两段式：
  - 构造点（`judge.ts`、`turn-start-phase.ts`、`turn-judge-phase.ts`、`respond-simple.ts` 的轮转两支）
    一律先标 `ask`，发问对象是诸葛瑾；
  - `respondJudgeIntervene` 在 `ask` 阶段只接受 `activate`，收到后把 pending 换成
    `targetGeneralIndex = judgingGeneralIndex` 的 `pick` 阶段；
  - `pick` 阶段仍从 `huanshiOwnerIndex` 的手牌/装备里取牌，弃牌与后续轮转沿用原路径；
  - AI：`ask` 阶段只决定发不发动，`pick` 阶段才挑牌；阵营判断改用**所有者**（判定者与自己比阵营恒等，
    否则会替敌方改判）；
  - UI：`ask` 渲染「发动 / 不发动」，`pick` 沿用原有的「从诸葛瑾的手牌或装备区中选择一张」面板。
- 断言两条：界缓释发动后 `pick` 阶段的对象是判定者；原「明哲红牌优先用于改判」用例补第二次 `aiRespond`。

### 六、验证

- `tsc -b --pretty false` 0 错误；`_images-check` 380 张 webp / 380 条映射一一对应，共用表仍 6 行。
- `_selfplay 20 --fast`：`hashAgg` 由 `dc24223e1317ead6` 变为 **`84c137da8045d14d`**
  （`games=20 warmWins=9 coolWins=11 failures=0 maxSteps=455 rejected=0`）。求桃方向与询问顺序都会改变对局走向，
  这是规则变更的预期结果，不是回归；引用旧哈希的地方以这一条为准。
- `run-checks` **81/81**（`.batch/check-f159j.log`，385 秒）。
- 标签表补词条：`generals-tags.xlsx` 补 7 行、`承许攸` 改名 `SP许攸`，`tags:gen` 生成 **330 名 / 13 位置**；
  生成器对「统率暖边先动（暖 B）」整列仍告警（323 行与公式差最大 6.20，属表内历史偏差，未动）。
- 顺手补掉三处新将暴露的口径死角：`PHASE_SUFFIXES` 补 `take`（燔心取“暴怒”子阶段）；
  `_pending-coverage-check` 增加常量别名解析（`const ZUIFENG = '…'` + `registerSkillHandler(ZUIFENG, …)` 原来被判成无人响应，
  处理器命中 1061 → 1066）；`VARIANT_ONLY_SKILL_IDS` 登记 `zuoci_jie_yihun` / `zuoci_jie_xinsheng`（本体左慈无同名技能）。
  另把 `_checks-brawl28.ts` 里不存在的 `TurnPhase.PREPARE` / `.END` 改成 `TURN_START` / `TURN_END`。

### 七、评估表补三张统率三军将池（同日续做）

作者要求把 2013 经典池 / 平衡池 / 平衡扩展池的武将补进 `docs/武将标签/generals-tags.xlsx`。
三池并集 73 名，表里已有 21 名，缺的 52 名逐名补齐，表到 **382 行**：

- 口径：十维**取同源变体的已登记向量**（只做覆盖，不重估数值），仅 `guojia` R−1、`xiahoudun` C−1
  按「本体没有那条子系统」降档；主要定位取 `general-archetypes.ts` 主分类，体力上限取 `generals.ts`，
  13 个位置分列按「维度权重 + 公式」现算。
- 生成器的**硬校验**改成四池并集：`gen-general-tags.mjs` 按 `CLASSIC_POOL_IDS` / `BALANCE_POOL_IDS` /
  `BALANCE_EXT_POOL_IDS` / `BRAWL_POOL_IDS` 求并集，`missing`（池内有将无行）与 `extra`（有行不在池内）
  都按并集判。
- **但生成物仍只取乱斗池 330 行。** 先按四池生成试了一轮，`_checks-ai.ts` 与 `_position-check.ts` 立刻红了：
  标张飞的首抓分 72.81 压过郭嘉 71.94，「首抓按强度拿郭嘉」不成立；张飞前锋 > 主帅、华佗主帅 > 前锋、
  辅助坐主帅、肉盾边锋优先、菜刀不当主帅五条判据也一起翻。根因是这 52 行借的是变体向量、没按本体重估，
  直接接管 3v3 会把抓将判据改掉。于是回到「表补满、代码只接乱斗池」：
  `gen-general-tags.mjs` 里用 `scored` 过滤，`TAG_SOURCE.rows` 仍 330，`_position-check` 的覆盖断言不动，
  只加注释说明「表已覆盖四池、引擎只接乱斗池」和上面这组证据。
- 待办（需作者定）：52 行按本体重估 → 删掉 `scored` 那一行 → 覆盖断言改成四池并集 382，
  再重取 3v3 基线。
- 文档同步：`docs/design/data-position-score.md`（323 → 表 382 / 代码 330、回退层范围）、`position-score.ts` 头注释。
- `tags:gen` 的「暖 B 整列缓存分与公式差 6.20」照旧只告警。
