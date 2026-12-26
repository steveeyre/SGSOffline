---
schema: 3
id: chenqun_shi
name: 势陈群
status: auto-draft
sourceHash: 16d2bda73861ca26c080999ba2e1886784f2998e21f2727c19ed6a03a2f68ebd
---

# 势陈群（chenqun_shi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：势陈群（chenqun_shi）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：11（变体（势））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`16d2bda73861`
- 同族其他技能组（技能组不同，不合并）：[界陈群（chenqun）](../generals/chenqun.md)、[族陈群（chenqun_zu）](../generals/chenqun_zu.md)、[SP陈群（chenqun_sp）](../generals/chenqun_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 定品**：「定品」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **代价取舍 · 法恩**：「法恩」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 法恩**：「法恩」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 势陈群（chenqun_shi） | 3 / male / wei | `brawl` | 辅助 / 条件补牌 | 定品、法恩 | auto-draft |

## 技能组与差异

### 定品（chenqun_shi_dingpin）

- 势陈群（chenqun_shi） · `chenqun_shi_dingpin`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每轮限一次，每回合结束时，你可以令本回合失去牌最多的一名角色摸两张牌。
  - 引用：实现 4 处（`src/engine/game-actions/sunquan-zhi-skills.ts`×3、`src/engine/game-actions/skill-core.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-23.ts`×4）；登记：否
- 文本一致性：一致

### 法恩（chenqun_shi_faen）

- 势陈群（chenqun_shi） · `chenqun_shi_faen`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合限两次，一名角色使用牌时，若上一张牌的使用者为你，你可以执行一项：【1】令其摸一张牌；【2】令其弃置一张牌。若如此做，本回合下一张牌被使用时，你令使用者额外执行另一项。
  - 引用：实现 4 处（`src/engine/game-actions/sunquan-zhi-skills.ts`×4）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-18.ts`×4、`checks/engine/_checks-spec-optional-29.ts`×2、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（势陈群）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 定品**（势陈群）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 定品**（势陈群）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 法恩**（势陈群）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 法恩**（势陈群）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 法恩**（势陈群）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 势陈群（chenqun_shi）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：势（未找到同名基武将，按独立卡处理）
- 技能：定品（`chenqun_shi_dingpin`）、法恩（`chenqun_shi_faen`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chenqun_shi
```
