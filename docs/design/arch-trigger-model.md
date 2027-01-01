# 技能挂载模型（谁在什么时点生效）

> 本文补的是 `arch-overview.md` 缺的那一层：**技能逻辑住在哪、在什么时点被调用、同一点上谁先谁后**。
> 12-07 的重构把武将逻辑从核心结算里搬了出去，搬法（锚点 + order）只记在 `docs/log/2026-12-07-engine-structure-review.md`
> 的施工日志里；那篇按日期写、允许过期，所以把结论固化到这里。锚点表由 `npm run map:anchors` 生成，不手写。

## 一、五种挂法

一个技能"生效"的方式只有五种，选错会导致**永远不触发**（没有编译错误，只有静默失效）。

| # | 挂法 | 写法 | 典型场景 | 实现位置 |
|---|---|---|---|---|
| 1 | 主动技 | `registerSkillHandler(skillId, handler)`，`handler(state, general, data: C2S_UseSkill)` | 出牌阶段玩家点技能、选目标、选牌后结算 | 武将自己的 `*-skills.ts` |
| 2 | 第二阶段 | `registerSkillOption(skillId, handler)`，`handler(state, general, pending, action)` | 确认之后还要再选一次（选项 / 二次选牌） | 同上，`options.ts` 收一部分 |
| 3 | 响应 | `registerSkillResponse(type, skillId, handler)` / `registerSkillResponseMatched(type, skillId, match, handler)` | 求闪、求桃、无懈、选牌、确认这类窗口 | 同上；`responses/` 按流派分文件 |
| 4 | 锚点钩子 | `registerXxxHook(stage, order, fn)` / `registerXxxHook(order, fn)` / `registerXxxHook(fn)` | 结算过程中被动生效：受伤后、濒死、阵亡、摸牌、失去牌 | 武将自己的包，**必须**走钩子 |
| 5 | 静态出口 | `export function maybeXxx(state, general, ...)` / `triggerXxx(...)` | 回合阶段的固定时点（准备 / 结束 / 弃牌） | 武将包导出，`turn-*` / `card-play` 直接调用（**遗留**） |

选择顺序：**能在窗口里被问到的走 1–3；在结算中间被动生效的走 4；只有回合阶段固定时点才用 5。**
第 5 种是历史形态（`turn-start-phase.ts` 等文件里仍有存量的 `maybe*` 调用），**新技能不要再加**：
新增一个"回合开始时的询问"，先看同类技能是否已有锚点可挂，没有就按 12-07 的批次方法开一个语义锚点并登记。

另有一种变体：核心需要一个被十几处静态引用的出口函数时（明哲 / 泥首 / 评荐），
**核心留同名空壳 + 包内 `initXxxHook` 注册实现**，调用点签名不变。这不是第六种挂法，是第 4 种在"调用点太多搬不动"时的落地方式。

登记写在哪：**目标态是自己包的模块求值时自登记**。`game-actions/index.ts` 的顶格登记已清空
（基线 0）；`skill-wiring.ts` 不再保留 `register*` 登记，只做模块依赖注入（`init*` / `setJudgeRunner`），响应处理器与 `autoExecute` 续接均由实现模块求值时自登记
（2026-12-09 从 index 搬出，见 [../log/2026-12-09-index-wiring.md](../log/2026-12-09-index-wiring.md)）。
已按自登记范式迁回的有：伤害钩子 / 伤害拦截钩子（在各技能包 `init*Skills` 中登记）、
`registerSkillOption`（`zhangjiao-zhi-skills.ts` 众信、`caoren-skills.ts` 解围、`guotu-jie-skills.ts` 急攻）、
全部 `registerSkillHandler`（分别落在 `zhangjiao-zhi-skills.ts` / `card-play-tail.ts` / `skill-resolve.ts` 求值时自登记）、
`registerDiscardBatchHook`（李严督粮，`respond-common.ts`），以及实现所在的 `skill-response.ts` 响应处理器、
`skill-asks.ts` / `skill-asks-branches.ts` / `card-play-tail.ts` / `respond-batch.ts` / `pindian.ts` 的响应处理器（模块求值时自登记）。
`skill-wiring.ts` 已无任何 `register*` 调用，只保留模块依赖注入（`init*` / `setJudgeRunner`）；响应处理器与 `autoExecute` 续接均已迁回实现模块自登记。
新技能请在自己的包里登记，`_skill-map-check.ts` 会拦"index.ts 登记变多"和"wiring 里长实现"。

## 二、为什么是"锚点"而不是事件总线

锚点就是结算函数里的一个**位置**。名字编码的是"相对位置"，不是领域概念：

- `afterDamageAliveJinjinSource` = 存活段里、矜谨来源侧那个位置；
- `afterDamageAliveShanzhuan` = 擅专之前那个位置；
- `ninge` / `fudou` 直接用技能名当位置。

之所以不合并成"受伤后"一个事件，是因为**顺序本身就是规则**：把辟田提到评荐之前、把邀名提到伤逝之前，结算结果就会变。
12-07 的日志里记了不止一次"合并锚点导致行为变化"的返工，所以现在的做法是**一个位置一个锚点**，用 `order` 显式排序。

代价要认：伤害侧有 21 个位置、濒死/阵亡侧有 15 组注册函数。看名字猜不出来是正常的——**不要猜，查表**。

约定：

- `order` 取 10 的倍数，新订阅者在该锚点末尾续一个更大的数；
- **不要改既有 order**，改了就是改结算顺序；
- 同一锚点内 order 必须唯一（相等时先后退化为模块求值顺序，`_skill-map-check.ts` 会拦）；
- 同一技能 id 只能在一个文件登记（重复登记会被 `Map.set` 静默覆盖，后加载的赢，同一检查会拦）。

## 三、锚点总表

由 `npm run map:anchors` 生成（唯一实现在 `client/checks/repo/_skill-map-check.ts --print-anchors`），
覆盖源码里**全部** `register*` 调用点：技能登记之外的少数是基础设施注册（AI 目标提供、自动执行续接），
一并列出是为了不漏。`首参` 是该调用的第一个字符串实参（阶段名 / 键），`order` 是紧随的数字实参；
两者都为 `—` 表示该注册函数不带位置或顺序（例如按回调集合触发的伤害钩子）。

