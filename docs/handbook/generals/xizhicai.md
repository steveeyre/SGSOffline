---
schema: 3
id: xizhicai
name: 戏志才
status: auto-draft
sourceHash: cee6da23457af43fb730727998090a1b9bfb06dca6e1437e2fe988046de82446
---

# 戏志才（xizhicai）

## 形态详情

- 技能组：戏志才（xizhicai）
- 定位：辅助 / 受伤补牌
- 合并形态数：1
- 审校优先级：10
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`cee6da23457a`
- 同族其他技能组（技能组不同，不合并）：[谋戏志才（xizhicai_mou）](../generals/xizhicai_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 戏志才（xizhicai） | 3 / male / wei | `brawl` | 辅助 / 受伤补牌 | 天妒、先辅、筹策 | auto-draft |

### 戏志才（xizhicai）

- 定位：辅助 / 受伤补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 副标签：防御/团队保护
- 技能：天妒（`xizhicai_tiandu`）、先辅（`xizhicai_xianfu`）、筹策（`xizhicai_chouce`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xizhicai.json`。

## 技能组与差异

### 天妒（xizhicai_tiandu）

- 戏志才（xizhicai） · `xizhicai_tiandu`（被动技（passive）；判定时（on_judge））
  - 权威描述：当你的判定牌生效后，你可以获得之。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks.ts`×1、`src/engine/turn-judge-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_skill-confirm-policy.ts`×1）；登记：否
- 文本一致性：一致

### 先辅（xizhicai_xianfu）

- 戏志才（xizhicai） · `xizhicai_xianfu`（锁定技（locked）；on_game_start）
  - 权威描述：锁定技，游戏开始时，你选择一名其他角色。当该角色受到伤害后，你受到等量的伤害；当该角色回复体力后，你回复等量的体力。
  - 引用：实现 8 处（`src/engine/game-actions/responses/support.ts`×3、`src/engine/game-actions/setup.ts`×2、`src/engine/game-actions/skill-hooks.ts`×2 等 4 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-engine-rules.ts`×2）；登记：否
- 文本一致性：一致

### 筹策（xizhicai_chouce）

- 戏志才（xizhicai） · `xizhicai_chouce`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到1点伤害后，你可以进行一次判定，若结果为黑色，你弃置一名角色区域里的一张牌；若结果为红色，你令一名角色摸一张牌（若其为“先辅”角色，其改为摸两张牌）。
  - 引用：实现 8 处（`src/engine/general-meta.ts`×4、`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zero-assert.ts`×1、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【待君玄衣踏血来】负俗的天才-戏志才攻略（站点：三国杀官方社区）](https://club.sanguosha.com/thread-354827-1-1.html)
- [2] [三国杀戏志才 技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-215.html)

### 先辅

- 锁定技，游戏开始时选择一名其他角色；该角色受到伤害后你受到等量无来源非属性伤害，该角色回复体力后你回复等量体力。先辅一般选队友共患难，残局特殊情况也可辅敌做限制。（来源：[1]）
- 先辅让自己和一名角色共同患难，一般选择队友；特殊情况选敌人作为限制。（来源：[2]）
- 筹策判红补给先辅目标收益更高；判黑弃牌可拆场上延时锦囊，拆敌方关键装备助集火，拆自己的牌是最后选项。（来源：[2]）
- 可适当主动放弃防御或在先辅目标受伤时发动筹策，换取我方摸牌或限制敌人；先辅对象濒死被捞起前，注意自己会同步承担等量伤害。（来源：[2]）

### 筹策

- 受到1点伤害后可判定，黑色弃置一名角色区域里的一张牌，红色令一名角色摸一张牌（若为先辅角色则改为摸两张）。判红优先补给先辅队友，判黑拆敌方手牌、装备或延时锦囊。（来源：[1]）

### 天妒

- 判定牌生效后你可以获得之；可装备八卦阵主动刷判定摸牌。（来源：[1]）

### 卖血安全线

- 先辅对象血量过低时不要硬卖血，连带掉血可能双双濒死；筹策判黑拆牌前确认场上可拆目标，避免场上只有自己区域有牌时被迫拆自己的关键防御牌。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（戏志才）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 天妒**（戏志才）：判定前检查改判牌/花色；只为关键判定（乐/兵粮/闪电/八卦等）交牌。
- **结算 · 天妒**（戏志才）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **机制 · 先辅**（戏志才）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **回复 · 先辅**（戏志才）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 筹策**（戏志才）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 筹策**（戏志才）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 筹策**（戏志才）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 筹策**（戏志才）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xizhicai
```
