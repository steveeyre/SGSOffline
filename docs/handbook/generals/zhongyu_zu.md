---
schema: 3
id: zhongyu_zu
name: 族钟毓
status: auto-draft
sourceHash: e7c7b926c2b9b23013233ee5f4c6cf3bd02a55d789ae741be4623cbf6e719562
---

# 族钟毓（zhongyu_zu）

## 形态详情

- 技能组：族钟毓（zhongyu_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：11（变体（族））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`e7c7b926c2b9`
- 同族其他技能组（技能组不同，不合并）：[钟毓（zhongyu）](../generals/zhongyu.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族钟毓（zhongyu_zu） | 3 / male / wei | `brawl` | 牌差 / 多摸牌 | 捷谏、惶汗、保族 | auto-draft |

### 族钟毓（zhongyu_zu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：族（基武将：钟毓（zhongyu））
- 副标签：防御/团队保护、牌差/爆发式牌差
- 技能：捷谏（`zhongyu_zu_jiejian`）、惶汗（`zhongyu_zu_huanghan`）、保族（`zhongyu_zu_baozu`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhongyu_zu.json`。

## 技能组与差异

### 捷谏（zhongyu_zu_jiejian）

- 族钟毓（zhongyu_zu） · `zhongyu_zu_jiejian`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用非装备牌指定目标后，若此牌为你本回合使用的第 X 张牌（X 为此牌牌名字数），你可以令其中一名目标角色摸 X 张牌。
  - 引用：实现 3 处（`src/engine/game-actions/expansion-cards.ts`×2、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

### 惶汗（zhongyu_zu_huanghan）

- 族钟毓（zhongyu_zu） · `zhongyu_zu_huanghan`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到牌造成的伤害后，你可以摸伤害牌名字数张牌，弃置已损失体力值数张牌。然后若你本回合发动此技能的次数大于 1，你复原技能“保族”。
  - 引用：实现 5 处（`src/engine/game-actions/damage-triggers.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

### 保族（zhongyu_zu_baozu）

- 族钟毓（zhongyu_zu） · `zhongyu_zu_baozu`（限定技（limited）；濒死时（on_dying））
  - 权威描述：限定技，当一名同族角色进入濒死状态时，你可以令其横置并回复 1 点体力。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-3.ts`×3）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【武将攻略】族钟毓：汗流浃背的补牌能手（站点：TapTap）](https://www.taptap.cn/moment/463629959210994159)
- [2] [族钟毓攻略（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&ordertype=1&tid=1794341)

### 捷谏

- 当你使用非装备牌指定目标后，若此牌为本回合使用的第X张牌（X为此牌牌名字数），可令其中一名目标角色摸X张牌；无懈可击针对牌不产生目标，不触发捷谏，但会计入使用的牌数。（来源：[1]）

### 基本牌与锦囊牌字数只有1、2、4

- 第一张1字牌（杀/桃/酒）、第二张2字锦囊、第四张4字锦囊依次触发；杀给被攻击目标补牌，桃、酒、无中生有等可补自己。（来源：[1]）

### 惶汗

- 当你受到牌造成的伤害后，摸伤害牌名字数张牌，弃置已损失体力值数张牌；技能直接造成的伤害不触发惶汗。（来源：[1]）
- 本回合发动惶汗次数大于1，复原技能“保族”；保族为限定技，当同族角色进入濒死状态时令其横置并回复1点体力。（来源：[1]）
- 惶汗必须是牌造成的伤害才能触发，技能直接伤害无法发动；伤害牌字数为1、2、4三种，最大收益摸4弃1，最小摸1弃2，注意自身血量。（来源：[2]）
- 打出惶汗最大收益一般靠AOE卖血，通常不要装备藤甲放大被火属性伤害的风险；同一回合内需要发动两次惶汗才能刷新保族。（来源：[2]）

### 惶汗收益受伤害牌字数与自身血量影响

- 满血挨4字锦囊摸4弃1最优，残血挨杀摸1弃2最亏；发动前先看血线与手牌，手牌不充裕时不要硬发动。（来源：[1]）

### 保族

- 保族在同族队友濒死时发动，同族队友在己方阵容中时优先让自己先接到卖血，方便刷新保族。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族钟毓）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 捷谏**（族钟毓）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 惶汗**（族钟毓）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 惶汗**（族钟毓）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 保族**（族钟毓）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 保族**（族钟毓）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 保族**（族钟毓）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **联动 · 保族**（族钟毓）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **回复 · 保族**（族钟毓）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhongyu_zu
```
