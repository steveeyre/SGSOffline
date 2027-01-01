# 上下文键收尾：白名单与剩余 200

承接 [2026-12-09-index-wiring.md](./2026-12-09-index-wiring.md) §36（335 个字段批量前缀化、基线 613 → 278）。
这篇只做一件事：把 278 里「本来就不该按技能前缀」的部分挑出来固化成白名单，让基线的数字真正代表欠账。

## 1. 分类怎么来的

生成器 `.batch/p2-classify.mjs`，对每个待还字段算四个量：读它的文件数、写它的文件（排除 `pending-context.ts`
自身的声明）、写点前 50 行内唯一出现的技能 id、字段名首词与该 id 是否互证。第一版按「被 ≥5 个文件读到就算公共」
分组，结果 278 个全被判成公共语义——因为 `pending-context.ts` 的声明行也匹配「键位」正则，等于每个字段都多了一个
写作点。修掉这条之后才得到下面这组数字：

| 分组 | 数量 | 说明 |
|---|---|---|
| 公共语义（写在出牌 / 响应 / 伤害主干，无唯一技能候选） | 91 | 进白名单 |
| 读得广但无候选 | 16 | 同上，多为装备技与濒死链 |
| 候选待确认（写点邻域有唯一技能 id，但名字不互证） | 56 | 逐个读结算才能定，未动 |
| 无候选 | 113 | 写点没有技能 id 字面量（在通用询问构造器里），靠名字再推一轮 |
| 可前缀化（候选 + 首词互证） | 2 | 本批未合入，见下 |

「候选待确认」里有一批是明确不该动的共享族（`fubingName`/`fubingCount` 属设伏族、`declinedIntervenors`、
`discardedCardId` 属响应链），说明这条邻域判据只适合当「初筛」，不能直接落盘改名——这也是 §36 里那条
「不接受按名字猜归属」的延长线。

## 2. 白名单的边界

`checks/data/ctx-shared.txt`，78 条，只收两类：

- **询问协议词**：`candidateCardIds` / `targetIndices` / `minCount` / `maxPicks` / `mode` / `options` /
  `skillId` / `skillName` / `description` / `label` 这类描述「一次询问的形状」的键，任何技能都会写。
- **响应链公共语义**：`attackCard` / `attackerIndex` / `dodgeCardIds` / `requiredDodges` / `damageAmount` /
  `dyingGeneralIndex` / `chainTargetIndices` 这类在出牌、响应、伤害、濒死链里传递的键；
  另有装备技专用（`iceTargetIndex` / `zhuqueTargetIndex`）——它们没有武将技能 id 可挂。

判据写进 design：**这个键描述的是「一次询问/结算的形状」，还是「某个技能的私有参数」**。落到后者就必须前缀化，
哪怕它被十几个文件读到。

## 3. 守则（防白名单变成不改名的借口）

`_context-keys-check.ts` 新增两条断言：

1. `白名单里的 N 个键都真被用到` —— 标识符出现 < 2 次就从文件里删掉；
2. `白名单与待还基线不重叠` —— 同一个键不能既白名单又在基线，否则「待还」数字是假的。

反证已做：往 `ctx-shared.txt` 追加 `zzzBogusKey`，第一条立刻红（`FAIL 白名单里的 79 个键都真被用到`），
删掉即恢复。`map:ctx -- --write` 也改成先扣白名单再写基线，避免下次重算把 78 条又算回欠账。

## 4. 结果

| 指标 | 数值 |
|---|---|
| `PendingContext` 字段 | 828 |
| 带归属前缀（技能 id 或武将 id） | 563 |
| 白名单（询问协议 / 响应链 / 多武将共享实现） | 95 |
| 待还（真欠账） | **170** |
| 基线文件 | `checks/data/ctx-unprefixed.txt` 170 行 |

### 4.1 第二批：放宽写点窗口后再还 7 个

原来的邻域窗口是「写点往上 50 行」，只认到唯一技能 id。很多武将包的注册调用（技能 id 字面量）与处理器体内的
写点隔着几十行，50 行扫不到，于是这批字段全掉进「无候选」。窗口放宽到**上 150 / 下 40 行**后：

| 分组 | 数量 |
|---|---|
| 可前缀化（唯一候选 + 名字互证） | 11 |
| 候选待确认（唯一候选但名字不互证） | 30 |
| 无候选 | 157 |

11 个里排掉已知共享族（`tianduYang`、`liyuTargetIndex`、`shefuResume` 属设伏族、`chengqiHolderIndex`
与承启族的 `chengqi*` 命名待一并处理），其余 **7 个**落盘：

| 旧名 | 新名 | 归属 |
|---|---|---|
| `jiaozhaoOwnerIndex` / `jiaozhaoVirtual` | `simayi_jing_jiaozhao_ownerIndex` / `_virtual` | 矫诏（界司马懿） |
| `qingxiResumeOpts` | `caoxiu_jie_qingxi_resumeOpts` | 清袭（界曹休）续跑参数 |
| `xuanhuoSkipAction` | `fazheng_jie_xuanhuo_skipAction` | 眩惑（界法正） |
| `silunFieldEquip` | `zhoubuyi_silun_fieldEquip` | 思论（周不疑）私人区装备 |
| `daoshuCandidates` | `jianggan_daoshu_candidates` | 稻述（蒋干） |
| `bingjiSuit` | `zhaoyan_sp_bingji_suit` | 兵计（SP 赵俨） |

`RESUME_VERSION` 10 → **11**；待还 198 → **191**；`tsc` 回 **0 错**（并行会话那两处已自己修掉）。

**为什么没有再往下硬推 157 个**：它们写点在通用询问构造器里，技能 id 是变量不是字面量；放宽窗口只会把
「邻近的另一个技能 id」当成归属，属于 §36 明令禁止的「按位置猜归属」。这 157 个得换判据——按「谁读它」反查
注册回调（`.batch/p2-fn-map.mjs`，当前只能唯一解出 8 个，因为多数读取发生在 `skill-asks*.ts` 的通用构造函数里）。

### 4.2 第三批：共享实现族移出待还（191 → 170）

待还名单里一直躺着 21 个「永远不可能前缀化」的字段：`shefu*` 8 个（三个设伏共用一份实现）、
`fubing*` 2 个（同属设伏族的伏兵子询问）、`jinjin*` 3 个（`promptVirtualTrickTargets` 的公共询问形状）、
`liyu*` 3 个、`tiandu*` 3 个、`mouyiGain`。它们的命名约定是**用实现名做前缀**，而不是武将技能 id，
所以「待还」这个数字里它们永远不会消失——放在待还里只是把欠账数字做大，放在白名单里才说得清。

按族名前缀（`shefu|fubing|liyu|tiandu|jinjin|mouyi`）机械筛出 21 个移入 `ctx-shared.txt`，
白名单 78 → **99**，待还 191 → **170**。这一步不改任何键名，`RESUME_VERSION` 不动。

### 4.3 用户指出两处口径问题，已修（170 不变，白名单 99 → 95）

- **`liyu*` 不是「服务多个技能」**：`generals.ts` 里只有 `lvbu_jie_liyu`「利驭」与 `lvbu_mou_liyu`「利驭」
  两个 id，读写点（`huanjie-skills.ts`、`respond-simple.ts`、`skill-asks.ts`、`ai-respond-branches.ts`）
  全是这两版的共用实现 —— 这是**变体共享**，不是多武将共享。改成 `lvbu_liyu_triggered` /
  `lvbu_liyu_targetIndex` / `lvbu_liyu_userIndex`，并在守卫里承认第二种前缀：**武将 id**。
  这样共用实现既不判给某一版，也不用进白名单。
- **`mouyiGain` 没死，但名字该改**：写点在 `machao-mou-skills.ts:66`、读点在 `respond.ts:1652`，
  用途是谋弈「直取敌营」复用司马懿反馈的选牌询问后，靠这个布尔标记再结算杀伤害。改成
  `machao_mou_tieqi_mouyi_gain`（同族已有 `machao_mou_tieqi_mouyi_attackerIndex` 等键）。

`RESUME_VERSION` 11 → **12**。名字改完的验证：旧名残留 0、新名命中 22 处、`tsc` 0 错、
`_context-keys-check` 六条全绿、`_resume-check` / `_checks-skills-2` / `_checks-skills-4` 全绿。

### 4.4 归属改用「context 字面量里的 skillId」（170 → 111）

上一节还在用「写点附近找技能 id」，这是错的判据——注册调用与处理器体的距离不是问题，问题是**归属信息本来就在
`context: { skillId: 'xxx', ... }` 里**。新工具 `scripts/audit/context-owner.mjs`（`npm run map:ctx:owner`）
用 TypeScript AST 解析所有 `context:` 对象字面量：

- `skillId` 是字面量 → 整个字面量的键归它；
- `skillId` 是形参（`pushXxxAsk(..., skillId, ...)`）→ 去调用点取实参字面量；
- 产出 `checks/data/ctx-owner.tsv`：`字段 / 归属 / 归属数 / 出现于几个 context`。

