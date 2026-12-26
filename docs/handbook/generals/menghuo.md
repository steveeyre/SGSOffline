---
schema: 3
id: menghuo
name: 孟获
status: auto-draft
sourceHash: 23f6840c77e98dcdfae7b91863ad2cb2fe3725be958f6acdb00e686c6caad7a6
---

# 孟获（menghuo）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：孟获（menghuo）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：2
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`23f6840c77e9`
- 同族其他技能组（技能组不同，不合并）：[谋孟获（menghuo_mou）](../generals/menghuo_mou.md)、[SP孟获（menghuo_sp）](../generals/menghuo_sp.md)、[界孟获（menghuo_jie）](../generals/menghuo_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 蛮王**：「蛮王」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 蛮王**：「蛮王」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孟获（menghuo） | 4 / male / qun | `brawl` | 牌差 / 多摸牌 | 蛮王 | auto-draft |

## 技能组与差异

### 蛮王（menghuo_manwang）

- 孟获（menghuo） · `menghuo_manwang`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以将X张牌置于你的武将牌上，称为“蛮”，并依次执行前X项：1.获得技能“叛侵”；2.摸一张牌；3.回复1点体力；4.摸两张牌并失去技能“叛侵”。
  - 引用：实现 1 处（`src/engine/game-actions/zhongyan-zu-skills.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孟获）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 蛮王**（孟获）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **回复 · 蛮王**（孟获）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 孟获（menghuo）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：蛮王（`menghuo_manwang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=menghuo
```
