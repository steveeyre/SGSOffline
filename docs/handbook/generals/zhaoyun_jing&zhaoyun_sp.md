---
schema: 3
id: zhaoyun_jing
name: 赵云-竞 / SP赵云
status: auto-draft
sourceHash: f5356f32d1079b46f0fd1a18284badb783e6ae2d963564ebe9443cb3debc06e8
---

# 赵云-竞 / SP赵云（zhaoyun_jing）

## 形态详情

- 技能组：赵云-竞（zhaoyun_jing）、SP赵云（zhaoyun_sp）
- 定位：回复；直伤 / 技能直伤
- 合并形态数：2
- 审校优先级：7（变体（竞）；变体（SP））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：12 条操作逻辑
- 本文件源哈希：`f5356f32d107`
- 同族其他技能组（技能组不同，不合并）：[赵云（zhaoyun）](../generals/zhaoyun.md)、[势赵云（zhaoyun_shi）](../generals/zhaoyun_shi.md)、[界赵云（zhaoyun_jie）](../generals/zhaoyun_jie.md)、[神赵云（zhaoyun_shen）](../generals/zhaoyun_shen.md)、[闪赵云（zhaoyun_shan）](../generals/zhaoyun_shan.md)、[谋赵云（zhaoyun_mou）](../generals/zhaoyun_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 赵云-竞（zhaoyun_jing） | 4 / male / shu | `classic2013`、`balance`、`balance_ext` | 回复 | 龙胆、救主 | auto-draft |
| SP赵云（zhaoyun_sp） | 4 / male / qun | `brawl` | 直伤 / 技能直伤 | 龙胆、冲阵 | auto-draft |

### 赵云-竞（zhaoyun_jing）

- 定位：回复
- 体力/性别/势力：4 / male / shu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：竞（基武将：赵云（zhaoyun））
- 技能：龙胆（`zhaoyun_longdan`）、救主（`zhaoyun_jiuzhu`）

### SP赵云（zhaoyun_sp）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：SP（基武将：赵云（zhaoyun））
- 技能：龙胆（`zhaoyun_longdan`）、冲阵（`zhaoyun_sp_chongzhen`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhaoyun_jing.json`。

## 技能组与差异

### 龙胆（zhaoyun_longdan）

- 赵云-竞（zhaoyun_jing）、SP赵云（zhaoyun_sp） · `zhaoyun_longdan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可将【杀】当【闪】使用或打出，也可将【闪】当【杀】使用或打出。
  - 引用：实现 14 处（`src/engine/hand-tendency.ts`×3、`src/engine/game-actions/dodge-response.ts`×2、`src/engine/game-actions/card-play-tail.ts`×1 等 11 个文件）；AI 17 处（`src/engine/ai-forecast.ts`×4、`src/engine/ai-keep.ts`×2、`src/engine/ai-respond-helpers.ts`×2 等 9 个文件）；检查 5 处（`checks/engine/_checks-zhaoyun-jie.ts`×2、`checks/engine/_checks-engine-rules.ts`×1、`checks/engine/_checks-skills-1.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 救主（zhaoyun_jiuzhu）

- 赵云-竞（zhaoyun_jing） · `zhaoyun_jiuzhu`（被动技（passive）；濒死时（on_dying））
  - 权威描述：己方其他角色濒死时，若你体力>1，你可失去1点体力并弃一张牌，令其回复1点体力。
  - 引用：实现 3 处（`src/engine/game-actions/respond-confirm.ts`×1、`src/engine/hand-tendency.ts`×1、`src/modes/FightTheLandlord/landlord-draft.ts`×1）；AI 3 处（`src/engine/ai-forecast.ts`×1、`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/modes/FightTheLandlord/_checks-ddz.ts`×1）；登记：否
- 文本一致性：一致

### 冲阵（zhaoyun_sp_chongzhen）

- SP赵云（zhaoyun_sp） · `zhaoyun_sp_chongzhen`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你发动“龙胆”使用或打出一张手牌时，你可以获得对方的一张手牌或对对方造成1点伤害。若其因此失去了最后一张手牌或进入了濒死状态，你摸两张牌。
  - 引用：实现 7 处（`src/engine/game-actions/skill-core.ts`×3、`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/responses/direct-damage.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_checks-spec-optional-16.ts`×2、`checks/engine/_checks-zhaoyun-jie.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [赵云[桌游三国杀武将牌]（站点：抖音百科）](https://m.baike.com/wiki/%E8%B5%B5%E4%BA%91/21803951)
- [2] [三国杀3v3武将技能修改之后 谁最强？（站点：52pk三国杀专区）](https://sgs.52pk.com/xw/201311/5810068.shtml)
- [3] [三国杀赵云不同模式技能介绍（站点：搜狐）](https://www.sohu.com/a/342574448_120099903)
- [4] [三国杀SP赵云怎么用_三国杀SP赵云使用攻略（站点：3DM手游）](https://shouyou.3dmgame.com/gl/52758.html)
- [5] [SP武将赵云攻略文（站点：游讯网）](https://sanguosha.youxi.com/211282862/211290420/211384723.html)

### 救主

- 己方一名其他角色处于濒死状态时，你可以失去1点体力并弃置一张牌，然后该角色回复1点体力。（来源：[1]）
- 有角色濒死时，可自减1点体力并弃置一张牌，使该角色恢复1点体力；相当于透支桃子，摸到桃子后自己可以再恢复。（来源：[2]）
- 赵云四血、防御能力不错，救主的掉血成本有血量兜底；救人前先判断自己是否还有后续回血/防御资源。（来源：[2]）
- 救主属于牺牲自己血量换队友存活的辅助效果，搭配能回血或能给牌的队友可降低卖血压力。（来源：[3]）

### 卖血安全线

- 救主需要你体力大于1才能发动，掉血加弃牌是透支桃子式救援；自己血量偏低时不要连续救队友，避免双双濒死。（来源：[1]）

### 3V3赵云

- 龙胆为杀闪互转；救主在己方其他角色濒死时，失去1点体力并弃一张牌令其回复1点体力。（来源：[3]）

### 时机

- 发动龙胆使用或打出手牌后的第一时间、牌的效果结算之前；由闪转化而来的杀指定目标后立即执行，响应事件打出转化后的杀、闪后也立即执行。（来源：[4]）

### 补牌分配

- 优先冲阵抽关键牌；打掉对方最后一张手牌或将其打入濒死可再摸两张牌，手牌少的敌人配合古锭刀、诸葛连弩持续压制；杀与闪是赵云最需要的手牌。（来源：[4]）

### 龙胆

- 龙胆杀闪互转与冲阵联动，每次发动龙胆都有额外收益；对方无手牌时收益下降，出牌阶段装诸葛连弩可不间断打击与削弱对手。（来源：[5]）
- 冲阵在发动龙胆的同时触发，获得对方手牌或造成1点伤害；对手失最后一张手牌或进入濒死时自己再摸两张牌，注意留转化牌维持回合外的攻防节奏。（来源：[5]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（赵云-竞）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **时机 · 龙胆**（赵云-竞、SP赵云）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **复用 · 龙胆**（赵云-竞）：与 SP赵云 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 救主**（赵云-竞）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 救主**（赵云-竞）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 救主**（赵云-竞）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **定位**（SP赵云）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **复用 · 龙胆**（SP赵云）：与 赵云-竞 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 冲阵**（SP赵云）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyun_jing
```