在 170 个待还字段上的结果：

| 形态 | 数量 | 处理 |
|---|---|---|
| 归属唯一 + 只出现在 1 个 context（真私有） | 59 | 已改名，见下表 |
| 归属唯一 + 出现在多个 context（技能创建、公共流程复用） | 14 | 不动，需逐个看复用方 |
| 多归属（多个技能共写） | 17 | 属共享语义，不动 |
| 无归属（`skillId` 是变量） | 80 | 静态推不出，需运行时或先收进 `ctxOf()` |

59 个改名的命名规则：`<skillId>_<语义>`，并去掉与技能 id 重复的领词（含一位拼写差，
如 `chuikong` 对 `zhuikong`；连续重复段也去，如 `mingceDrawOtherIndex` → `chengong_mingce_draw_otherIndex`）。
改名前后冲突检查（新名不得与已有字段重名）在 `.batch/p2-owner-apply.mjs` 里，冲突直接拒绝执行。

| 指标 | 之前 | 之后 |
|---|---|---|
| 带归属前缀 | 563 | **622** |
| 待还 | 170 | **111** |
| 白名单 | 95 | 95 |

`RESUME_VERSION` 12 → **13**。验证：`tsc` 0 错、`_context-keys-check` 六条全绿、
`_resume-check` / `_checks-skills-2` / `_checks-skills-3` / `_checks-skills-4` / `_checks-skills-5` / `_checks-ai` 全绿。

**为什么不跑对局做运行时归属**：`context` 创建时就已经写了 `skillId`，运行时统计只会得到同一答案，
但要多花 200 局的机器时间、且不可复跑；静态读字面量可以每天跑、结果可 diff。真正需要运行时的是那 80 个
「`skillId` 是变量」的键——或者更彻底的做法：让通用构造函数强制收 `skillId` 并写进 context（见 design 的
`ctxOf()` 约定），归属就永久可静态推导。

顺手把分类里唯一两个「候选 + 首词互证」都对的字段也改了：`mouQingjianCardId` →
`xiahoudun_mou_qingjian_cardId`、`mouQingjianDiscarderIndex` → `xiahoudun_mou_qingjian_discarderIndex`
（谋夏侯惇的谋清俭，三个文件）。因为动了 `pending.context` 键，`RESUME_VERSION` 9 → **10**。

验证：`_context-keys-check` 六条断言全绿、`_resume-check` 全绿、`_doc-links-check` 全绿；
`tsc` 剩 2 处都在并行会话的 `_checks-generals17.ts`（隐式 any 与不可能比较），不属本批。

## 4.5 让归属可静态推导：给技能私有的 context 补 skillId（111 → 109，无归属 80 → 73）

上一节留了个尾巴：109 个待还字段里，一部分其实是「技能私有，但后续阶段的 `context` 字面量漏了
`skillId`」——归属信息本来就在代码里，只是没写出来。按 AST 扫「缺 `skillId` 且含待还字段的
`context:` 字面量」共 47 处（`.batch/p2-ctx-missing-sid.mjs`），分成两类：

**A. 技能私有，补 `skillId`（本批改了 6 处）**

| 站点 | 补的 `skillId` |
|---|---|
| `useCaseZhouyuFanjian`（反间） | `fanjianId`（=`data.skillId`） |
| `useCaseWeiyanQimou`（奇谋） | `'weiyan_qimou'` |
| `useCaseJiaxuLuanwu`（乱武） | `'jiaxu_luanwu'` |
| `useCaseXunyouQice` / `useCaseXunyouZuQice`（奇策） | 各自身份，**不能共用**：这两个函数走同一个 `SKILL_QICE_PICK`，靠 `skillId` 区分才是本源 |
| `runYangyanXuanbei`（选备） | `'yangyan_xuanbei'` |

**B. 链阶段协议，不该补**：`handleDuelResponse.requiredAttacks`、`enterDyingState.neededHp/
damageFlippedAt`、`performSkillJudge.judgingGeneralIndex/judgeCardId`、`handleDodgeFailed.remainingPicks`、
`handleTrickCard.fuqiNoRespond`、`resolveTrickArrows`、`respondJudgeIntervene.declinedIntervenors`、
`options.createOptionHandlers.guanxing*`、`handleRespondImpl.*`、`turn-*`。这些字段跨技能、由询问链
往下传，补一个 `skillId` 反而是假归属。它们的去处是白名单，不是 `skillId`。

补完重算：`xuanbeiTargetIndex` 变唯一归属 → `yangyan_xuanbei_targetIndex`；另有 1 个随之改名的字段
（`.batch/p2-owner-apply.mjs` 幂等重跑，「改名 2 个；改动文件 8」）。

结果：带前缀 622 → **624**，待还 170 → **109**，无归属 80 → **73**，`RESUME_VERSION` 13 → **14**。

**新守卫（两条，进 `_context-keys-check`，现在共八条）**

7. 归属快照 `ctx-owner.tsv` 必须覆盖全部待还字段——快照过期就红，逼你重跑 `map:ctx:owner`；
8. 无归属字段数 ≤ 基线 73——新写一个技能私有 `context` 却漏 `skillId`，数字就涨，直接红。

反证：把基线改成 70，立刻 `FAIL 无归属字段 73 个不超过基线 70` 并点名字段；改回 73 全绿。

同时把口径写进 design：**归属只认 `context.skillId`，三种形态（字面量 / 函数内常量 / 形参）逐级降级，
第三种落进无归属不算欠账**——`baozuSkillOf(owner)` 这类运行时才定的 id，本来就改不成字面量。

验证：`tsc -b --force` 零错；`_context-keys-check` 八条全绿。

### 4.6 第二批补 skillId：把 8 个技能私有站点补齐（109 → 102）

| 站点 | 补的 `skillId` | 为什么是这个值 |
|---|---|---|
| `runFanJianSkill`（反间，`card-play-tail.ts`） | `'zhouyu_fanjian'` | 界周瑜走同一 runner，同族用基技能 id |
| `confirmCaseZhangliaoTuxi`（突袭） | `'zhangliao_tuxi'` | 代码里按 `generalId === 'zhangliao'` 区分标张辽与变体，三个变体共用此 handler |
| `confirmCaseWangjiJinqu`（进趋） | `'wangji_jinqu'` | 王基 / 界王基共用 |
| `confirmCasePangdeJianchu`（鞬出） | `'pangde_jianchu'` | 庞德 / 界庞德共用 |
| `confirmCaseZhugezhanZuilun`（罪论） | `'zhugezhan_zuilun'` | 唯一 |
| `respondSkillMijiGive`（秘计） | `'wangyi_miji'` | 王异 / 界王异共用 |
| `respondSkillShuomengCard`（说盟） | `'sunqian_shuomeng'` | 孙乾 / 界孙乾共用 |
| `resumeLuanwuIfIdle`（乱武续排） | `'jiaxu_luanwu'` | 贾诩 / 界贾诩共用；这是「首名响应完继续排下一名」，仍属乱武 |

由此新得 7 个唯一归属并改名：`firstCard`→`sunqian_shuomeng_firstCard`、
`firstOwnerIndex`→`_firstOwnerIndex`、`jianchuUserIndex`→`pangde_jianchu_userIndex`、
`qizhiTarget`→`wangji_jinqu_qizhiTarget`、`receiverIndex`→`wangyi_miji_receiverIndex`、
`tuxiSkipAll`→`zhangliao_tuxi_skipAll`、`zuilunGainCount`→`zhugezhan_zuilun_gainCount`。
`tuxiCap` / `discardCount` 因多处出现仍是多归属，留待还。

数字：带前缀 624 → **631**，待还 109 → **102**，无归属 73 → **62**，`RESUME_VERSION` 14 → **15**，
`OWNERLESS_BASELINE` 73 → **62**（只降不升）。

剩下 33 处缺 `skillId` 的站点里，30 处是 B 类链协议（`handleDuelResponse`、`enterDyingState`、
`performSkillJudge`、`handleDodgeFailed`、`confirmCaseEquipIceSword/KylinBow`、`turn-*` 等），
不该补 `skillId`；剩下 `liubei-sp-skills.ts` 的 `requiredAttacks` 也属于决斗链协议，同理。


## 4.7 协议字段并入白名单（102 → 77），并把归属工具补上「常量 / 模板拼接」

**白名单 95 → 115（新增 20 条）**，全部按链段归堆，判据是「它描述的是链的形状，换哪个武将来都一样」：

| 链段 | 字段 |
|---|---|
| 判定链（6） | `judgingGeneralIndex`、`judgeCardId`、`currentJudgeIndex`、`toJudgeCardIds`、`delayedTrickCardId`、`delayedTrickName` |
| 濒死链（2） | `neededHp`、`damageFlippedAt` |
| 询问链（4） | `stage`、`remainingAskers`、`declinedIntervenors`、`candidateSlots` |
| 决斗链（1） | `requiredAttacks` |
| 观星协议（4） | `guanxingCards`、`guanxingTopLabel`、`guanxingBottomLabel`、`guanxingEndPhase` |
| 装备协议（3） | `equipSlots`、`eightTrigramsUsed`、`eightTrigramsJudgedFor` |

