---
schema: 3
id: sundeng_jie
name: 界孙登
status: auto-draft
sourceHash: 1442b62ad36285c7192bbeea874de635e3dfbe334208bb8196a5e124d991b82c
---

# 界孙登（sundeng_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界孙登（sundeng_jie）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：9（变体（界）；长文本技能：匡弼）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`1442b62ad362`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 匡弼**：「匡弼」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界孙登（sundeng_jie） | 4 / male / wu | `brawl` | 牌差 / 多摸牌 | 匡弼 | auto-draft |

## 技能组与差异

### 匡弼（sundeng_jie_kuangbi）

- 界孙登（sundeng_jie） · `sundeng_jie_kuangbi`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以令一名其他角色将至多三张牌置于你的武将牌上直到本阶段结束（当你使用牌时，若“匡弼”牌中没有与此牌花色相同的牌，则你随机移去一张“匡弼”牌并摸一张牌，否则移去一张此花色的“匡弼”牌并与该角色各摸一张牌）。
  - 引用：实现 8 处（`src/engine/game-actions/wangyun-zu-skills.ts`×5、`src/engine/activation-preselect.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-24.ts`×2、`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界孙登）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 匡弼**（界孙登）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 匡弼**（界孙登）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 界孙登（sundeng_jie）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：匡弼（`sundeng_jie_kuangbi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sundeng_jie
```