<!-- BEGIN:anchors -->
| 注册函数 | 首参（阶段 / 键） | order | 文件 |
| --- | --- | --- | --- |
| `registerAbolishSlotHook` | — | — | `game-actions/liuhong-zhangbao-xiahouba-skills.ts` |
| `registerArmorIgnore` | — | — | `game-actions/lvbu-shen-skills.ts` |
| `registerAutoExecute` | — | — | `game-actions/brawl-phase-skills.ts` |
| `registerAutoExecute` | — | — | `game-actions/caojie-jie-skills.ts` |
| `registerAutoExecute` | — | — | `game-actions/lechen-zhanghu-skills.ts` |
| `registerAutoExecute` | — | — | `game-actions/liaohua-skills.ts` ×2 |
| `registerAutoExecute` | — | — | `game-actions/liuyao-skills.ts` |
| `registerAutoExecute` | — | — | `game-actions/luxun-mou-skills.ts` |
| `registerAutoExecute` | — | — | `game-actions/ruanji-skills.ts` ×2 |
| `registerAutoExecute` | `caiwenji_sp_discard_resume` | — | `game-actions/caiwenji-sp-skills.ts` |
| `registerAutoExecute` | `huaman_xiangzhen_settle` | — | `game-actions/huaman-skills.ts` |
| `registerAutoExecute` | `lukai_xuanzhu_settle` | — | `game-actions/respond-tail.ts` |
| `registerAutoExecute` | `shefu_resume` | — | `game-actions/respond-tail.ts` |
| `registerAutoExecute` | `zhoucang_jie_zhongyong_settle` | — | `game-actions/card-play-tail.ts` |
| `registerCardDeclaredHook` | — | — | `game-actions/brawl-card-skills.ts` |
| `registerCardDeclaredHook` | — | — | `game-actions/brawl-passive-new-skills.ts` ×5 |
| `registerCardDeclaredHook` | — | — | `game-actions/five-new-generals-skills.ts` |
| `registerCardDeclaredHook` | — | — | `game-actions/jiangwei-sp-skills.ts` |
| `registerCardDeclaredHook` | — | — | `game-actions/mou-new-batch-skills.ts` ×2 |
| `registerCardDeclaredHook` | — | — | `game-actions/sunluyu-sp-skills.ts` |
| `registerCardDeclaredHook` | — | — | `game-actions/xiahouhui-guohuai-hanfu-skills.ts` |
| `registerCardDeclaredHook` | — | — | `game-actions/yanjun-luxun-zhouyu-skills.ts` |
| `registerCardDeclaredHook` | — | — | `game-actions/zuti-luzhi-skills.ts` ×2 |
| `registerCardDiscardRedirectHook` | — | — | `game-actions/zaozhi-skills.ts` |
| `registerCardEnterDiscardFlushHook` | — | — | `game-actions/wangjun-shan-skills.ts` |
| `registerCardEnterDiscardHook` | — | — | `game-actions/wangjun-shan-skills.ts` |
| `registerCardGainHook` | — | — | `game-actions/brawl-hand-skills.ts` ×2 |
| `registerCardGainHook` | — | — | `game-actions/changxi-skills.ts` |
| `registerCardGainHook` | — | — | `game-actions/dongbai-skills.ts` |
| `registerCardGainHook` | — | — | `game-actions/ganfuren-skills.ts` |
| `registerCardGainHook` | — | — | `game-actions/jiangwei-sp-skills.ts` |
| `registerCardGainHook` | — | — | `game-actions/jiping-skills.ts` |
| `registerCardGainHook` | — | — | `game-actions/wangcan-skills.ts` |
| `registerCardGainHook` | — | — | `game-actions/wutugu-skills.ts` |
| `registerCardLostHook` | — | — | `game-actions/chengpu-jie-skills.ts` |
| `registerCardLostHook` | — | — | `game-actions/coop-new-skills.ts` |
| `registerCardLostHook` | — | — | `game-actions/feishi-skills.ts` |
| `registerCardLostHook` | — | — | `game-actions/liuling-yuanhuan-fuqian-yangzhi-skills.ts` |
| `registerCardLostHook` | — | — | `game-actions/luxun-mou-skills.ts` |
| `registerCardLostHook` | — | — | `game-actions/mou-new-batch-skills.ts` |
| `registerCardLostHook` | — | — | `game-actions/sunjun-skills.ts` |
| `registerCardLostHook` | — | — | `game-actions/sunliang-jie-skills.ts` |
| `registerCardLostHook` | — | — | `game-actions/sunquan-zhi-skills.ts` |
| `registerCardLostHook` | — | — | `game-actions/wannian-jiangwei-shen-skills.ts` |
| `registerCardLostHook` | — | — | `game-actions/wutugu-skills.ts` |
| `registerCardLostHook` | — | — | `game-actions/zhangni-skills.ts` |
| `registerCardLostHook` | — | — | `game-actions/zhangren-caofang-skills.ts` |
| `registerCardLostHook` | — | — | `game-actions/zu-zhuge-misc-skills.ts` |
| `registerCardLostHook` | — | — | `turn-discard-phase.ts` |
| `registerCardNullifiedHook` | — | — | `game-actions/brawl-card-skills.ts` |
| `registerCardPlayedHook` | — | — | `game-actions/lechen-zhanghu-skills.ts` |
| `registerCardPlayedHook` | — | — | `game-actions/wannian-jiangwei-shen-skills.ts` |
| `registerCardPlayedHook` | — | — | `game-actions/zhaoyun-mou-skills.ts` |
| `registerCardResolvedHook` | — | — | `game-actions/mou-new-batch-skills.ts` ×3 |
| `registerCardResolvedHook` | — | — | `game-actions/wukuang-skills.ts` |
| `registerCardResolvedHook` | — | — | `game-actions/zaozhi-skills.ts` |
| `registerCardResolvedHook` | — | — | `game-actions/zhangliao-shan-skills.ts` |
| `registerCardStateSyncHook` | — | — | `game-actions/brawl-card-skills.ts` |
| `registerCardStateSyncHook` | — | — | `game-actions/brawl-passive-new-skills.ts` ×2 |
| `registerCardStateSyncHook` | — | — | `game-actions/jiping-skills.ts` |
| `registerCardStateSyncHook` | — | — | `game-actions/pangtong-mou-skills.ts` |
| `registerCardStateSyncHook` | — | — | `game-actions/poison-skills.ts` |
| `registerCardStateSyncHook` | — | — | `game-actions/xunshu-zu-skills.ts` |
| `registerCardTargetedHook` | — | — | `game-actions/brawl-card-skills.ts` |
| `registerCardTargetedHook` | — | — | `game-actions/caojie-jie-skills.ts` |
| `registerCardTargetedHook` | — | — | `game-actions/dongyuan-skills.ts` |
| `registerCardTargetedHook` | — | — | `game-actions/mou-new-batch-skills.ts` |
| `registerCardTargetedHook` | — | — | `game-actions/zhangliang-skills.ts` |
| `registerCardTargetedHook` | — | — | `game-actions/zhugeguo-skills.ts` ×3 |
| `registerCardTargetsExpandedHook` | — | — | `game-actions/xiahouhui-guohuai-hanfu-skills.ts` |
| `registerCardTargetsExpandedHook` | — | — | `game-actions/zuti-luzhi-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/brawl-passive-new-skills.ts` ×7 |
| `registerCardUsedHook` | — | — | `game-actions/caozhen-sp-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/changxi-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/duanwei-zhangchunhua-sp-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/five-new-generals-skills.ts` ×5 |
| `registerCardUsedHook` | — | — | `game-actions/ganfuren-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/huanggai-mou-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/jiping-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/laiyinger-skills.ts` ×4 |
| `registerCardUsedHook` | — | — | `game-actions/lechen-zhanghu-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/liubian-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/liubiao-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/liuling-yuanhuan-fuqian-yangzhi-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/liuyao-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/liuzan-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/luxun-mou-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/lvdai-zhugeshan-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/mashu-mou-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/mou-new-batch-skills.ts` ×2 |
| `registerCardUsedHook` | — | — | `game-actions/shixie-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/sunluban-jie-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/wang-yang-zu-skills.ts` ×2 |
| `registerCardUsedHook` | — | — | `game-actions/wangyue-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/wannian-jiangwei-shen-skills.ts` ×2 |
| `registerCardUsedHook` | — | — | `game-actions/wutugu-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/xiahouhui-guohuai-hanfu-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/xing-dongyun-huangzhong-zhangrang-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/xuhuang-sp-skills.ts` ×2 |
| `registerCardUsedHook` | — | — | `game-actions/xunshu-zu-skills.ts` ×2 |
| `registerCardUsedHook` | — | — | `game-actions/yanjun-luxun-zhouyu-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/yuanshao-sp-skills.ts` ×3 |
| `registerCardUsedHook` | — | — | `game-actions/zaozhi-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/zhangte-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/zhangyi-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/zhongyan-zu-skills.ts` ×2 |
| `registerCardUsedHook` | — | — | `game-actions/zhongyao-sp-skills.ts` |
| `registerCardUsedHook` | — | — | `game-actions/zhugeguo-skills.ts` ×2 |
| `registerCardUsedHook` | — | — | `game-actions/zu-zhuge-misc-skills.ts` ×3 |
| `registerCardUseInterceptHook` | — | — | `game-actions/brawl-card-skills.ts` ×3 |
| `registerCardUseInterceptHook` | — | — | `game-actions/brawl-phase-skills.ts` ×3 |
| `registerCardUseInterceptHook` | — | — | `game-actions/brawl-state-skills.ts` |
| `registerCardUseInterceptHook` | — | — | `game-actions/feishi-skills.ts` |
| `registerCardUseInterceptHook` | — | — | `game-actions/five-new-generals-skills.ts` |
| `registerCardUseInterceptHook` | — | — | `game-actions/huangyueying-mou-skills.ts` |
| `registerCardUseInterceptHook` | — | — | `game-actions/laiyinger-skills.ts` ×3 |
| `registerCardUseInterceptHook` | — | — | `game-actions/mashu-mou-skills.ts` |
| `registerCardUseInterceptHook` | — | — | `game-actions/menghuo-mou-skills.ts` |
| `registerCardUseInterceptHook` | — | — | `game-actions/ruanji-skills.ts` |
| `registerCardUseInterceptHook` | — | — | `game-actions/simayi-sp-skills.ts` |
| `registerCardUseInterceptHook` | — | — | `game-actions/sunluban-jie-skills.ts` ×2 |
| `registerCardUseInterceptHook` | — | — | `game-actions/wukuang-skills.ts` |
| `registerCardUseInterceptHook` | — | — | `game-actions/wutugu-skills.ts` |
| `registerCardUseInterceptHook` | — | — | `game-actions/wuyi-skills.ts` |
| `registerCardUseInterceptHook` | — | — | `game-actions/yuanshao-sp-skills.ts` |
| `registerCardUseInterceptHook` | — | — | `game-actions/yujin-sp-skills.ts` |
| `registerCardUseInterceptHook` | — | — | `game-actions/zaozhi-skills.ts` ×5 |
| `registerCardUseInterceptHook` | — | — | `game-actions/zhongyao-sp-skills.ts` |
| `registerCardUseInterceptHook` | — | — | `game-actions/zu-zhuge-misc-skills.ts` ×2 |
| `registerCardUseUnavoidableHook` | — | — | `game-actions/liuqi-skills.ts` |
| `registerCardUseUnavoidableHook` | — | — | `game-actions/mou-new-batch-skills.ts` |
| `registerCardUseUnavoidableHook` | — | — | `game-actions/pangyu-xiahoushang-skills.ts` |
| `registerCardUseUnavoidableHook` | — | — | `game-actions/xing-dongyun-huangzhong-zhangrang-skills.ts` ×2 |
| `registerCardUseUnavoidableHook` | — | — | `game-actions/yujin-jie-skills.ts` |
| `registerCardUseUnavoidableHook` | — | — | `game-actions/zhangren-caofang-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 5 | `game-actions/chunyuqiong-mou-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 7 | `game-actions/chunyuqiong-mou-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 10 | `game-actions/zhuji-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 15 | `game-actions/chunyuqiong-mou-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 20 | `game-actions/simayi-shen-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 80 | `game-actions/zhugeguo-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 220 | `game-actions/brawl-passive-new-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 230 | `game-actions/brawl-passive-new-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 235 | `game-actions/liuhong-zhangbao-xiahouba-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 240 | `game-actions/brawl-passive-new-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 245 | `game-actions/zuti-luzhi-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 250 | `game-actions/brawl-passive-new-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 255 | `game-actions/xiahouhui-guohuai-hanfu-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 260 | `game-actions/brawl-passive-new-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 266 | `game-actions/yanjun-luxun-zhouyu-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 267 | `game-actions/yanjun-luxun-zhouyu-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 280 | `game-actions/liuhong-zhangbao-xiahouba-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 290 | `game-actions/simazhao-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 300 | `game-actions/liuhong-zhangbao-xiahouba-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 520 | `game-actions/brawl-phase-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 600 | `game-actions/luxun-mou-skills.ts` |
| `registerDamageAftershock` | `afterDamage` | 960 | `game-actions/zu-zhuge-misc-skills.ts` |
| `registerDamageAftershock` | `afterDamageAlive` | 10 | `game-actions/xujing-sp-skills.ts` |
| `registerDamageAftershock` | `afterDamageAlive` | 20 | `game-actions/xujing-sp-skills.ts` |
| `registerDamageAftershock` | `afterDamageAlive` | 30 | `game-actions/xujing-sp-skills.ts` |
| `registerDamageAftershock` | `afterDamageAlive` | 870 | `game-actions/laiyinger-skills.ts` |
| `registerDamageAftershock` | `afterDamageAlive` | 880 | `game-actions/laiyinger-skills.ts` |
| `registerDamageAftershock` | `afterDamageAlive` | 900 | `game-actions/dongzhao-skills.ts` |
| `registerDamageAftershock` | `afterDamageAlive` | 940 | `game-actions/huangyueying-mou-skills.ts` |
| `registerDamageAftershock` | `afterDamageAlive` | 950 | `game-actions/guanlu-skills.ts` |
| `registerDamageAftershock` | `afterDamageAlive` | 960 | `game-actions/zhangchangpu-skills.ts` |
| `registerDamageAftershock` | `afterDamageAlive` | 970 | `game-actions/yangxiu-yanbaihu-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 10 | `game-actions/simayi-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 20 | `game-actions/guojia-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 30 | `game-actions/caoxing-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 31 | `game-actions/zu-xun-lu-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 40 | `game-actions/xiahoudun-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 45 | `game-actions/yangyi-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 46 | `game-actions/huangzhong-shan-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 47 | `game-actions/liubei-shan-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 48 | `game-actions/zu-zhuge-misc-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 50 | `game-actions/caoren-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 53 | `game-actions/zhangliao-shan-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 60 | `game-actions/yangxiu-yanbaihu-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 260 | `game-actions/liuhong-zhangbao-xiahouba-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 270 | `game-actions/xiahouhui-guohuai-hanfu-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveAsk` | 300 | `game-actions/mou-new-batch-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveCard` | 10 | `game-actions/zhanghe-shan-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveCard` | 20 | `game-actions/lvbu-jie-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveCard` | 30 | `game-actions/caoying-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveCard` | 40 | `game-actions/caomao-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveCard` | 50 | `game-actions/simayi-shen-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveEarly` | 10 | `game-actions/zhangyi-sp-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveEarly` | 20 | `game-actions/wangguan-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveEarly` | 30 | `game-actions/wangyun-zu-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveJinjin` | 10 | `game-actions/qinlang-sp-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveJinjinSource` | 10 | `game-actions/qinlang-sp-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveShanzhuan` | 10 | `game-actions/caoshuang-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveShanzhuan` | 20 | `game-actions/zhujun-shan-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveTail` | 5 | `game-actions/huaman-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveTail` | 10 | `game-actions/lidian-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveTail` | 15 | `game-actions/sunliang-jie-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveTail` | 20 | `game-actions/huangquan-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveTail` | 30 | `game-actions/xunyou-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveTail` | 40 | `game-actions/litong-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveTail` | 45 | `game-actions/sunjun-skills.ts` |
| `registerDamageAftershock` | `afterDamageAliveTail` | 50 | `game-actions/zumao-skills.ts` |
| `registerDamageAftershock` | `afterDamageAny` | 2 | `game-actions/brawl-phase-skills.ts` |
| `registerDamageAftershock` | `afterDamageAny` | 10 | `game-actions/caoren-skills.ts` |
| `registerDamageAftershock` | `afterDamageAny` | 25 | `game-actions/zu-xun-lu-skills.ts` |
| `registerDamageAftershock` | `afterDamageAny` | 60 | `game-actions/lvbu-shen-skills.ts` |
| `registerDamageAftershock` | `afterDamageAny` | 65 | `game-actions/wangyun-zu-skills.ts` |
| `registerDamageAftershock` | `afterDamageAny` | 90 | `game-actions/wangling-xinxianying-skills.ts` |
| `registerDamageAftershock` | `afterDamageAny` | 110 | `game-actions/panghong-xiahoujie-skills.ts` |
| `registerDamageAftershock` | `afterDamageAny` | 270 | `game-actions/brawl-passive-new-skills.ts` |
| `registerDamageAftershock` | `afterDamageBoth` | 10 | `game-actions/fazheng-skills.ts` |
| `registerDamageAftershock` | `afterDamageBoth` | 20 | `game-actions/zhonghui-skills.ts` |
| `registerDamageAftershock` | `afterDamageBoth` | 30 | `game-actions/caochong-skills.ts` |
| `registerDamageAftershock` | `afterDamageBoth` | 40 | `game-actions/caorui-skills.ts` |
| `registerDamageAftershock` | `afterDamageBoth` | 50 | `game-actions/caorui-skills.ts` |
| `registerDamageAftershock` | `afterDamageBoth` | 900 | `game-actions/jiangwei-sp-skills.ts` |
| `registerDamageAftershock` | `afterDamageBoth` | 910 | `game-actions/jiangwei-sp-skills.ts` |
| `registerDamageAftershock` | `afterDamageBoth` | 920 | `game-actions/jiangwei-sp-skills.ts` |
| `registerDamageAftershock` | `afterDamageBoth` | 930 | `game-actions/jiangwei-sp-skills.ts` |
| `registerDamageAftershock` | `afterDamageBoth` | 8800 | `game-actions/tadun-skills.ts` |
| `registerDamageAftershock` | `afterDamageBothTail` | 10 | `game-actions/quancong-skills.ts` |
| `registerDamageAftershock` | `afterDamageBothTail` | 60 | `game-actions/sima-hui-skills.ts` |
| `registerDamageAftershock` | `afterDamageCard` | 10 | `game-actions/wenyang-sp-skills.ts` |
| `registerDamageAftershock` | `afterDamageCard` | 20 | `game-actions/zhuji-skills.ts` |
| `registerDamageAftershock` | `afterDamageCard` | 30 | `game-actions/skill-asks-branches.ts` |
| `registerDamageAftershock` | `afterDamageCard` | 45 | `game-actions/coop-new-skills.ts` |
| `registerDamageAftershock` | `afterDamageCard` | 46 | `game-actions/liuqi-sp-skills.ts` |
| `registerDamageAftershock` | `afterDamageCard` | 55 | `game-actions/coop-new-skills.ts` |
| `registerDamageAftershock` | `afterDamageCardPost` | 10 | `game-actions/mazhong-skills.ts` |
| `registerDamageAftershock` | `afterDamageCardPost` | 20 | `game-actions/manchong-skills.ts` |
| `registerDamageAftershock` | `afterDamageChuanwu` | 10 | `game-actions/zhanghua-skills.ts` |
| `registerDamageAftershock` | `afterDamagePitian` | 10 | `game-actions/zhenghun-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 8 | `game-actions/duanwei-zhangchunhua-sp-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 10 | `game-actions/yujin-mou-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 20 | `game-actions/caiwenji-jie-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 35 | `game-actions/zhangchunhua-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 36 | `game-actions/duanwei-zhangchunhua-sp-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 40 | `game-actions/huaxiong-jie-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 50 | `game-actions/litong-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 60 | `game-actions/weiyan-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 61 | `game-actions/lord-more-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 62 | `game-actions/coop-new-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 70 | `game-actions/chengong-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 80 | `game-actions/brawl-damage-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 90 | `game-actions/shefu.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 95 | `game-actions/lechen-zhanghu-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 240 | `game-actions/caojie-jie-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 250 | `game-actions/chentai-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 260 | `game-actions/dongyuan-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 500 | `game-actions/five-new-generals-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 510 | `game-actions/five-new-generals-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 600 | `game-actions/wangyue-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 880 | `game-actions/zaozhi-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 9000 | `game-actions/wutugu-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 9070 | `game-actions/wannian-jiangwei-shen-skills.ts` |
| `registerDamageAftershock` | `afterDamageSettled` | 9100 | `game-actions/zhongyan-zu-skills.ts` |
| `registerDamageAftershock` | `afterHp` | 10 | `game-actions/caomao-sp-skills.ts` |
| `registerDamageAftershock` | `afterHp` | 20 | `game-actions/caomao-sp-skills.ts` |
| `registerDamageAftershock` | `afterHp` | 30 | `game-actions/lvboshe-skills.ts` |
| `registerDamageAftershock` | `afterHp` | 40 | `game-actions/madai-xing-skills.ts` |
| `registerDamageAftershock` | `afterHp` | 50 | `game-actions/pangtong-skills.ts` |
| `registerDamageAftershock` | `afterHp` | 55 | `game-actions/coop-new-skills.ts` |
| `registerDamageAftershock` | `beforeDamageTakenAccrual` | 10 | `game-actions/jushou-skills.ts` |
| `registerDamageAftershock` | `fudou` | 10 | `game-actions/caoshuang-mou-skills.ts` |
| `registerDamageAftershock` | `ninge` | 10 | `game-actions/dianwei-jie-skills.ts` |
| `registerDamageAsHpLoss` | — | — | `game-actions/caoren-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/buzhi-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/guanhai-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/guanyu-sp-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/luxun-shan-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/menghuo-mou-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/weiyan-shi-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/wukuang-skills.ts` ×2 |
| `registerDamageHook` | — | — | `game-actions/wutugu-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/xumu-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/yuanshao-sp-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/zhangren-caofang-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/zhangyi-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/zhangyu-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/zhongyan-zu-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/zhuji-skills.ts` |
| `registerDamageHook` | — | — | `game-actions/zu-zhuge-misc-skills.ts` |
| `registerDamageInterceptHook` | — | — | `game-actions/buzhi-skills.ts` |
| `registerDamageInterceptHook` | — | — | `game-actions/jianggan-sp-skills.ts` |
| `registerDamageInterceptHook` | — | — | `game-actions/liubei-shan-skills.ts` |
| `registerDamageInterceptHook` | — | — | `game-actions/liuzhang-mou-skills.ts` |
| `registerDamageInterceptHook` | — | — | `game-actions/yangfeng-mou-skills.ts` |
| `registerDamageInterceptHook` | — | — | `game-actions/zhangjiao-shan-skills.ts` |
| `registerDamageInterceptHook` | — | — | `game-actions/zhangte-skills.ts` |
| `registerDamageModifyHook` | `amount` | 10 | `game-actions/cenhun-skills.ts` |
| `registerDamageModifyHook` | `amount` | 20 | `game-actions/quyi-skills.ts` |
| `registerDamageModifyHook` | `amount` | 30 | `game-actions/quyi-skills.ts` |
| `registerDamageModifyHook` | `amount` | 40 | `game-actions/chengji-skills.ts` |
| `registerDamageModifyHook` | `amount` | 56 | `game-actions/dengai-shan-skills.ts` |
| `registerDamageModifyHook` | `amount` | 60 | `game-actions/gongsunzan-mou-skills.ts` |
| `registerDamageModifyHook` | `amount` | 95 | `game-actions/brawl-card-skills.ts` |
| `registerDamageModifyHook` | `amount` | 120 | `game-actions/brawl-state-skills.ts` |
| `registerDamageModifyHook` | `amount` | 150 | `game-actions/five-new-generals-skills.ts` |
| `registerDamageModifyHook` | `amount` | 160 | `game-actions/five-new-generals-skills.ts` |
| `registerDamageModifyHook` | `amount` | 170 | `game-actions/huanggai-mou-skills.ts` |
| `registerDamageModifyHook` | `amount` | 180 | `game-actions/liuhong-zhangbao-xiahouba-skills.ts` |
| `registerDamageModifyHook` | `amount` | 245 | `game-actions/brawl-passive-new-skills.ts` |
| `registerDamageModifyHook` | `amount` | 260 | `game-actions/laiyinger-skills.ts` |
| `registerDamageModifyHook` | `gongqing` | 10 | `game-actions/panjun-skills.ts` |
| `registerDamageModifyHook` | `wushuang` | 10 | `game-actions/huanjie-skills.ts` |
| `registerDamageNatureAsk` | — | — | `game-actions/pangtong-skills.ts` |
| `registerDamageNatureAsk` | — | — | `game-actions/simazhao-skills.ts` |
| `registerDamagePreHook` | `convert` | 10 | `game-actions/shenpei-skills.ts` |
| `registerDamagePreHook` | `jinjian` | 10 | `game-actions/luotong-skills.ts` |
| `registerDamagePreHook` | `jinjian` | 20 | `game-actions/brawl-damage-skills.ts` |
| `registerDamagePreHook` | `yihe` | 10 | `game-actions/xunyu-sp-skills.ts` |
| `registerDamagePreHook` | `yihe` | 20 | `game-actions/lvdai-zhugeshan-skills.ts` |
| `registerDamagePreventedHook` | — | — | `game-actions/brawl-card-skills.ts` |
| `registerDamagePreventHook` | — | — | `game-actions/luji-skills.ts` |
| `registerDamagePreventHook` | `biejun` | 10 | `game-actions/sunquan-zhi-skills.ts` |
| `registerDamagePreventHook` | `gongqing` | 10 | `game-actions/panjun-skills.ts` |
| `registerDamagePreventHook` | `huaiyu` | 10 | `game-actions/luji-skills.ts` |
| `registerDamagePreventHook` | `jieyuan` | 10 | `game-actions/lingju-skills.ts` |
| `registerDamagePreventHook` | `keshou` | 10 | `game-actions/lukang-skills.ts` |
| `registerDamagePreventHook` | `keshou` | 60 | `game-actions/brawl-damage-skills.ts` |
| `registerDamagePreventHook` | `keshou` | 70 | `game-actions/brawl-damage-skills.ts` |
| `registerDamagePreventHook` | `lixun` | 0 | `game-actions/liubiao-skills.ts` |
| `registerDamagePreventHook` | `lixun` | 1 | `game-actions/duanwei-zhangchunhua-sp-skills.ts` |
| `registerDamagePreventHook` | `lixun` | 10 | `game-actions/lisu-skills.ts` |
| `registerDamagePreventHook` | `lixun` | 11 | `game-actions/duanwei-zhangchunhua-sp-skills.ts` |
| `registerDamagePreventHook` | `qingxi` | 10 | `game-actions/caoxiu-skills.ts` |
| `registerDamagePreventHook` | `tianxiang` | 10 | `game-actions/xiaoqiao-skills.ts` |
| `registerDamagePreventHook` | `weimu` | 5 | `game-actions/yujin-jie-skills.ts` |
| `registerDamagePreventHook` | `weimu` | 10 | `game-actions/jiaxu-skills.ts` |
| `registerDamagePreventHook` | `weimu` | 90 | `game-actions/zhugeguo-skills.ts` |
| `registerDamagePreventHook` | `weimu` | 210 | `game-actions/jiangwei-sp-skills.ts` |
| `registerDamagePreventHook` | `weimu` | 220 | `game-actions/jiangwei-sp-skills.ts` |
| `registerDamagePreventHook` | `weimu` | 230 | `game-actions/jiangwei-sp-skills.ts` |
| `registerDamagePreventHook` | `weimu` | 240 | `game-actions/sima-hui-skills.ts` |
| `registerDamagePreventHook` | `xiuhao` | 10 | `game-actions/dengzhi-skills.ts` |
| `registerDamagePreventHook` | `zhiman` | 10 | `game-actions/masu-skills.ts` |
| `registerDamagePreventHook` | `zhiman` | 30 | `game-actions/xing-dongyun-huangzhong-zhangrang-skills.ts` |
| `registerDeathAfterDiscardHook` | — | 10 | `game-actions/zhugeliang-sp-skills.ts` |
| `registerDeathAskHook` | — | 10 | `game-actions/pangtong-sp-skills.ts` |
| `registerDeathAskHook` | — | 20 | `game-actions/caoshuang-skills.ts` |
| `registerDeathAskHook` | — | 26 | `game-actions/zhugedan-shan-skills.ts` |
| `registerDeathAskHook` | — | 27 | `game-actions/zhugedan-shan-skills.ts` |
| `registerDeathAskHook` | — | 30 | `game-actions/yanghuiyu-hongyi-skills.ts` |
| `registerDeathAskHook` | — | 40 | `game-actions/laiyinger-skills.ts` |
| `registerDeathAskHook` | — | 60 | `game-actions/laiyinger-skills.ts` |
| `registerDeathBeforeDiscardHook` | — | 10 | `game-actions/caoying-skills.ts` |
| `registerDeathBeforeDiscardHook` | — | 20 | `game-actions/caomao-sp-skills.ts` |
| `registerDeathBeforeDiscardHook` | — | 30 | `game-actions/zhangjiao-shan-skills.ts` |
| `registerDeathKillerAfterAskHook` | — | 10 | `game-actions/sunjian-shan-skills.ts` |
| `registerDeathKillerRewardHook` | — | 10 | `game-actions/wenyang-skills.ts` |
| `registerDeathKillerRewardHook` | — | 900 | `game-actions/weiyan-shi-skills.ts` |
| `registerDeathRecordedHook` | — | 10 | `game-actions/simayi-shen-skills.ts` |
| `registerDeathRecordedHook` | — | 40 | `game-actions/brawl-state-skills.ts` |
| `registerDeathRecordedHook` | — | 60 | `game-actions/yangfeng-skills.ts` |
| `registerDeathRecordedHook` | — | 65 | `game-actions/lord-more-skills.ts` |
| `registerDeathRecordedHook` | — | 100 | `game-actions/zuti-luzhi-skills.ts` |
| `registerDeathRecordedHook` | — | 150 | `game-actions/liuhong-zhangbao-xiahouba-skills.ts` |
| `registerDeathSelfAskHook` | — | 10 | `game-actions/caiwenji-jie-skills.ts` |
| `registerDeathSelfAskHook` | — | 20 | `game-actions/bulianshi-skills.ts` |
| `registerDeathSelfAskHook` | — | 35 | `game-actions/xiahouhui-guohuai-hanfu-skills.ts` |
| `registerDeathSelfAskHook` | — | 40 | `game-actions/wangrong-skills.ts` |
| `registerDeathSelfAskHook` | — | 60 | `game-actions/laiyinger-skills.ts` |
| `registerDeckGrowHook` | — | — | `game-actions/jiangwei-sp-skills.ts` |
| `registerDelayedPindian` | `jianggan_sp_duibian` | — | `game-actions/jianggan-sp-skills.ts` |
| `registerDiscardBatchHook` | — | — | `game-actions/five-new-generals-skills.ts` |
| `registerDiscardBatchHook` | — | — | `game-actions/laiyinger-skills.ts` |
| `registerDiscardBatchHook` | — | — | `game-actions/liuzan-skills.ts` |
| `registerDiscardBatchHook` | — | — | `game-actions/respond-common.ts` |
| `registerDiscardBatchHook` | — | — | `game-actions/skill-core.ts` |
| `registerDiscardBatchHook` | — | — | `game-actions/treasures.ts` |
| `registerDiscardBatchHook` | — | — | `game-actions/wannian-jiangwei-shen-skills.ts` |
| `registerDiscardBatchHook` | — | — | `game-actions/zhuji-skills.ts` |
| `registerDrawAmountHook` | — | — | `game-actions/mou-new-batch-skills.ts` |
| `registerDrawAmountHook` | — | — | `game-actions/yuanshao-sp-skills.ts` |
| `registerDrawDoneHook` | — | — | `game-actions/simalang-skills.ts` |
| `registerDrawDoneHook` | — | — | `game-actions/sunjun-skills.ts` |
| `registerDrawDoneHook` | — | — | `game-actions/yuanshao-sp-skills.ts` |
| `registerDrawExtraHook` | — | — | `game-actions/pangtong-sp-skills.ts` |
| `registerDrawGainedHook` | — | — | `game-actions/caomao-sp-skills.ts` |
| `registerDrawGainedHook` | — | — | `game-actions/jiangwei-sp-skills.ts` |
| `registerDrawGainedHook` | — | — | `game-actions/xiahoudun-skills.ts` |
| `registerDrawSourceHook` | — | — | `game-actions/xuyou-skills.ts` |
| `registerDyingAskHook` | — | 10 | `game-actions/xiahourong-skills.ts` |
| `registerDyingAskHook` | — | 100 | `game-actions/wangcan-skills.ts` |
| `registerDyingDeathInterceptHook` | — | 30 | `game-actions/brawl-damage-skills.ts` |
| `registerDyingEntryHook` | — | 10 | `game-actions/xunyu-sp-skills.ts` |
| `registerDyingEntryHook` | — | 20 | `game-actions/xuncai-zu-skills.ts` |
| `registerDyingEntryHook` | — | 26 | `game-actions/lvdai-zhugeshan-skills.ts` |
| `registerDyingEntryHook` | — | 30 | `game-actions/brawl-active-new-skills.ts` |
| `registerDyingEntryHook` | — | 50 | `game-actions/zhugeguo-skills.ts` |
| `registerDyingQueueHook` | — | 10 | `game-actions/pangtong-skills.ts` |
| `registerDyingQueueHook` | — | 20 | `game-actions/chunyuqiong-mou-skills.ts` |
| `registerDyingQueueHook` | — | 25 | `game-actions/yanghuiyu-hongyi-skills.ts` |
| `registerDyingQueueHook` | — | 30 | `game-actions/yangfeng-mou-skills.ts` |
| `registerDyingQueueHook` | — | 35 | `game-actions/brawl-passive-new-skills.ts` |
| `registerDyingQueueHook` | — | 37 | `game-actions/brawl-passive-new-skills.ts` |
| `registerDyingQueueHook` | — | 38 | `game-actions/xing-dongyun-huangzhong-zhangrang-skills.ts` |
| `registerDyingQueueHook` | — | 40 | `game-actions/zhangyu-skills.ts` |
| `registerDyingQueueHook` | — | 95 | `game-actions/lord-more-skills.ts` |
| `registerDyingRescueAskHook` | — | 5 | `game-actions/zhangjiao-shan-skills.ts` |
| `registerDyingRescueAskHook` | — | 10 | `game-actions/caochong-skills.ts` |
| `registerDyingRescueAskTailHook` | — | 10 | `game-actions/wuguotai-skills.ts` |
| `registerDyingRescueAskTailHook` | — | 20 | `game-actions/zhaoang-skills.ts` |
| `registerDyingSoloRescueHook` | — | 10 | `game-actions/xunyu-sp-skills.ts` |
| `registerDyingStartHook` | — | 10 | `game-actions/zhaoyun-jie-skills.ts` |
| `registerDyingStartHook` | — | 20 | `game-actions/zhoutai-skills.ts` |
| `registerDyingStartHook` | — | 60 | `game-actions/futong-zhugedan-skills.ts` |
| `registerDyingStartHook` | — | 120 | `game-actions/brawl-passive-new-skills.ts` |
| `registerDyingStartHook` | — | 500 | `game-actions/weiyan-shi-skills.ts` |
| `registerDyingTailHook` | — | 10 | `game-actions/guojia-mou-skills.ts` |
| `registerDyingWanshaResolver` | — | 10 | `game-actions/jiaxu-skills.ts` |
| `registerEquipEnterHook` | — | — | `game-actions/zhugeguo-skills.ts` |
| `registerEquipLossVetoHook` | — | — | `game-actions/huangyueying-skills.ts` |
| `registerGeneralTriggerHook` | — | — | `game-actions/lechen-zhanghu-skills.ts` |
| `registerGeneralTriggerHook` | — | — | `game-actions/lvdai-zhugeshan-skills.ts` |
| `registerGeneralTriggerHook` | — | — | `game-actions/wang-yang-zu-skills.ts` |
| `registerGeneralTriggerHook` | — | — | `game-actions/zu-zhuge-misc-skills.ts` |
| `registerGiveCardsHook` | — | — | `game-actions/wutugu-skills.ts` ×2 |
| `registerHandCardGate` | `guqu` | — | `game-actions/zhugeliang-sp-skills.ts` |
| `registerHandCardGate` | `xiace` | — | `game-actions/chengong-sp-skills.ts` |
| `registerHandCardGate` | `yujin` | — | `game-actions/luxun-shan-skills.ts` |
| `registerHandCardGate` | `zhouyu_shan_xianger` | — | `game-actions/yanjun-luxun-zhouyu-skills.ts` |
| `registerHandIncreaseHook` | — | — | `game-actions/brawl-hand-skills.ts` |
| `registerHealHook` | — | — | `game-actions/ganfuren-skills.ts` |
| `registerHealHook` | — | — | `game-actions/laiyinger-skills.ts` |
| `registerHealHook` | — | — | `game-actions/lord-more-skills.ts` |
| `registerHealHook` | — | — | `game-actions/responses/support.ts` |
| `registerHealHook` | — | — | `game-actions/simalang-skills.ts` |
| `registerHealHook` | — | — | `game-actions/zhangren-caofang-skills.ts` |
| `registerHealHook` | — | — | `game-actions/zhongyan-zu-skills.ts` |
| `registerHealHook` | — | — | `game-actions/zhoufei-kongsheng.ts` |
| `registerHealPreHook` | — | — | `game-actions/brawl-passive-new-skills.ts` |
| `registerHealPreHook` | — | — | `game-actions/simayi-sp-skills.ts` |
| `registerHealPreHook` | — | — | `game-actions/yuanshao-sp-skills.ts` |
| `registerHongyiOwnerLookup` | — | — | `game-actions/yanghuiyu-hongyi-skills.ts` |
| `registerHpChangeHook` | — | — | `game-actions/feishi-skills.ts` |
| `registerHpChangeHook` | — | — | `game-actions/wutugu-skills.ts` |
| `registerHpChangeHook` | — | — | `game-actions/xunshu-zu-skills.ts` ×2 |
| `registerHpChangeHook` | — | — | `game-actions/xunyu-zu-luxun-skills.ts` |
| `registerHpChangeHook` | — | — | `game-actions/zhangyu-skills.ts` |
| `registerHpChangeHook` | — | — | `game-actions/zu-xun-lu-skills.ts` |
| `registerHpLostHook` | — | 10 | `game-actions/huanggai-skills.ts` |
| `registerHpLostHook` | — | 50 | `game-actions/zhoufei-kongsheng.ts` |
| `registerLegalTargetGuard` | `target` | — | `game-actions/huaman-skills.ts` |
| `registerLegalTargetGuard` | `target` | — | `game-actions/zhugeliang-skills.ts` |
| `registerLegalTargetGuard` | `trickTarget` | — | `game-actions/liuba-skills.ts` |
| `registerLostSkillCleanup` | — | — | `game-actions/yanghuiyu-hongyi-skills.ts` |
| `registerMingdingResolver` | — | — | `game-actions/zhangyu-skills.ts` |
| `registerNegateCanceledHook` | — | — | `game-actions/brawl-card-skills.ts` |
| `registerNegateCanceledHook` | — | — | `game-actions/mashu-mou-skills.ts` |
| `registerPhaseEndHook` | — | — | `game-actions/huangyueying-mou-skills.ts` |
| `registerPhaseEndHook` | — | — | `game-actions/wangcan-skills.ts` |
| `registerPhaseEndHook` | — | — | `game-actions/xunshu-zu-skills.ts` |
| `registerPhaseEndHook` | — | — | `game-actions/zu-xun-lu-skills.ts` |
| `registerPhaseEndHook` | — | — | `game-actions/zu-zhuge-misc-skills.ts` |
| `registerQuanfengLossHook` | — | 10 | `game-actions/yanghuiyu-skills.ts` |
| `registerRangeFreeHook` | — | — | `game-actions/huangyueying-skills.ts` |
| `registerRangeFreeHook` | — | — | `game-actions/mou-new-batch-skills.ts` |
| `registerRecastHook` | — | — | `game-actions/caoying-skills.ts` |
| `registerRecastHook` | — | — | `game-actions/sunquan-zhi-skills.ts` |
| `registerResponseCardUseHook` | — | — | `game-actions/card-play.ts` |
| `registerResponseCardUseHook` | — | — | `game-actions/expansion-cards.ts` |
| `registerResponseCardUseHook` | — | — | `game-actions/wang-yang-zu-skills.ts` |
| `registerResponseCardUseHook` | — | — | `game-actions/wutugu-skills.ts` |
| `registerResponseCardUseHook` | — | — | `game-actions/xunshu-zu-skills.ts` ×2 |
| `registerResponseCardUseHook` | — | — | `game-actions/zu-zhuge-misc-skills.ts` ×2 |
| `registerResponseTables` | — | — | `game-actions/index.ts` |
| `registerSkillUseCase` | — | — | `game-actions/brawl-active-new-skills.ts` ×5 |
| `registerSkillUseCase` | — | — | `game-actions/brawl-active-skills.ts` ×2 |
| `registerSkillUseCase` | — | — | `game-actions/guanlu-skills.ts` |
| `registerSkillUseCase` | — | — | `game-actions/jiangwei-sp-skills.ts` ×7 |
| `registerSkillUseCase` | — | — | `game-actions/laiyinger-skills.ts` ×3 |
| `registerSkillUseCase` | — | — | `game-actions/lord-more-skills.ts` ×2 |
| `registerSkillUseCase` | — | — | `game-actions/lord-skills.ts` |
| `registerSkillUseCase` | — | — | `game-actions/panghong-xiahoujie-skills.ts` |
| `registerSkillUseCase` | — | — | `game-actions/pangyu-xiahoushang-skills.ts` ×2 |
| `registerSkillUseCase` | — | — | `game-actions/skill-use.ts` |
| `registerSkillUseCase` | — | — | `game-actions/sunluban-sp-skills.ts` |
| `registerSkillUseCase` | — | — | `game-actions/use-case-registry.ts` |
| `registerSkillUseCase` | — | — | `game-actions/zhugeguo-skills.ts` ×2 |
| `registerSkillXVariable` | — | — | `game-actions/skill-x-builtins.ts` ×20 |
| `registerSkillXVariable` | — | — | `game-actions/skill-x.ts` |
| `registerSkillXVariable` | — | — | `game-actions/sunluban-sp-skills.ts` |
| `registerSkillXVariable` | — | — | `game-actions/zhangren-caofang-skills.ts` |
| `registerSkillXVariable` | — | — | `turn-finish.ts` |
| `registerSkillXVariable` | — | — | `turn-start-phase.ts` |
| `registerSlashConversion` | — | — | `game-actions/guanping-sp-skills.ts` |
| `registerSlashConversion` | — | — | `game-actions/liyixiejing-skills.ts` |
| `registerSlashConversion` | — | — | `game-actions/lvbu-shen-skills.ts` |
| `registerSlashConversion` | — | — | `game-actions/mashu-mou-skills.ts` |
| `registerSlashConversion` | — | — | `game-actions/zhaoyun-mou-skills.ts` |
| `registerSlashDodgedHook` | — | — | `game-actions/brawl-card-skills.ts` |
| `registerSlashDodgedHook` | — | — | `game-actions/mashu-mou-skills.ts` |
| `registerSlashDodgedHook` | — | — | `game-actions/mazhong-skills.ts` |
| `registerSlashDodgedHook` | — | — | `game-actions/wukuang-skills.ts` |
| `registerSlashDodgedHook` | — | — | `game-actions/zhangfei-sp-skills.ts` |
| `registerSlashSettledHook` | — | — | `game-actions/caozhen-sp-skills.ts` |
| `registerSlashSettledHook` | — | — | `game-actions/coop-new-skills.ts` ×2 |
| `registerSlashSettledHook` | — | — | `game-actions/futong-zhugedan-skills.ts` |
| `registerSlashSettledHook` | — | — | `game-actions/lechen-zhanghu-skills.ts` |
| `registerSlashSettledHook` | — | — | `game-actions/liuhong-zhangbao-xiahouba-skills.ts` |
| `registerSlashSettledHook` | — | — | `game-actions/lord-more-skills.ts` |
| `registerSlashSettledHook` | — | — | `game-actions/mou-new-batch-skills.ts` |
| `registerSlashSettledHook` | — | — | `game-actions/niufu-skills.ts` |
| `registerSlashSettledHook` | — | — | `game-actions/taishici-sp-skills.ts` |
| `registerSlashSettledHook` | — | — | `game-actions/wang-yang-zu-skills.ts` ×2 |
| `registerSlashSettledHook` | — | — | `game-actions/xiahouhui-guohuai-hanfu-skills.ts` |
| `registerSlashTargetsHook` | — | — | `game-actions/huangzu-skills.ts` |
| `registerSlashTargetsHook` | — | — | `game-actions/laiyinger-skills.ts` ×2 |
| `registerSlashTargetsHook` | — | — | `game-actions/mou-new-batch-skills.ts` |
| `registerSlashTargetsHook` | — | — | `game-actions/taishici-sp-skills.ts` |
| `registerSlashTargetsHook` | — | — | `game-actions/wangyue-skills.ts` |
| `registerSlashTargetsPreHook` | — | — | `game-actions/pangyu-xiahoushang-skills.ts` |
| `registerSlashUseConversion` | — | — | `game-actions/mashu-mou-skills.ts` |
| `registerSlashUseConversion` | — | — | `game-actions/zhaoyun-mou-skills.ts` |
| `registerSlashUsedHook` | — | — | `game-actions/wannian-jiangwei-shen-skills.ts` |
| `registerSlashUsedHook` | — | — | `game-actions/zuti-luzhi-skills.ts` |
<!-- END:anchors -->