反过来说，**这些不进行白名单**，留在待还里等前缀化：`luanwuUserIndex` / `remainingIndices` /
`nearestIndices` / `targetSelectOnRespond`（乱武链，已有 `skillId` 归属）、`daojieCardId`（蹈节 7 个族武将
同名技共用，属共享实现族但暂未定前缀）、`ganglieSourceIndex`（刚烈三变体）。

数字：带前缀 631 → **636**，待还 102 → **77**，无归属 62 → **46**。

**工具升级**：`context-owner.mjs` 原来只认 `skillId: 'literal'`，现在按降级顺序解析：
字面量 → 文件内 `const X = 'literal'` → 模板拼接 `` `${CONST}_target` `` → 简写 `{ skillId }` → 形参。
升级前「登锋」两条、`jijiangOwnerIndex`/`jijiangTargetIndex`、`guanguKind` 都判成无归属，
其实它们的 `skillId` 就是常量或模板拼接，**归属信息一直在代码里**。

重算后无归属 46 → **41**，并新得 5 个改名：`jijiangOwnerIndex`→`liubei_jie_jijiang_ownerIndex`、
`jijiangTargetIndex`→`liubei_jie_jijiang_targetIndex`、`dengfengMode`→`zhangliao_mou_dengfeng_mode`、
`dengfengTargetIndex`→`zhangliao_mou_dengfeng_targetIndex`（这两条把前缀收敛到基技能 id，去掉 `_target`/`_pick`
这段阶段后缀，否则名字会变成 `zhangliao_mou_dengfeng_pick_targetIndex`）、
`guanguKind`→`zhongyan_zu_guangu_kind`。`RESUME_VERSION` 15 → **16**。

**顺手发现一个真问题**：`zhenlieCancelled` 声明在 `PendingContext` 里，但它的写点是
`eff.extra = { ...eff.extra ?? {}, zhenlieCancelled: true }`，读点是 `effect.extra?.zhenlieCancelled`——
它根本不是 `context` 键，而是挂在**锦囊效果**的 `extra` 上，而 `negate.ts:14` 把 `extra` 的类型直接写成了
`extra?: PendingContext`。全仓扫下来这类字段有 4 个（`effectLabel`、`zhenlieCancelled`、
`wangyi_zhenlie_declined`、`trickSuit`）。这是「`PendingContext` 被当成万能 extra 袋」的证据，
但只有 4 个，不构成系统性抽象问题；本轮只记录，不动 `extra` 的类型（改它会牵动 negate / 锦囊效果一整片）。

验证：`_context-keys-check` 八条全绿（基线 62 → 41）；`npm run check -- skills` 退出码 0
（13 个改名波及的技能分片全过）；`tsc -b --force` 无输出。


## 4.8 把 `DeferredTrickEffect.extra` 从 `PendingContext` 里摘出来（77 → 76，字段 828 → 824）

§4.7 末尾记的那 4 个字段，这轮做掉了。根因不是「字段放错位置」，而是**类型放错位置**：

```ts
// negate.ts 改前
export interface DeferredTrickEffect {
    type: string; userIndex: number; targetIndex: number; triggerJizhi: boolean
    extra?: PendingContext        // ← 整张 828 字段的上下文类型，成了万能袋子
}
```

`extra?: PendingContext` 让「延迟锦囊效果」可以装任何上下文键，反过来又逼着
`effectLabel` / `trickSuit` / `zhenlieCancelled` / `wangyi_zhenlie_declined` 这四个
**只经 `effect.extra` 使用**的字段声明进 `PendingContext`——它们本来是锦囊效果的私人参数。

**改法**：`negate.ts` 新增窄类型 `TrickEffectExtra`，只列 10 个真用得上的字段
（`effectLabel`、`trickSuit`、`zhenlieCancelled`、`wangyi_zhenlie_declined`、`sourceCardId`、
`duelCardId`、`fireAttackCardId` + 三个与上下文重名的 `zhanjueUserIndex`、`killTargetIndex`、
`targetIndices`），`DeferredTrickEffect.extra` 改成它；`card-play.ts` 的
`resolveRogueSingleTarget(extra: PendingContext)` 同步换成 `TrickEffectExtra`；四个字段从
`PendingContext` 删除，`negate.ts` 对 `pending-context` 的 import 也随之消失
（原来 `pending-context.ts` 反过来 import `DeferredTrickEffect`，这是个循环，只是 TS 的 type-only
import 把它盖住了）。

`PendingContext` 828 → **824**；待还 77 → **76**（`zhenlieCancelled` 本来就在待还里）；
白名单 113（`effectLabel`、`trickSuit` 不再是上下文键，从 `ctx-shared.txt` 剪掉）；
`RESUME_VERSION` 16 → **17**。`tsc -b --force` 零错，说明 `extra` 的实参本来就只写这 10 个字段——
所谓「万能袋子」在实际调用点从来没被真正用满，纯粹是类型开得太宽。

**两条新守卫（十条 → 十二条）**

- 第 6 条：没有只经 `effect.extra` 使用的上下文键——给 `PendingContext` 加一个只在 `effect.extra?.x`
  出现的字段，立刻红；豁免 6 个（「上下文键 + 锦囊效果带一程」），原因写在 `EXTRA_SHARED_ALLOW`。
  只认 `effect` / `eff` / `deferred` 三个前缀：`data.extra` 是玩家意图的 `Record<string, unknown>`，
  不同概念，混进来会误报 `count`、`mode`、`skipAction` 等 9 个。
- 第 10 条：白名单条目必须是现存的上下文键——字段搬走后白名单里那份会变成僵尸条目。

反证：把 `duelCardId` 的豁免改成 `duelCardIdX` → `FAIL … duelCardId`；往白名单追加 `zzzStaleProbe`
→ 第 8、10 条一起红。

验证：`_context-keys-check` 十一条全绿；`npm run check -- skills` 全过（窄化没改任何结算行为，
只是把类型收窄）；`_resume-check`、`tsc` 干净。


## 4.9 变体共享族批量改名（76 → 62），`maxCards`/`minCards` 归协议词

待还 76 拆成四档：B 19（单一归属但出现在多个 context）、C 17（多归属）、D 40（无归属）。
本批只动 C 档里「按 `<武将>_<技能>` 前缀化不改变语义」的 12 个——它们都是变体共享族，
同一段实现被 2–4 个变体武将共用，用武将 id 前缀（§2 规则）能表达「这族共用一份参数」：

| 旧名 | 新名 | 处数 |
|---|---|---|
| `endingIndex` | `caifuren_qieting_endingIndex` | 7 |
| `gaoshiCardId` | `yangxiu_zu_gaoshi_cardId` | 5 |
| `juetuOwnerIndex` | `yangzhong_zu_juetu_ownerIndex` | 6 |
| `juzhanPhase` | `yanyan_juzhan_phase` | 7 |
| `lanjiangEligible` | `wuyan_lanjiang_eligible` | 8 |
| `lanjiangOwnerIndex` | `wuyan_lanjiang_ownerIndex` | 10 |
| `qiceTargetIndices` | `xunyou_qice_targetIndices` | 4 |
| `tieqiTargetIndex` | `machao_tieqi_targetIndex` | 28 |
| `tongxieCandidates` | `zhaoyan_tongxie_candidates` | 9 |
| `tongxieCandidatePos` | `zhaoyan_tongxie_candidatePos` | 9 |
| `anGuoOwnerIndex` | `zhuzhi_anguo_ownerIndex` | 7 |
| `anGuoTargetIndex` | `zhuzhi_anguo_targetIndex` | 8 |

`maxCards`/`minCards` 不动名字：读代码可知它们是「选牌上下界」的询问协议词，`game-state.ts`
的 `cardSelectOnActivate` 一族大范围读写，属于描述一次询问的形状，进白名单（113 → 115），
与前一条判据一致。`RESUME_VERSION` 17 → 18。

## 4.10 单文件写点的 B 档 6 个改名 + 2 个响应链协议词（62 → 54）

B 档 19 个里挑「写点集中在一两个文件、读点能指出唯一技能」的 6 个先做，逐个读过结算再改：

| 旧名 | 新名 | 归属依据（文件:行） |
|---|---|---|
| `discardedCardId` | `xiaoqiao_tianxiang_discardedCardId` | 写 `respond.ts:1904`（天香二段）、读 `respond.ts:1934`；小乔/界小乔共用同一段 |
| `huiyunOwnerIndex` | `huban_huiyun_ownerIndex` | 写 `support.ts:330/350`、读 `respond-target-pick.ts:1713`（晖云） |
| `aocaiTried` | `zhugeke_aocai_tried` | 写 `dodge-response.ts:219`（傲才「本次响应已用过」）、read 同段 |
| `shifeiTried` | `guotu_jie_shifei_tried` | 写 `dodge-response.ts:272`；同段 `hasSkill(..., 'guotu_shifei')` |
| `lostHp` | `sunjian_yinghun_lostHp` | 写 `turn-start-phase.ts:1025`、读 `respond.ts:1796`（英魂 X=已损失体力） |
| `pickedIndices` | `zhangliao_tuxi_pickedIndices` | 写 `respond-simple.ts:531/562`、与 `remainingPicks`/`tuxiCap` 同段（突袭逐个取牌） |

