---
schema: 3
id: huojun
name: 霍峻
status: auto-draft
sourceHash: 6e25e4b136a1761ad7258f4a6b749043371af6cacd8e191b62acd5e6bd7eb5ea
---

# 霍峻（huojun）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：霍峻（huojun）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`6e25e4b136a1`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/huojun.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 霍峻（huojun） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 竭御、伺攻 | auto-draft |

## 技能组与差异

### 竭御（huojun_jieyu）

- 霍峻（huojun） · `huojun_jieyu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，每轮限0.5次，你仅能将目标为你/其他角色的手牌当【无中生有】／【杀】使用。
  - 引用：实现 2 处（`src/engine/game-actions/zaozhi-skills.ts`×2）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 伺攻（huojun_sigong）

- 霍峻（huojun） · `huojun_sigong`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你使用牌后攻击范围、出牌阶段使用【杀】的限制次数、技能限制次数+0.1，你造成伤害后翻倍你一个技能的数值。
  - 引用：实现 1 处（`src/engine/game-actions/zaozhi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（霍峻）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 竭御**（霍峻）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **机制 · 伺攻**（霍峻）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 伺攻**（霍峻）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 霍峻（huojun）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：竭御（`huojun_jieyu`）、伺攻（`huojun_sigong`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huojun
```
