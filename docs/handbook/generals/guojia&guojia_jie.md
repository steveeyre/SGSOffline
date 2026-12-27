---
schema: 3
id: guojia
name: 郭嘉 / 界郭嘉
status: auto-draft
sourceHash: 6a224e1ecc8678efab1ea708795a21e676537573ab148e3c69876cb46399c719
---

# 郭嘉 / 界郭嘉（guojia）

## 形态详情

- 技能组：郭嘉（guojia）、界郭嘉（guojia_jie）
- 定位：辅助 / 受伤补牌
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`6a224e1ecc86`
- 同族其他技能组（技能组不同，不合并）：[谋郭嘉（guojia_mou）](../generals/guojia_mou.md)、[SP郭嘉（guojia_sp）](../generals/guojia_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 郭嘉（guojia） | 3 / male / wei | `classic2013` | 辅助 / 受伤补牌 | 天妒、遗计 | auto-draft |
| 界郭嘉（guojia_jie） | 3 / male / wei | `balance`、`balance_ext`、`brawl` | 辅助 / 受伤补牌 | 天妒、遗计 | auto-draft |

### 郭嘉（guojia）

- 定位：辅助 / 受伤补牌
- 体力/性别/势力：3 / male / wei
- 将池：`classic2013`
- 变体关系：无
- 技能：天妒（`guojia_tiandu`）、遗计（`guojia_yiji`）

### 界郭嘉（guojia_jie）

- 定位：辅助 / 受伤补牌
- 体力/性别/势力：3 / male / wei
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（基武将：郭嘉（guojia））
- 副标签：防御/肉盾
- 技能：天妒（`guojia_jie_tiandu`）、遗计（`guojia_jie_yiji`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/guojia.json`。

## 技能组与差异

### 天妒（guojia_tiandu）

- 界郭嘉（guojia_jie） · `guojia_jie_tiandu`（被动技（passive）；判定时（on_judge））
  - 权威描述：当你的判定牌生效后，你可以获得之。
  - 引用：实现 12 处（`src/engine/general-meta.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/skill-asks.ts`×2 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 17 处（`checks/modes/Roguelike/_selfplay-roguelike.ts`×4、`checks/modes/TowerDefense/_checks-td-data.ts`×3、`checks/engine/_skill-confirm-policy.ts`×2 等 8 个文件）；登记：否
- 郭嘉（guojia） · `guojia_tiandu`（被动技（passive）；判定时（on_judge））
  - 权威描述：你的判定牌生效后，你可获得此牌。
  - 引用：实现 9 处（`src/engine/general-meta.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 14 处（`checks/modes/Roguelike/_selfplay-roguelike.ts`×4、`checks/modes/TowerDefense/_checks-td-data.ts`×3、`checks/modes/TowerDefense/_checks-td-battle-play.ts`×2 等 8 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 遗计（guojia_yiji）

- 界郭嘉（guojia_jie） · `guojia_jie_yiji`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到1点伤害后，你可以摸两张牌，然后你可以将至多两张手牌分配给其他角色。
  - 引用：实现 20 处（`src/engine/game-actions/damage-triggers.ts`×5、`src/engine/game-actions/guojia-skills.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×3 等 7 个文件）；AI 14 处（`src/engine/ai-damage.ts`×6、`src/engine/local-ai.ts`×4、`src/engine/ai-synergy.ts`×2 等 4 个文件）；检查 20 处（`checks/engine/_checks-engine-rules.ts`×4、`checks/engine/_checks-skills-1b.ts`×3、`checks/engine/_checks-skills-7.ts`×3 等 9 个文件）；登记：否
- 郭嘉（guojia） · `guojia_yiji`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：你受到1点伤害后，可观看牌堆顶两张牌，分别交给任意角色。
  - 引用：实现 10 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/game-actions/guojia-skills.ts`×2 等 6 个文件）；AI 7 处（`src/engine/ai-damage.ts`×3、`src/engine/local-ai.ts`×2、`src/engine/ai-synergy.ts`×1 等 4 个文件）；检查 15 处（`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-skills-7.ts`×3、`checks/engine/_checks-caoren.ts`×2 等 7 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀武将郭嘉攻略（三国杀OL）](https://www.sanguosha.com/news/20181219_1211_3220)
- [2] [三国杀基础之郭嘉要怎么玩（925G手游网）](https://m.925g.com/gonglue/88239.html)

### 定位

- 卖血补牌辅助，核心是把遗计牌及时送给当前回合能立即用牌的队友，而不是自己囤牌。（来源：[1]）

### 卖血安全线

- 3血时不要连续卖到1血；先确认对手没有补刀、队友有桃或救援，再主动吃伤害换遗计，绝不无脑卖血。（来源：[1]）

### 遗计给牌

- 优先给输出核心补杀/酒/决斗/连弩，给缺防御的队友补闪/桃/无懈；AOE 来临时可卖血把闪或无懈即时交给后位队友。（来源：[1]）

### 天妒

- 自己的判定牌（含八卦阵判定）尽量收下；需要改判时再留红桃/梅花，不为贪判定牌主动冒险。（来源：[1]）

### 形态差异

- 标郭嘉遗计牌即时给到手里，适合救 AOE 与即时响应；界郭嘉遗计牌扣在队友武将旁、下个摸牌阶段才获得，不能即时救命，应提前给关键牌并优先给下家/前置位能马上行动的队友。（来源：[1]）

### 遗计分配要按队友需求给

- 杀给菜刀武将、装备给孙尚香等装备收益将，必要时给对手废牌打乱节奏。（来源：[2]）

### 其他要点

- 面对 AOE 不必急着出闪，血量安全时可适当卖血帮队友补闪或无懈可击。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（郭嘉、界郭嘉）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 天妒**（郭嘉、界郭嘉）：判定前检查改判牌/花色；只为关键判定（乐/兵粮/闪电/八卦等）交牌。
- **结算 · 天妒**（郭嘉、界郭嘉）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **时机 · 遗计**（郭嘉、界郭嘉）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guojia
```