另两个不是技能私有，是响应链协议词，进白名单（115 → 117）：

- `dodgeCards`：本张【杀】已经打出的【闪】集合，普通出闪、龙魂、傲才三处都往里追加（`dodge-response.ts:233/333`），
  形状是「一次闪响应已收集到的牌」，不该挂某个技能。
- `shownCard`：火攻展示的牌，在 `FIRE_ATTACK_SHOW` 的阶段链里传递（`respond-simple.ts:482`），属牌协议。

**误伤与修正**：`lostHp` 是通用词，`\b` 级替换把两处无关局部变量一起改了——`ai-skill-option.ts:1085`
（界郭皇后假诏判是否留桃）与 `skill-resolve.ts:2453`（界吴国太甘露的弃牌代价）。两处都改回中性的
`hpLost`。教训：通用词做标识符级替换前，先按「出现文件是否都属该技能」过一遍。

结果：字段 824；带前缀 653；白名单 117；待还 76 → 62 → **54**；无归属 40 → **34**（`OWNERLESS_BASELINE`
同步收紧到 34，反证「改小 1 → 第 12 条红」仍然成立）。`RESUME_VERSION` 18 → 19。

验证：`tsc -b --force` 干净；`_context-keys-check` 十二条全绿（「归属快照覆盖全部 54 个待还字段」
「无归属 34 不超过基线 34」）；`npm run check -- skills` 全过；`_checks-engine-rules`、`_checks-skills-1*` 全过。
`_checks-ai-b` 有 3 条红（`定位表缺口不扩大`/`布阵表缺口不扩大`/`乱斗池技能全部登记`），缺口是
`liubei_shan`、`huangzhong_shan_cuifeng/dennan/xianguo`、`liubei_shan_jishan/zhenqiao`——并行会话当天下
午新增的「闪」武将尚未登记三张表，不属本批。

## 4.11 B 档收口（54 → 42）：只有 9 个能前缀化，另外 8 个是协议词

B 档 17 个「归属数 1、出现在多个 context」的字段，逐个看写点后分成两拨。判据仍是那句话：
**它描述「一次询问的形状」，还是「某个技能的私有参数」**——写点多不等于公共，写点里出现两种询问才是公共。

**9 个前缀化**

| 旧名 | 新名 | 处数 | 写点集中在 |
|---|---|---|---|
| `luanwuUserIndex` | `jiaxu_luanwu_userIndex` | 21 | `skill-use.ts:972`、`skill-core.ts:1359`（乱武续接） |
| `nearestIndices` | `jiaxu_luanwu_nearestIndices` | 22 | 同上（乱武的相邻目标） |
| `remainingIndices` | `jiaxu_luanwu_remainingIndices` | 19 | 同上（乱武剩余目标队列） |
| `fanjianUserIndex` | `zhouyu_fanjian_userIndex` | 5 | `card-play-tail.ts:209`、`skill-use.ts:524` |
| `sujianCardId` | `dengzhi_sujian_cardId` | 4 | `respond.ts:1409`、`respond-batch.ts:1096` |
| `sujianRemaining` | `dengzhi_sujian_remaining` | 4 | 同上 |
| `tuxiCap` | `zhangliao_tuxi_cap` | 14 | `turn-phase-flow.ts:253`、`respond-batch.ts:822` |
| `xuanhuoResumeIndex` | `fazheng_jie_xuanhuo_resumeIndex` | 4 | `options.ts:279`、`respond.ts:983` |
| `tuixinGained` | `rogue_tuixin_gained` | 4 | `rogue-skills.ts:199`、`respond-confirm.ts:1213` |

**8 个进白名单（117 → 125）**

| 字段 | 为什么不前缀化 |
|---|---|
| `opponentIndex` | 拼点链协议词：`pindian.ts` 的发起/对手两侧都写，归属快照判给 `sunqian_shuomeng` 是假阳性 |
| `pindianStage` | 同上，值只有 `initiator`/`opponent`，描述拼点到了哪一侧 |
| `killTargetIndex` | 杀链协议词，本来就在 `EXTRA_SHARED_ALLOW` 里（`context` 与 `effect.extra` 两份都要带） |
| `remainingPicks` | 不是突袭私有：寒冰剑 `EQUIP_ICE_SWORD_PICK` 也用（`dodge-response.ts:423`、`respond-confirm-cases.ts:2238`），语义是「本次询问还能选几张」 |
| `targetSelectOnRespond` | 与已在白名单的 `targetSelectOnActivate` 同族：响应阶段先选目标，属于询问形状（乱武是唯一 writer，但 UI 通用读） |
| `discardCount` | 多技能共用（英魂、监军、素俭等的「本次弃几张」），31 处读 |
| `extraCardId`、`extraSourceIndex` | 「额外目标使用」通用流程（`extra_target_use` 不是真技能 id），`auto-execute.ts` 通用读 |

结果：带前缀 653 → **662**；白名单 117 → **125**；待还 54 → **42**（其中 5 个 `liubei_shan_jishan_*` 是并行会话当天新增的「闪刘备」字段，不属本批）；无归属仍 **34**；`RESUME_VERSION` 19 → 20。
字段总数 824 → 829（并行新增 5 个 `jishan_*`）。

## 4.12 郭皇后残留清查：代码是活的，错的是注释

前提：`generals.ts` 里**没有**郭皇后条目，`将池`（乱斗池名单，`generals.ts:7340` 一行）也没有她；
全仓也没有 `guohuanghou_*` 形式的技能 id。全仓中文名「郭皇后」20 处、拼音 0 处。

结论一：**没有郭皇后专属的代码分支**。矫诏的实现全部挂在竞司马懿名下——
`simayi_jing_jiaozhao` / `_mod1` / `_mod2`（`generals.ts:560`），而竞司马懿在池内。

结论二：`ai-skill-option.ts:1083` 那一支**不能删**。它处理的是 `owner === self`（自己声明牌名），
对应「修改二：每轮限一次，你可以视为使用一张基本牌或普通锦囊牌」；唯一创建 `jiaozhao_declare` 询问的地方
`respond-simple.ts:319` 把 `simayi_jing_jiaozhao_ownerIndex` 设成**发动者自己**，所以这条件恒真、这支恒被走到。
原注释写「界郭皇后：由自己声明」是归属错标，改为「矫诏·修改二：由自己声明」。

清理动作（只动注释与字段文档，零逻辑改动，15 处）：

- `ai-skill-option.ts`、`card-use.ts`、`options.ts`、`respond-target-pick.ts`、`skill-resolve.ts`、
  `skill-use.ts`、`game-state.ts`、`general-playbook.ts`、`local-ai-play.ts`（2 处）、
  `pages/game/skill-buttons.ts`（2 处）、`shared/types/protocol.ts`（2 处）：`郭皇后` / `界郭皇后` → `司马懿-竞`。
- `shared/types/general.ts`：`jiaozhaoUpgrade` 的文档从「殚心（郭皇后）」改成「藏器（司马懿-竞）0–2」——
  该字段唯一的自增点是 `respond-confirm-cases.ts:811`（藏器），不是殚心。
- `damage.ts:1002`：删掉悬空注释 `// 殚心（界郭皇后）`（代码早已搬进技能包，只剩这一行）。

遗留（未动，需确认）：

- `client/public/audio/death/guohuanghou.ogg`、`tenyear_guohuanghou.ogg` 两个孤儿音频，无武将 id、无映射引用。
- `client/checks/data/ctx-stage-probe.json`（今天 08:47 的一次性快照，无脚本生成、无人读取）里还有 2 行旧键名
  `sujianCardId` / `sujianRemaining`。
- 顺带发现一处真不一致：`guotu_shifei` 被 `dodge-response.ts:267`、`respond-batch.ts:774`、
  `ai-respond-branches.ts:1903` 引用，但 `generals.ts` 只有 `guotu_jie_shifei`，三处 `hasSkill` 大概率恒假。

## 4.13 先把归属工具补全（只认 `context:` 漏掉一半），再前缀化 13 个（42 → 37，无归属 34 → 21）

**工具补两种载体。** 之前的 `context-owner.mjs` 只认 `context: { ... }` 字面量，于是所有「询问构造函数把
skill id 当实参」的写法都被判成无归属——而这类写法在本仓是主流：`askSkill`、`askChooseTarget`、
`askPickCard`、`askTarget` 都把技能 id 放在第 3 个实参上。