## 四、找东西

```bash
npm run map:skills -- --id=zuifeng      # 按技能 id / 中文技能名 / 武将 id / 武将名查：登记、出口、提及文件
npm run map:skills -- --owners          # 登记全表：skillId → 中文名 → 武将 → 挂载方式 → 文件
npm run map:skills                      # 概览：包数、登记数、静态出口数、无登记的 id 数
npm run map:anchors                     # 刷新本文第三节
```

`--id` 有两种命中：**完整 id**（如 `caomao_sp_qianlong`）与**后缀片段**（如 `qianlong`——实现里常写成
`ctx.qianlongMax`、`confirmCaomaoQianlong`）。后者会把 `skill-asks.ts` 这类"按阶段分家"的文件也带出来。
提及文件会同时列出 `src/engine/` 与 `checks/`：改技能前先看已有断言落在哪一片。

## 五、新增一个技能的检查清单

1. 技能 id 必须已出现在 `generals.ts`（`_skill-id-check.ts` 拦拼写）；
2. 变体形态只写**中缀**：`<武将>_jie_<技能>` / `<武将>_jing_<技能>`，写成后缀不会被归一，会串到别的技能上；
3. 按第一节选挂法。被动生效的**只能**走第 4 种；核心文件（`damage` / `dying` / `legal-actions`）里出现
   `hasSkill` 会被 `_import-guard-check.ts` 拦下；
