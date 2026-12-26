---
schema: 3
id: dianwei_jie
name: 界典韦
status: auto-draft
sourceHash: 68d87c158b0f37bb3da054f5fab8341d1ed16fd047afde00c1ade7fe02d19684
---

# 界典韦（dianwei_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界典韦（dianwei_jie）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`68d87c158b0f`
- 同族其他技能组（技能组不同，不合并）：[谋典韦（dianwei_mou）](../generals/dianwei_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 强袭**：「强袭」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **使用时机 · 强袭**：「强袭」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **卖血安全线 · 狞恶**：「狞恶」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 狞恶**：「狞恶」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界典韦（dianwei_jie） | 4 / male / wei | `balance`、`balance_ext`、`brawl` | 直伤 / 技能直伤 | 强袭、狞恶 | auto-draft |

## 技能组与差异

### 强袭（dianwei_qiangxi）

- 界典韦（dianwei_jie） · `dianwei_jie_qiangxi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限两次，你可以受到1点伤害或弃置一张武器牌，对一名其他角色造成1点伤害（每名角色每阶段限一次）。
  - 引用：实现 14 处（`src/engine/general-meta.ts`×8、`src/engine/game-actions/skill-use.ts`×3、`src/engine/hand-tendency.ts`×1 等 5 个文件）；AI 7 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×2、`src/engine/ai-memory.ts`×1 等 4 个文件）；检查 4 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_variant-check.ts`×1、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

### 狞恶（dianwei_ninge）

- 界典韦（dianwei_jie） · `dianwei_jie_ninge`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，当一名角色每回合第二次受到伤害后，若受伤角色或伤害来源为你，你摸一张牌并弃置其场上一张牌。
  - 引用：实现 2 处（`src/engine/game-actions/dianwei-jie-skills.ts`×1、`src/modes/Roguelike/roguelike-campaigns.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界典韦）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 强袭**（界典韦）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 强袭**（界典韦）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 强袭**（界典韦）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · 狞恶**（界典韦）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 狞恶**（界典韦）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 狞恶**（界典韦）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界典韦（dianwei_jie）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / wei
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：强袭（`dianwei_jie_qiangxi`）、狞恶（`dianwei_jie_ninge`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dianwei_jie
```