| 载体 | 例子 | 归属 |
|---|---|---|
| `context:` 字面量 | `context: { skillId: 'xunyou_qice', ... }` | 字面量里的 `skillId`（原有） |
| 实参对象的 `extra` | `askPickCard(state, t, 'xunchen_zu_sankuang_give', ..., { extra: { sankuangMin } })` | 同一调用的技能 id 实参（新增） |
| 直接作为实参的对象 | `askChooseTarget(state, g, 'xunchen_zu_sankuang_target', ..., { sankuangCardId })` | 同上（新增） |

**再补子阶段 id 的前缀回退。** 询问构造函数传的常是子阶段 id（`xunchen_zu_sankuang_give`、
`zhanghe_qiaobian_resume`），不在 `generals.ts` 里；工具按 `_` 分段从左往右回退，取最长的真技能 id 前缀。

补完之后无归属 34 → **20**（`xiangru_*` 等并行会话字段另算），新解析出 13 个技能私有字段，本批全部前缀化：

| 旧名 | 新名 | 处数 |
|---|---|---|
| `fuxunMode` | `wanghun_zu_fuxun_mode` | 4 |
| `tianqiTargetIndex` | `zhangjiao_zhi_tianqi_targetIndex` | 4 |
| `quhuOpponentIndex` | `xunyu_quhu_opponentIndex` | 3 |
| `sankuangCardId` | `xunchen_zu_sankuang_cardId` | 5 |
| `sankuangMin` | `xunchen_zu_sankuang_min` | 3 |
| `sankuangOwnerIndex` | `xunchen_zu_sankuang_ownerIndex` | 3 |
| `sankuangTargetIndex` | `xunchen_zu_sankuang_targetIndex` | 3 |
| `tanfengMissOwner` | `lujing_zu_tanfeng_missOwner` | 4 |
| `shijiName` | `zhoubuyi_shiji_name` | 6 |
| `mingfangOwnerIndex` | `jianggan_mou_mingfang_ownerIndex` | 3 |
| `xiaofanPickedId` | `pengyang_xiaofan_pickedId` | 9 |
| `xiaofanHolderIndex` | `pengyang_xiaofan_holderIndex` | 4 |
| `baoxiMode` | `dongzhuo_xing_baoxi_mode` | 9 |

> 注：上一批说「`sankuang*` 写在 `skillId: 'zhanghe_qiaobian_resume'` 的 context 里，属职责泄漏」是**误判**。
> 复查 `responses/control.ts:646-676` 与 `card-play.ts maybeSankuang`：三恇字段写在
> `askChooseTarget/askPickCard` 的实参对象里，skill id 是 `xunchen_zu_sankuang_target` / `_give`，
> 归属正确；`zhanghe_qiaobian_resume` 只出现在巧变自己的三处续接（`control.ts:611`、
> `respond-confirm.ts:306`、`auto-execute.ts:205`），与三恇无关。问题在工具，不在代码。

**另 4 个是跨技能共享，进白名单（125 → 129）**：

- `chenyaTargetIndex`：族王浑陈鸦与王伦族渐援共用同一段询问实现（`skill-use.ts:2743/2750` 两处写）。
- `xijueCost`：犒军式「少摸牌的代价」标记，岳进骁果与张辽突袭都读（`respond-batch.ts:796/821/853`）。
- `prepSkill`：准备阶段续接标记，9 个技能的询问共用（`shefu.ts:83` 消费）。
- `killDamage`：麒麟弓结算里「本次杀的伤害值」，写在闪响应链上、被 AI 读（`dodge-response.ts:473-499`）。

结果：带前缀 662 → **675**；白名单 125 → **129**；待还 42 → **37**；无归属 34 → **21**
（`OWNERLESS_BASELINE` 收紧到 21）；`RESUME_VERSION` 20 → 21。
37 里有 16 个是并行会话当天新增的闪武将字段（`jishan_*` 5、`xiangru_*` 6、`jinglei_*` 2、`zhuwei_*` 3、
`kj_cardId` 1），不计入本批。

验证：`tsc -b --force` 干净；`_context-keys-check` 十二条全绿；`_checks-skills-4`、`_checks-engine-rules`、
`_checks-ai*` 全过。

## 4.14 最后 20 个无归属收口（37 → 18，无归属 21 → 2）

剩下的 20 个分三类处理完，其中 11 个定了归属、8 个进白名单、1 个留待决策。

**11 个前缀化**（多为变异式写 `ctx.x = v`，读点少，逐个读过结算）

| 旧名 | 新名 | 处数 | 依据 |
|---|---|---|---|
| `ganglieSourceIndex` | `xiahoudun_ganglie_sourceIndex` | 12 | 刚烈三变体（`xiahoudun_ganglie`/`_jing_`/`_mou_`）共用 |
| `leijiTargetIndex` | `zhangjiao_leiji_targetIndex` | 5 | 雷击两变体共用；写 `respond.ts:2531`，经 `judge.ts:356` 的 extraContext 读 |
| `qizhiUserIndex` | `wangji_qizhi_userIndex` | 4 | 奇制两变体共用；写 `respond.ts:2762` |
| `jiaozhaoVirtualName` | `simayi_jing_jiaozhao_virtualName` | 3 | 矫诏修改二；写 `skill-resolve.ts:229` |
| `jieyuanDelta` | `lingju_jieyuan_delta` | 4 | 竭缘（灵雎）；写 `skill-resolve.ts:361`（背水后为 2） |
| `moukuiPenalty` | `fuwan_moukui_penalty` | 5 | 谋溃两变体；与已有 `fuwan_moukui_slashInfo` 同族 |
| `qiaobianMoveSource` | `zhanghe_jing_qiaobian_moveSource` | 5 | 巧变；与已有 `zhanghe_jing_qiaobian_moveDest` 配对 |
| `zundiMoveSource` | `cuiyan_zundi_moveSource` | 5 | 尊帝（崔琰）；与巧变共用 `pushFieldMoveDest` 等辅助函数 |
| `guanguHolderIndex` | `zhongyan_zu_guangu_holderIndex` | 4 | 观骨；与已有 `zhongyan_zu_guangu_kind` 同族 |
| `enyuanDonorIndex` | `fazheng_jie_enyuan_donorIndex` | 5 | 恩怨只有界法正（`fazheng_jie_enyuan`） |
| `fuqiNoRespond` | `quyi_fuqi_noRespond` | 7 | 伏骑（`quyi_fuqi`）；名字本来就带技能名，只是缺下划线对不上规则 |

**8 个进白名单（129 → 137）**

| 字段 | 归堆 |
|---|---|
| `baozuSkillId`、`baozuTargetIndex` | 暴卒是共享实现族：钟会族/钟琰族/钟繇族/钟毓族四家同一段（`damage-triggers.ts:955`） |
| `daojieCardId`、`daojieLockedSkillId` | 蹈节七族同一段（`card-play.ts:583` 写一次，`skill-side-effects.ts:57-65` 读） |
| `victimIndex` | 火攻展示、谋弈、借刀 三处共用，指「本次询问针对谁」 |
| `zhanjueUserIndex` | 决斗链（已在 `EXTRA_SHARED_ALLOW` 里） |
| `otherIndex` | 忘隙与慨公共用（`lidian-skills.ts:38`、`respond-confirm-cases.ts:1326/1344`） |
| `virtualTrickNoSelf` | 虚拟锦囊「不能选自己」的询问形状（`skill-asks-branches.ts:387/396/472`） |

**留待决策 1 个**：`xuanhuoFromIndex`——`PendingContext` 里有声明、`GamePage.tsx:3519` 有读，
但**没有任何写点**，而且那段 UI 判的技能 id `fazheng_xuanhuo_gain` 在全仓不存在（真名 `fazheng_jie_xuanhuo`），
眩惑引擎侧也没有「获得对方手牌」这一阶段。所以这个字段 + 那段 UI 是**死代码**，两条路：
删掉（推荐，通用选牌面板已能覆盖），或者补引擎阶段 + 改 id 让专用 UI 真的生效。

结果：带前缀 675 → **686**；白名单 129 → **137**；待还 37 → **18**；无归属 21 → **2**
（`OWNERLESS_BASELINE` 收紧到 2）；`RESUME_VERSION` 21 → 22。
18 里 17 个是并行会话新增的闪武将 / 斗地主字段（`jishan_*` 5、`xiangru_*` 6、`jinglei_*` 2、
`zhuwei_*` 3、`kj_cardId` 1），本批唯一遗留就是我方那个 `xuanhuoFromIndex`。

验证：`tsc -b --force` 干净；`_context-keys-check` 十二条全绿；`_checks-engine-rules`、`_checks-skills-1/2/4`、
`_checks-ai*`（含出招合法性）全过。

## 4.15 删掉眩惑那段死代码（字段 + UI 分支）

`xuanhuoFromIndex` 与 `GamePage.tsx` 里的专用面板一起删掉。证据：字段无任何写点；UI 判的
`fazheng_xuanhuo_gain` 在全仓不存在（眩惑真名 `fazheng_jie_xuanhuo`）；引擎侧没有「获得对方手牌」阶段。

