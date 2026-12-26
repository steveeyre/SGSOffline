---
schema: 3
id: wukuang
name: 吴匡
status: auto-draft
sourceHash: 526c3ef08fb22a13869aac7f95aa93012f96a089a1fc7b6502de1b9fbeda2406
---

# 吴匡（wukuang）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：吴匡（wukuang）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`526c3ef08fb2`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 联诛**：「联诛」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 吴匡（wukuang） | 4 / male / qun | `brawl` | 控制 / 影响手牌 | 联诛 | auto-draft |

## 技能组与差异

### 联诛（wukuang_lianzhu）

- 吴匡（wukuang） · `wukuang_lianzhu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段各限一次，你可以将手牌数调整至1/3/5，然后本回合无法调整手牌且使用最中间的牌无距离与次数限制。
  - 引用：实现 1 处（`src/engine/game-actions/wukuang-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-wukuang.ts`×3、`checks/engine/_checks-preselect-options.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（吴匡）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 联诛**（吴匡）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 联诛**（吴匡）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 联诛**（吴匡）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 吴匡（wukuang）

- 定位：控制 / 影响手牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：联诛（`wukuang_lianzhu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wukuang
```
