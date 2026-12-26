---
schema: 3
id: xunyu
name: 界荀彧
status: auto-draft
sourceHash: e2b34ebd64d7aabd20bd5ba2de31dc3dde41b3786726c612d7ee57fde5443438
---

# 界荀彧（xunyu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界荀彧（xunyu）
- 定位：辅助 / 受伤补牌
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`e2b34ebd64d7`
- 同族其他技能组（技能组不同，不合并）：[族荀彧（xunyu_zu）](../generals/xunyu_zu.md)、[SP荀彧（xunyu_sp）](../generals/xunyu_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 驱虎**：「驱虎」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **卖血安全线 · 节命**：「节命」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 节命**：「节命」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界荀彧（xunyu） | 3 / male / wei | `brawl` | 辅助 / 受伤补牌 | 驱虎、节命 | auto-draft |

## 技能组与差异

### 驱虎（xunyu_quhu）

- 界荀彧（xunyu） · `xunyu_quhu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以与一名体力值大于你的角色拼点，若你赢，则该角色对其攻击范围内你选择的一名角色造成1点伤害，否则其对你造成1点伤害。
  - 引用：实现 6 处（`src/engine/game-actions/card-play-tail.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/pindian.ts`×1 等 4 个文件）；AI 7 处（`src/engine/local-ai-play-tail.ts`×5、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-phase-limit-95.ts`×2）；登记：否
- 文本一致性：一致

### 节命（xunyu_jieming）

- 界荀彧（xunyu） · `xunyu_jieming`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到1点伤害后，你可以选择一项：1.令一名角色摸X张牌，然后其将手牌弃置至X张（X为其体力上限且至多为5）；2.令一名角色摸两张牌，然后若其手牌数小于体力上限，则你可以摸一张牌。
  - 引用：实现 13 处（`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/game-actions/options.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×2 等 9 个文件）；AI 7 处（`src/engine/ai-damage.ts`×3、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1 等 5 个文件）；检查 3 处（`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_legal-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界荀彧）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 驱虎**（界荀彧）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 驱虎**（界荀彧）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 驱虎**（界荀彧）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 节命**（界荀彧）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 节命**（界荀彧）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界荀彧（xunyu）

- 定位：辅助 / 受伤补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：防御/肉盾
- 技能：驱虎（`xunyu_quhu`）、节命（`xunyu_jieming`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xunyu
```