删了三处：

1. `GamePage.tsx` 眩惑面板（43 行：从 `{/* 眩惑（法正）… */}` 到 `})()` 结束）；
2. 同文件通用选牌面板里的例外判断 `skillId !== 'fazheng_xuanhuo_gain'`（那个 id 永远不出现，例外是空的）；
3. `PendingContext.xuanhuoFromIndex` 声明，以及只被这段 UI 用的 `xuanhuoPicked` state。

要真做这个功能，样板就在紧邻的 `machao_mou_tieqi_gain` + `machao_mou_tieqi_victimIndex`：
引擎发询问、字段真有写点、UI 按真 id 分派——三件事齐了专用面板才有意义。

删完我方在 P2⑨ 上的欠账归零：当前待还 25 个全部是并行会话当天新增的闪武将 / 斗地主字段
（`pianchong_*` 3、`zunwei_target`、`cx_*` 4、`jinglei_targetIndex`、`jishan_*` 5、`xiangru_*` 6、
`zhuwei_*` 3、`kj_cardId`），无归属 2 → 6 也是这批（`cx_*` 写在 `zhenji-shan-skills.ts`、
`zunwei_target` 在 `guozhao-shan-skills.ts`、`jinglei_targetIndex` 在 `zhangjiao-shan-skills.ts`）。
`OWNERLESS_BASELINE` 按实际收紧到 6，并在下一轮由这批字段的作者补 `skillId` / 前缀后再降。

## 4.16 P2⑧ 收尾：把 index.ts 末尾的 5 个独立效果搬出（373 → 358 行）

`index.ts` 末尾还挂着 5 个与「装配」无关的独立效果，且 `export function` 与 `export {...} from`
两种出口混在一起，读的人得判断哪些是门面、哪些是实现。搬到新文件 `game-actions/skill-tail-effects.ts`：

| 函数 | 作用 |
|---|---|
| `restoreChuanwu` | 穿屋（张华）：回合结束恢复本回合失去的技能 |
| `expireBolan` | 止（博览）结束：失去借来的技能 |
| `yiliePair` | 义烈：找两张同色手牌（AI / 界面提示） |
| `startLipanBackfirePhase` | 离叛（许攸）：额外出牌阶段的同势力反制 |
| `expireTongxieMarks` | 同协（赵俨）：下一回合开始清「协」标记 |

`index.ts` 改为一行 `export { … } from './skill-tail-effects'`，仍做门面。新文件只 import 类型与
7 个函数，不再牵 `index` 的装配块。`SKILL_PACKAGE_DEPS` 与 `onGameActionsInit(...)` 保留在 `index.ts`——
那正是「装配点」该在的地方，挪走反而要在两个文件里各维护一份 45 个符号的 import 清单。

验证：`tsc -b --force` 对本批文件零错误（余下 2 条 `dengai-shan-skills.ts` 的 `pibi_*` 属并行会话在建字段）；
`_checks-skills-1` 全过。

## 4.17 P2⑩ 定位链收敛：四份优先级副本收成一个函数，两张表只剩例外

P2⑩ 原本的口号是「四表收成一张」，实际拆开看，**数据不需要合并，需要合并的是「怎么读」**。
普查后四张表的消费点都很集中（`archetypeOf`/`rolesOf`/`tagsOf`/`positionRoleOf` 各一个入口），
真正贵的是同一条派生链被写了四遍：

| 副本 | 位置 | 症状 |
|---|---|---|
| `roleOfGeneral` | `position-roles.ts` | `POSITION_ROLE_BY_ID[id] ?? LEGACY[GENERAL_ROLES[id][0]] ?? 'card'` |
| `hasPositionRoleSource` | 同文件 | 同一优先级再问一次「有没有来源」，两处要同步改 |
| `missingOf(...)` | `general-tables.ts` | `POSITION_ROLE_BY_ID[id] ?? GENERAL_ROLES[id]?.[0]`，少了 `LEGACY_ROLE_MAP` 投影 |
| 报表标注 | `_position-report.ts` / `_strength-report.ts` | 先 `hasPositionRoleSource` 再 `roleOfGeneral`，等于问两遍 |

现在只剩 `positionRoleOf(id) → { role, source: 'explicit' | 'derived' | 'fallback' }`，
`roleOfGeneral`/`hasPositionRoleSource` 删除，5 个调用点全部改走它（`source === 'fallback'` 即「缺数据」）。
`general-tables.ts` 的缺口口径改走 `hasRoleSource`（`GENERAL_ROLES` 或流派派生有一个即可）。

两张表同时瘦身（都是「与派生结果完全一致」的纯冗余，逐 id A/B 判定）：

1. `GENERAL_ROLES`：301 → 213（删 88，`.batch/p2-roles-redundancy.mjs` 现报 0 冗余）；留下的是
   205 条真例外（多定位/偏离流派）与 8 条「连流派都没有」的显式条目。
2. `POSITION_ROLE_BY_ID`：237 → 155（删 82，删掉的按值 support 19 / card 27 / blade 19 / control 12 / tank 5）。

**关键顺序坑**：必须先让 `positionRoleOf` 的派生读 `rolesOf`（含流派），再删定位表的冗余条目。
反过来做，那 88 个 id 会从 `blade`/`support` 掉进 `'card'` 兜底——脚本实测「若仍读 `GENERAL_ROLES[id][0]`，
217 个 id 会掉档」。另 4 条 `// GENERAL_ROLES 无主定位 → 显式按 card` 的注释随派生上线失真
（`guanqiujian`/`lidian_ji`/`sunchen_shi`/`zhenghun` 现在派生出 control/blade，值仍按历史兜底 card），
改成「流派派生 X → 历史兜底按 card，待复核」，不改值。

验证：`.batch/p2-roles-verify.mjs` 与 `.batch/p2-position-verify.mjs` 都拿 `git show HEAD:` 的旧表逐 id 比对，
排除「HEAD 之后并行会话新增」的 id 后**差异 0**（未排除的 6–7 条全是闪/谋新将拿回派生值，属改善）。
`tsc -b --force` 干净；`_checks-core` / `_checks-skills-4` / `_checks-skills-4b` 全过；
`_archetypes-check` 新增断言「定位表不写与流派派生一致的条目」通过。
`_checks-skills-4` 里「三名新武将均有定位」原先判 `!!POSITION_ROLE_BY_ID[id]`，改用 `positionRoleOf(id).source`
（`xizhicai_mou` 的覆盖条目因与派生一致被删后，旧写法会假红）。
余下红项都属并行会话在建的闪武将：`_archetypes-check` 的条数/指纹基线（他们在加行，425 → 435 还在动）、
`_position-check` 的标签行数缺口、`_checks-ai-b` 的布阵缺口与技能登记——不是本批引入，等他们收口再对齐基线。
口径写进 [../design/data-general-calibration.md](../../design/data-general-calibration.md)「定位表与流派表的关系」。

## 4.18 P2⑪ 开刀：牌桌派生值出组件、观星浮层自立

`GamePage.tsx` 5,090 行的构成先摸清：组件体 ~1,450 行（33 个 `useState`、13 个 `useRef`、**0 个 `useMemo`/`useCallback`**），
JSX ~3,500 行；里面**只有 6 个自执行块**（合计 180 行），大头不是 IIFE 而是 52 个顶层的「逐技能响应块」
（合计 ~1,600 行，中位 15 行，>40 行的 8 个）。所以别按 IIFE 找切点，按「谁拥有这份 state」找。

本批两步，都是「行为不变、只搬位置」：

1. **派生值出组件 → `pages/game/selectors.ts`**（新文件，纯函数）：
   `sortHandCards`（手牌快照排序）、`handCardMetricsOf`（压缩度量 → `edge`/`band`/`listMode`）、
   `discardNeedOf`（弃牌缺口）、`handSelectionLimitOf`（可选张数上限）。后两个原先分别是一行三元与 55 行 IIFE，
   现在输入即参数。`handSelectionLimitOf` 把散落的 `if (activeSkillId === 'xxx') return N` 收成
   `SKILL_SELECT_LIMIT` 表（`MANY`=不限、`TWO`=两张、`NONE`=不选牌），新增技能只加一行。
   顺手删掉 `GamePage` 里已不再使用的 `getHandLimit` import。
2. **观星/罪论浮层 → `pages/game/panels/arrange-panel.tsx`**（新文件）：125 行块 + 4 个只被它读写的
   `useState`（顶列、底列、拖动中的牌、面板偏移）一起搬走，页面只剩 7 行：
   `{cond && <ArrangePanel ctx={pendingCtx(pendingResponse)} onConfirm={(...) => emit.respond(...)} />}`。
   两条老坑写进文件头注释：浮层必须 `createPortal` 到 `body`（行动坞的 `transform` 会生成包含块，
   把 `fixed` 压成行动坞大小）、重置用 `setTimeout(…, 0)` 不在渲染中 setState。

结果：`GamePage.tsx` 5,090 → **4,882 行**（−208）；`selectors.ts` 175 行、`arrange-panel.tsx` 156 行。

