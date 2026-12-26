---
schema: 3
id: xiahoudun_mou
name: 谋夏侯惇
status: auto-draft
sourceHash: 780e990cc86d2fcf1ad1a4d04b685d7184271c1fb66fbb3e8de7b546fb9d3ebb
---

# 谋夏侯惇（xiahoudun_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋夏侯惇（xiahoudun_mou）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`780e990cc86d`
- 同族其他技能组（技能组不同，不合并）：[夏侯惇 / 夏侯惇-竞（xiahoudun）](../generals/xiahoudun&xiahoudun_jing.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 刚烈**：「刚烈」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 刚烈**：「刚烈」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **代价取舍 · 清俭**：「清俭」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 清俭**：「清俭」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋夏侯惇（xiahoudun_mou） | 4 / male / wei | `brawl` | 防御 / 肉盾 | 刚烈、清俭 | auto-draft |

## 技能组与差异

### 刚烈（xiahoudun_mou_ganglie）

- 谋夏侯惇（xiahoudun_mou） · `xiahoudun_mou_ganglie`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可以执行一项：1.弃置你或伤害来源的一张牌，若此牌为黑色，你执行选项2；2.对伤害来源造成1点伤害，若你与其手牌数相同，你执行选项1。
  - 引用：实现 8 处（`src/engine/game-actions/responses/direct-damage.ts`×5、`src/engine/game-actions/xiahoudun-skills.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 3 处（`src/engine/ai-skill-option.ts`×2、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-4b.ts`×2、`checks/engine/_checks-spec-optional-15.ts`×2、`checks/repo/_media-check.ts`×1）；登记：否
- 文本一致性：一致

### 清俭（xiahoudun_mou_qingjian）

- 谋夏侯惇（xiahoudun_mou） · `xiahoudun_mou_qingjian`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：每轮每名角色限一次，当一名角色的仅一张牌被弃置后，你可以令其获得之，然后你摸一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/damage-triggers.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/direct-damage.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-4b.ts`×3、`checks/engine/_checks-spec-optional-15.ts`×2、`checks/engine/_skill-confirm-policy.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋夏侯惇）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 刚烈**（谋夏侯惇）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 刚烈**（谋夏侯惇）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 刚烈**（谋夏侯惇）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 清俭**（谋夏侯惇）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 清俭**（谋夏侯惇）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 清俭**（谋夏侯惇）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋夏侯惇（xiahoudun_mou）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：谋（基武将：夏侯惇（xiahoudun））
- 技能：刚烈（`xiahoudun_mou_ganglie`）、清俭（`xiahoudun_mou_qingjian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiahoudun_mou
```
