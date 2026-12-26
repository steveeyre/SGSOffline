---
schema: 3
id: quyi
name: 麹义
status: auto-draft
sourceHash: 044b09b47b9dbff297453833c75687277d19cf8dd6809b9777cce8c162eb77b9
---

# 麹义（quyi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：麹义（quyi）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：7（无检查引用：伏骑）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`044b09b47b9d`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 骄恣**：「骄恣」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 麹义（quyi） | 4 / male / qun | `brawl` | 直伤 / 技能直伤 | 伏骑、骄恣 | auto-draft |

## 技能组与差异

### 伏骑（quyi_fuqi）

- 麹义（quyi） · `quyi_fuqi`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你使用【杀】或普通锦囊牌指定目标后，与你距离为1的其他角色不能响应此牌。
  - 引用：实现 3 处（`src/engine/game-actions/card-play.ts`×1、`src/engine/game-actions/skill-core.ts`×1、`src/engine/negate.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 骄恣（quyi_jiaozi）

- 麹义（quyi） · `quyi_jiaozi`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，当你造成或受到伤害时，若你的手牌数为全场唯一最多，此伤害+1。
  - 引用：实现 4 处（`src/engine/game-actions/quyi-skills.ts`×2、`src/engine/general-meta.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-engine-rules.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（麹义）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **机制 · 伏骑**（麹义）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 伏骑**（麹义）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **机制 · 骄恣**（麹义）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。

## 形态详情

### 麹义（quyi）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：伏骑（`quyi_fuqi`）、骄恣（`quyi_jiaozi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=quyi
```
