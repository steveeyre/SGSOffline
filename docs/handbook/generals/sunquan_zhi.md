---
schema: 3
id: sunquan_zhi
name: 志孙权
status: auto-draft
sourceHash: f750be8032bc69d5f937fee245447bf799f7e6f46ff0aa8c183d2e8fcfe52b0e
---

# 志孙权（sunquan_zhi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：志孙权（sunquan_zhi）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：10（长文本技能：镇舷）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`f750be8032bc`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 镇舷**：「镇舷」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 志孙权（sunquan_zhi） | 4 / male / wu | `brawl` | 牌差 / 多摸牌 | 承帆、镇舷 | auto-draft |

## 技能组与差异

### 承帆（sunquan_zhi_chengfan）

- 志孙权（sunquan_zhi） · `sunquan_zhi_chengfan`（锁定技（locked）；on_game_start）
  - 权威描述：锁定技，游戏开始时，你获得2个“志”（你至多拥有8个“志”）。摸牌阶段，你改为从牌堆或弃牌堆获得X张点数在6到5+X之间的牌（X为“志”的数量）。
  - 引用：实现 3 处（`src/engine/game-actions/sunquan-zhi-skills.ts`×2、`src/engine/turn-phase-flow.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-guojia-sp.ts`×1、`checks/engine/_checks-sunquan-zhi.ts`×1）；登记：否
- 文本一致性：一致

### 镇舷（sunquan_zhi_zhenxian）

- 志孙权（sunquan_zhi） · `sunquan_zhi_zhenxian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限X次（X为出牌阶段开始时“志”的数量），你可以重铸一张牌。若此牌与你本阶段以此法重铸过的牌点数相同，你获得一个“志”；若此牌与你本阶段以此法重铸的上一张牌点数相差1，你可以失去一个“志”并使用此牌，你以此法使用牌无距离和次数限制。
  - 引用：实现 5 处（`src/engine/game-actions/sunquan-zhi-skills.ts`×3、`src/engine/skill-limit.ts`×1、`src/engine/turn-action-phase.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-sunquan-zhi.ts`×9、`checks/engine/_checks-otherwise.ts`×2、`checks/engine/_checks-guojia-sp.ts`×1）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（志孙权）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 承帆**（志孙权）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 承帆**（志孙权）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 镇舷**（志孙权）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **目标 · 镇舷**（志孙权）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 镇舷**（志孙权）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 志孙权（sunquan_zhi）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 副标签：额外摸牌、菜刀/多刀
- 技能：承帆（`sunquan_zhi_chengfan`）、镇舷（`sunquan_zhi_zhenxian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunquan_zhi
```