### 4.18.1 同批继续：装备区规则、无懈面板、手牌区

按同一判据再切三刀，`GamePage.tsx` 4,882 → **4,542 行**（累计 −548）：

| 搬走的东西 | 前 | 后 | 去哪 |
|---|---|---|---|
| 「装备区的牌能不能选」— 75 行 IIFE，12 条技能表 + 救主/急救/缓释/鬼道/贯石斧/谦雅/动虚 七种响应分支 | 75 | 24 | `selectors.ts` 的 `equipSelectFilterOf` / `equipCardsOf`（规则不再写在 JSX 里） |
| 无懈可击面板（谁有无懈、看破/龙魂转化、穷途/承启/盟谟/据守、侻失禁用） | 230 | 8 | `panels/negate-panel.tsx`（自带 `chengqiPick` state） |
| 手牌区（工具条 + 牌面/清单 + 装备区可选牌） | 91 | 25 | `hand-area.tsx`（纯展示，交互全走回调） |

两处类型坑（都已修好，记下来省下次）：

- `myFaction` 在页面里是 `Faction | null`（`faction` prop 可选），面板的 props 必须写成 `Faction | null`，
  不能照签名抄成 `Faction`。
- `PlayingCard.onPointerDown` 只收 `(e)`，而页面侧的 `startCardDrag(e, card)` 带第二参；
  手牌区的 props 要用 `ReactPointerEvent<HTMLDivElement>`（不是泛型 `Element`），否则回调赋值不过。
- tooltip 三件套是 `onEnter/onMove/onLeave`（`useTooltip` 的返回），不是 `enter/move/leave`。

现在 `pages/game/` 的分层：`display-parts`（武将/牌面）、`hand-area`（手牌区）、`skill-buttons`、
`selectors`（纯派生值 + 装备可选规则）、`panels/`（浮层）、`use-*.ts`（副作用），页面只留「编排」。

### 4.18.2 第三轮：中央区两块（行动单元面板、响应横幅文案）

中央区（`game-center`）现在只剩 162 行，是因为无懈面板已经搬走；剩下两个内联块各搬一处：

| 块 | 前 | 后 | 去哪 |
|---|---|---|---|
| 选择行动单元（第 1 回合先手只能选主帅、step 4/5 才指定边锋顺序、无可选时给「继续」） | 55 | 8 | `panels/action-unit-panel.tsx`（76 行） |
| 响应横幅：60 余个 `ResponseType` → 中文短句的查表 | 72 | 5 | `respond-desc.ts`（88 行，`pendingResponseDescOf`） |

`GamePage.tsx` 4,542 → **4,430 行**。累计 5,090 → 4,430（−660）。
横幅文案之所以单独成文件而不是塞进 `selectors.ts`：它是**文案数据**不是派生计算，右侧操作条也要用同一套措辞，
以后再加响应类型只改这一张表。

验证：`tsc -b --force` 对本批文件零错误（余 5 条仍是并行会话 `_checks-shan18.ts` 的 `BasicCardName.SLASH`）、
`vite build` 通过、doc-links 通过。

下一步的候选（按块大小）：中央区之外的「主动技能按钮区」84 行（`activeSkillId` 驱动，含确认/取消与铁索连环目标判定）、
底边带视角卡 31 行、然后才是操作坞里 40 余个 15 行上下的逐技能响应块——
后者建议一次性做成「响应块注册表」（一技能一文件 + 统一 props），单独一批做，别和别的混。
验证：`npx tsc -b --force` 对这三个文件零错误（余下报错是并行会话的 `_checks-shan18.ts` 与
`local-ai-play-tail.ts`）；`npx vite build` 通过（472 模块，42s）。

### 4.18.3 第四轮：主动技能按钮区（84 → 22 行）

这一块的脏不在行数，而在**七条置灰规则全写在 `title` 的嵌套三元里**：限定技已用、本回合已用、本大回合已用、
次数用完（含 `MAX_USES` 里 6 个例外与强壮艺「按目标各限一次」）、矫诏层数不够、引擎判定的 `blockedReason`、
诅授没有非基本牌。读按钮的人得从 `title` 反推「为什么点不动」，加一个技能就要再往里塞一层三元。

| 块 | 前 | 后 | 去哪 |
|---|---|---|---|
| 主动技能按钮区（`activeSkillId` 未激活时才显示） | 84 | 22 | `pages/game/view-skill-row.tsx`（138 行） |

- `skillButtonStateOf({ skill, general, generalIndex, gameState, rogueMode })` 是纯函数，返回
  `{ disabled, disabledNote, suffix, useCount, maxUses }`——**「能不能点 + 灰的原因 + 后缀」**一次给全，
  渲染层不再判任何规则；`MAX_USES` 从嵌套三元收成一张表（7 条）。
- 点击语义留在页面（`onSkillClick` / `onZhangbaClick`）：`clearSelection()` 之后，经典黄盖【苦肉】
  直接 `emit.useSkill`，其余 `setActiveSkillId(skill.id)`——这是「点了立刻结算」的领域例外，不属于按钮状态。
- 搬法上有个坑记下来：这一块**不能整段搬运后改字**就完事，`activeGeneral` → `general`、`activeSkillDefs` → `skills`
  这类改名会让 `isDisabled` 与 `usedXxx` 的关系散在 JSX 里。改成先抽纯函数、再让组件只做 map，
  和 `HEAD` 版逐条对过（`git show HEAD:client/src/pages/GamePage.tsx` 里同块在 84 行内，规则一字未增）。

`GamePage.tsx` 4,430 → **4,366 行**（累计 5,090 → 4,366，−724）。顺带清掉三个随之孤立的导入
（`conversionTag`、`generalHasSkill`/`skillBlockedReason`、`currentPhaseKey`）。

验证：`tsc -b --force` 对 `src/` 零错误、`vite build` 通过（36s）。

### 4.18.4 第五轮：底边带视角卡（32 行 IIFE + 22 行赈赡 IIFE）

视角卡原来是个**三重身份 IIFE**：`isDdz ? 地主/农民 : isPair ? 暖色方/冷色方 : rogueMode ? 我方上阵/敌方 : 主将/前锋`
——四种模式的身份叫法挤在一个嵌套三元里，改一种叫法要数括号。搬法是把「叫法」抽成 `roleLabelOf`，
卡片只管展示；**卡片不再知道自己下面挂几个按钮**，主动技能行与赈赡行改为 children 由页面传。

| 块 | 前 | 后 | 去哪 |
|---|---|---|---|
| 视角卡（头像/名字/身份/体力护甲） | 32 | 8 | `pages/game/view-card.tsx`（58 行，`ViewCard` + `roleLabelOf`） |
| 赈赡行（响应期技能，只在「需要使用基本牌」时可用） | 22 | 8 | `view-skill-row.tsx` 的 `ZhenshanRow` + `zhenshanReadyOf` |

赈赡没有并进 `ViewSkillRow` 的原因写在文件注释里：它是**响应侧**技能，判定输入是 `pendingResponse.type`
（5 种基本牌询问）而不是 `activeSkillId`，和出牌阶段那排按钮不是一类；续用同一套 `skillButtonStateOf`
反而要把两套判据混在一个函数里。

`GamePage.tsx` 4,366 → **4,329 行**（累计 5,090 → 4,329，−761）。再清掉一个孤立导入 `GENERAL_IMAGE`
（头像映射已跟着卡片走）。同一处还有个低级坑记下：`Set-Content -Raw` 的替换串按 `\r\n` 写，
而这批文件是 LF，替换静默不生效——删导入要按实际行尾来。

验证：`tsc -b --force` 对 `src/` 零错误、`vite build` 通过（54s）。

**判据（后续照这个切）**：一份 state 只被某段 UI 自己读写 → 该段就是独立组件；一份值只由别的值算出 → 进 `selectors.ts`。
按此清点，剩下的响应块 52 个里 8 个 >40 行（最大的是手牌区 380 行、无懈面板 115 行），
以及中央区（~385 行）与底边带（~290 行）两块；它们各自带本地 state（`yinghunTarget`、`jinjinPicked`、
`dengfengPicked`、`zongxuanPicked`、`aoeDirection`、`selectedEquipSlots`、`negateChengqiPick`…），
搬法同观星：state 跟着组件走，页面只留条件与回调。

## 4.19 P2⑪ 第六轮：操作坞做成「响应块注册表」（2,254 行 → 2 行 + 58 个块文件）

`GamePage` 里最后一块巨型结构是 `.action-dock` 里的 **59 个并列 `{cond && (...)}`**，共 2,254 行：
出牌按钮、技能询问面板、兜底「出牌/放弃」混在一起，中位 15 行、最大 346 行。清理方式不是继续逐块搬，
而是把它变成一张登记表：