4. 新包登记进 `skill-packages.ts` 清单，并由 `skill-packs-load.ts` 或 `index.ts` 加载（`_skill-packages-check.ts` 拦孤儿包）；
5. 新锚点 / 新 order 之后跑一次 `npm run map:anchors`，否则 `_skill-map-check.ts` 会红。

## 六、出口动词与文件名约定

静态出口的前缀决定"要不要问"，不决定"谁调用"。选错前缀的代价不是编译错误，而是读代码的人
无法从名字判断这次调用会不会弹出询问。

| 前缀 | 什么时候用 | 返回 | 现状 |
| --- | --- | --- | --- |
| `maybe*` | 条件可能不成立；成立时要走询问或可选生效 | `void` / `boolean` | 存量最多（数量以源码 `export function maybe*` 为准） |
| `trigger*` | 条件已在挂载点判完，调用即必然生效 | `void` | 存量（其中部分返回 boolean，属待收口） |
| `apply*` / `consume*` / `gain*` / `reduce*` | 立即改状态，不产生 pending | `void` | — |
| `execute*` | 会 queue pending 并等待应答的交互流程 | `void` | — |

判据只有一条：**函数体里出现 `queuePending` / `pendingCtx` 才叫 `execute*`**，只有 `state.x = …`
的叫 `apply*`；而"要不要先问一句"决定 `maybe*` 还是 `trigger*`。同一个技能同时有询问版和必然版时，
`maybe*` 只留给询问版，否则调用点分不清哪一行会弹窗。

