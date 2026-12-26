---
schema: 3
id: jiangqin
name: 蒋钦
status: auto-draft
sourceHash: ac36724f9e7185ed425ec9a02ac3f8e32880554b2d9cf695cc75ef76dd7bc336
---

# 蒋钦（jiangqin）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：蒋钦（jiangqin）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`ac36724f9e71`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 尚义**：「尚义」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 尚义**：「尚义」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **代价取舍 · 俭衣**：「俭衣」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 蒋钦（jiangqin） | 4 / male / wu | `brawl` | 控制 / 影响手牌 | 尚义、俭衣 | auto-draft |

## 技能组与差异

### 尚义（jiangqin_shangyi）

- 蒋钦（jiangqin） · `jiangqin_shangyi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张牌，令一名有手牌的其他角色观看你的手牌，然后你观看其手牌，并获得其中的一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/skill-use.ts`×5、`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-2.ts`×2）；登记：否
- 文本一致性：一致

### 俭衣（jiangqin_jianyi）

- 蒋钦（jiangqin） · `jiangqin_jianyi`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，其他角色的回合结束时，若弃牌堆中有本回合因弃置而置入的防具牌，你选择一张获得之。
  - 引用：实现 3 处（`src/engine/turn-end-phase.ts`×2、`src/engine/game-actions/skill-asks.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-2.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（蒋钦）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 尚义**（蒋钦）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 尚义**（蒋钦）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 尚义**（蒋钦）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · 俭衣**（蒋钦）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 俭衣**（蒋钦）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 蒋钦（jiangqin）

- 定位：控制 / 影响手牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 副标签：牌差/偷牌
- 技能：尚义（`jiangqin_shangyi`）、俭衣（`jiangqin_jianyi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jiangqin
```
