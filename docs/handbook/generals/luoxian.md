---
schema: 3
id: luoxian
name: 罗宪
status: auto-draft
sourceHash: ccce3b65f8f1564ea69747e4be09ccd4f6bddc2ed5fa01b328d755d56013d1fd
---

# 罗宪（luoxian）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：罗宪（luoxian）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`ccce3b65f8f1`
- 同族其他技能组（技能组不同，不合并）：[SP罗宪（luoxian_sp）](../generals/luoxian_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 带砺**：「带砺」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 罗宪（luoxian） | 4 / male / shu | `brawl` | 牌差 / 多摸牌 | 带砺 | auto-draft |

## 技能组与差异

### 带砺（luoxian_daili）

- 罗宪（luoxian） · `luoxian_daili`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：当你的手牌被展示时，你将此牌标记为“带砺”牌：1.“带砺”牌始终对所有角色可见；2.一名角色的回合结束时，若你的“带砺”牌数为偶数，你可以翻面，摸三张牌并展示之。
  - 引用：实现 5 处（`src/engine/game-actions/skill-core.ts`×3、`src/engine/game-actions/expansion-cards.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_checks-spec-optional-14.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（罗宪）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 带砺**（罗宪）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 带砺**（罗宪）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 罗宪（luoxian）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：带砺（`luoxian_daili`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luoxian
```