文件名：

- 技能包 = 一个武将一个文件，命名 `<武将 id>-skills.ts`（`sunjian-shan-skills.ts` 对应 id `sunjian_shan`
  去下划线连写）；闪 / 界 / 族等变体靠 id 前缀区分，不靠额外后缀。
  新增禁止，只有合并旧包时才删编号；`_skill-map-check.ts` 的断言 6 会拦新编号。
- `-tail` 的意思是"从同名文件里拆出来的一半"（`respond-tail.ts`、`card-play-tail.ts`），是搬迁过程的临时命名，
  新文件按职责命名，不要沿用。同类里已经收拾过一例：`skill-asks-b.ts` 的 `-b` 只表示"第二个文件"，
  2026-12-08 改名 `skill-asks-branches.ts`（说的是内容：询问分支），并把 `equipCountOf` / `reduceMaxHp` /
  `gainArmorPoints` 归到 `base.ts`、虚拟锦囊与借刀杀人的目标候选归到 `skill-candidates.ts`。

## 七、三个容易踩的坑

- **`pending.context` 是平铺大袋子**（字段以 `pending-context.ts` 为准，不在文档写死）：类型能拦住拼错，但拦不住"谁在用"。新字段请用
  `<skillId>` 前缀命名（如 `luotong_jinjian_attackerIndex`），这是后续把字段收成"每个技能一片"的前提。
- **`hasSkill` 的守卫只覆盖三个核心文件**：`damage-triggers.ts` / `card-play.ts` / `skill-resolve.ts` / `index.ts`
  里还有存量（`_import-guard-check.ts` 已改成只许降的棘轮），搬新逻辑时优先往外搬，不要再往里加。
- **静态出口没有 id**：`maybeXxx` / `triggerXxx` 靠函数名而不是 skillId 定位，改名等于换调用点。
  移动这类函数的检查办法是"新旧两版各跑一次同种子，`hashAgg` 一致"。

## 相关文档

- 目录与分层：[arch-overview.md](arch-overview.md)
- 结构债与搬迁方法（施工日志，按当时快照）：[../log/2026-12-07-engine-structure-review.md](../log/2026-12-07-engine-structure-review.md)
- 挂载点地图与断言：[../../client/checks/repo/_skill-map-check.ts](../../client/checks/repo/_skill-map-check.ts)
- 依赖方向守卫：[../../client/checks/engine/_import-guard-check.ts](../../client/checks/engine/_import-guard-check.ts)