| 位置 | 内容 |
|---|---|
| `pages/game/dock/context.ts` | `DockCtx`：一屏之内的只读快照 + 回调（72 字段），块只读不写 |
| `pages/game/dock/action-dock.tsx` | `<ActionDock ctx={dockCtx}/>`，按注册表顺序渲染 |
| `pages/game/dock/respond/*.tsx` | 58 个块，一块一文件，文件名前缀即 `ResponseType` |
| `pages/game/dock/respond/index.ts` | `RESPOND_BLOCKS`：顺序 = 原 DOM 顺序（兜底块必须在最后） |
| `pages/game/dock/respond/handled-types.ts` | 兜底块**不该接管**的类型集合（原来是 46 行 `!==` 清单） |
| `pages/game/dock/respond/respond-fallback.tsx` | 兜底块：`!HANDLED_RESPONSE_TYPES.has(type)`，3 行条件 |

`GamePage.tsx` 4,329 → **2,113 行**（累计 5,090 → 2,113，−2,977）。页面里只剩一处
`<ActionDock ctx={dockCtx} />` 和一段 40 行的 `dockCtx` 字面量。

**兜底块的手写清单已经漏了一项。** 用脚本把「兜底块排除的 46 个类型」和「各专属块守卫里声明的类型」
对了一遍：专属块声明 47 个，多出来的是 `SKILL_SHANGYI_PICK` —— 也就是尚义询问时，
**专属块和兜底块会同时渲染两层按钮**。这正是手写清单的结构性风险：加块时忘了回去补清单，
类型系统与构建都不会报，只有玩到那个技能才看得见。本次改造**保持现有行为**（集合取并集，
`SKILL_SHANGYI_PICK` 仍在集合里），把「是不是应该从兜底块里排掉」留给作者判断。

新增守卫 `checks/repo/_dock-registry-check.ts`（已登记进 `checks-manifest.json`，随 `npm run check` 跑）：
① 每块声明的类型都登记进 `handled-types`；② 同类型只允许一个块认领（`SKILL_PICK_CARD` 这类按
`skillId` 二次分流的进白名单）；③ `index.ts` 的导入/登记/文件数三者对齐——漏登记 = 块永远不渲染。

顺带修了 `checks/repo/_client-view-check.ts`：它原来断言 `GamePage.tsx` 里出现 `getHandLimit(...)` 与
`conversionTag(activeGeneral, skill.id)`，这两条在 4.18 的搬迁后已经指错了文件（规则进了 `selectors.ts`
与 `view-skill-row.tsx`），源码级检查因此假失败。现在改成按**规则所在文件**断言，并补一条「视角卡身份文案
只在 `view-card.tsx`」。

### 4.19.1 事故与恢复：一次 `rmSync` 把 58 个块文件删干净了

生成器设计成「先 `rmSync(respond/)` 再按页面里的块重新生成」。页面被替换成 `<ActionDock/>` **之后**
我又跑了一次生成器（想补几个字段），此时页面里已经找不到块 → 生成 0 个文件 → 58 个已生成的块全被删掉，
而它们的内容只存在于刚被替换掉的那 2,254 行里。

恢复办法与代价：

- 块内容从 `git show HEAD:client/src/pages/GamePage.tsx` 重新切一遍——**HEAD 与工作树并不一致**，
  差异逐条核对后只有三处：① 眩惑（`RespondSkillPickCardFazhengXuanhuoGain`，41 行）在之前的批次里已删，
  生成时跳过；② 观星块在 HEAD 里是 124 行内联版，工作树已换成 6 行的 `<ArrangePanel/>`，
  改为手写；③ 5 个 `PendingContext` 字段在 HEAD 后完成前缀化（`shifeiTried`→`guotu_jie_shifei_tried`、
  `receiverIndex`→`wangyi_miji_receiverIndex`、`dengfengTargetIndex`→`zhangliao_mou_dengfeng_targetIndex`、
  `maxHpLoss`→`weiyan_qimou_maxHpLoss`、`lostHp`→`sunjian_yinghun_lostHp`），在 `.batch/p2-dock-postfix.mjs`
  里统一改名。其余 56 块与 HEAD 逐字节同源（行数逐块比对一致）。
- 教训写在这里：**生成器不要在源已改写后再跑**；先 `--dry` 看块数，再 `--write`；产物一旦生成就先
  复制一份到 `.batch/` 备份。

### 4.19.2 生成器留下的四个坑（都已修，别再踩）

1. **对象字面量的键被当成变量**：`{ selectedCardIds: ... }` 被改写成 `{ dock.selectedCardIds: ... }`。
   改写正则要加 `(?![ \t]*:)`，且**不能**用 `\s*`——跨行的三元值（`? selectedCardIds\n : ...`）会被误判成键。
2. **块内局部变量与 ctx 别名撞名**：块里常有 `(c) => c.suit`、`const ctx = pendingCtx(...)`，
   所以别名不能叫 `c`、参数不能叫 `ctx`；最终用 `{ ctx: page }` + `const dock = page`。
3. **块内自带的导入要重新算相对深度**：块文件在 `pages/game/dock/respond/`，`../engine/x` 要变
   `../../../../engine/x`；`./game/display-parts` 变 `../../display-parts`。
4. **跨行 import 解析**：`ResponseType` 这类来自 `sgsoffline-shared` 的多行 import，只匹配单行会漏，
   导致守卫里用到却没导入。

## 5. 下一步（按成本排）

1. **113 个「无候选」**：写点在通用询问构造器里（`skill-asks*.ts`），技能 id 是变量不是字面量。做法是反向查——
   先看这个键被哪个 `registerSkillResponse` 的回调读，再顺着回调名找技能 id；机械但需要 113 × 读一次结算。
2. **56 个「候选待确认」**：挨个读结算确认归属，其中已知 5–8 个是共享族，应并入白名单而不是前缀化。
3. **2 个「可前缀化」**：已在本批合入（谋夏侯惇谋清俭的两个字段），见 §4。
4. 白名单里若有字段后续被证明其实是某技能私有，删白名单条目 + 前缀化，两条断言会立刻抓出来。
5. **41 个「无归属」**：技能私有站点已在 §4.6 补齐，常量/模板拼接已在 §4.7 补进工具；剩下的分两拨——
   一拨是 `skillId` 真是形参或局部函数返回值（`baozuSkillOf(owner)`、`zhuikongSkillOf` 这类），静态不可解；
   另一拨是压根不是 `context` 键（挂在 `effect.extra` 上，见 §4.7 末尾的 4 个），应当从 `PendingContext` 摘出去。
6. **共享实现族定前缀**：`daojieCardId`/`daojieLockedSkillId`（蹈节 7 族武将）、`ganglieSourceIndex`（刚烈三变体）、
   `sankuang*`（族荀谌三匡）——按 §4.2 的口径可以整体进白名单，但需要先确认「同名技跨武将」和「同技多变体」
   两种情形用同一个判据是否站得住。

> §4.9 已消化第 6 条的一部分（变体共享族改用武将 id 前缀），§4.10 消化了第 5 条里「变异式写/简写写」
> 那 6 个（没改工具，改成逐个读结算后手工归属）。剩下的 54 个：B 档 13（`opponentIndex`/`killTargetIndex`
> /`pindianStage` 这类要先判是不是协议词）、C 档 3、D 档 34（字面量写点散在 37 个函数，须逐点补 `skillId`）。

P2 主线状态：P2⑧（拆 `index.ts`）、P2⑨（`context` 前缀化，我方欠账已归零）、P2⑩（定位链收敛 + 两表瘦身）
均已收口；**P2⑪ 已推进六轮**（§4.18 / §4.18.1 / §4.18.2 / §4.18.3 / §4.18.4 / §4.19：派生值与装备规则进 `selectors.ts`、
观星与无懈浮层进 `panels/`、手牌区进 `hand-area.tsx`、行动单元面板与横幅文案各自独立、主动技能按钮区进
`view-skill-row.tsx`（置灰七条规则收进 `skillButtonStateOf`）、视角卡进 `view-card.tsx`、赈赡行进 `ZhenshanRow`，
操作坞 59 个响应块进 `pages/game/dock/` 注册表，
`GamePage` 5,090 → **2,113**）。P2⑪ 的「按 state 归属切 UI」到此收口：剩下的都是需要业务判断的
（`SkillDef` 派生、逐技能文案），不是结构问题。
另有几件等作者拍板：`SKILL_SHANGYI_PICK` 是否该从兜底块排掉（§4.19，当前保持现状）、
`checks/data/ctx-stage-probe.json`（陈旧快照，无生成器无人读）、
`public/audio/death/guohuanghou.ogg` 等孤儿音频、`guotu_shifei` 被三处 `hasSkill` 引用但只有 `guotu_jie_shifei`。

## 相关文档

- [../design/data-pending-context.md](../../design/data-pending-context.md) — 前缀规则、白名单口径、守卫与已还清单
- [2026-12-09-index-wiring.md](./2026-12-09-index-wiring.md) — 上一批（335 个改名、index 拆分）
- [2026-12-08-onboarding-review.md](./2026-12-08-onboarding-review.md) — 认知成本体检与 P2-⑨ 原始条目
