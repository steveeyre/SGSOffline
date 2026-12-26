---
schema: 3
id: zhangyi_sp
name: SP张翼
status: auto-draft
sourceHash: e304b7550993116b9475232fac3ba18c0c5283343ed8f05f52edb94cfbbd5643
---

# SP张翼（zhangyi_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP张翼（zhangyi_sp）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：12（变体（SP）；无检查引用：殿军）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`e304b7550993`
- 同族其他技能组（技能组不同，不合并）：[张翼（zhangyi）](../generals/zhangyi.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：SP张翼 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **卖血安全线 · 殿军**：「殿军」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **卖血安全线 · 亢锐**：「亢锐」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **使用时机 · 亢锐**：「亢锐」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP张翼（zhangyi_sp） | 4 / male / shu | `brawl` | 辅助 / 特殊辅助 | 殿军、亢锐 | auto-draft |

## 技能组与差异

### 殿军（zhangyi_sp_dianjun）

- SP张翼（zhangyi_sp） · `zhangyi_sp_dianjun`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，回合结束时，你受到1点伤害并执行一个额外的出牌阶段。
  - 引用：实现 2 处（`src/engine/hand-tendency.ts`×1、`src/engine/turn-advance.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 亢锐（zhangyi_sp_kangrui）

- SP张翼（zhangyi_sp） · `zhangyi_sp_kangrui`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当一名角色于其回合内首次受到伤害后，你可以摸一张牌并选择一项：1.其回复1点体力；2.其本回合下次造成的伤害+1。若如此做，当其于本回合造成伤害时，其本回合的手牌上限等于0。
  - 引用：实现 4 处（`src/engine/game-actions/zhangyi-sp-skills.ts`×2、`src/engine/game-actions/responses/support.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-3b.ts`×3、`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-skill-text.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP张翼）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 殿军**（SP张翼）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 亢锐**（SP张翼）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 亢锐**（SP张翼）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 亢锐**（SP张翼）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **回复 · 亢锐**（SP张翼）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP张翼（zhangyi_sp）

- 定位：辅助 / 特殊辅助
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：SP（基武将：张翼（zhangyi））
- 技能：殿军（`zhangyi_sp_dianjun`）、亢锐（`zhangyi_sp_kangrui`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangyi_sp
```
