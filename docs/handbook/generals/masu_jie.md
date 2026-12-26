---
schema: 3
id: masu_jie
name: 界马谡
status: auto-draft
sourceHash: 2f0fb0a6cb3ae7d61f64d4a6229559b03d680a533087f697701c5919f68a6acf
---

# 界马谡（masu_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界马谡（masu_jie）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`2f0fb0a6cb3a`
- 同族其他技能组（技能组不同，不合并）：[谋马谡（masu_mou）](../generals/masu_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 散谣**：「散谣」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 散谣**：「散谣」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界马谡（masu_jie） | 3 / male / shu | `brawl` | 直伤 / 技能直伤 | 散谣、制蛮 | auto-draft |

## 技能组与差异

### 散谣（masu_sanyao）

- 界马谡（masu_jie） · `masu_sanyao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置任意张牌，对等量名除你以外全场体力值最大的角色各造成1点伤害。
  - 引用：实现 5 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/ai-play-skill-offers.ts`×4、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-4b.ts`×6、`checks/engine/_checks-phase-limit-95.ts`×2）；登记：否
- 文本一致性：一致

### 制蛮（masu_zhiman）

- 界马谡（masu_jie） · `masu_zhiman`（被动技（passive）；on_damage_dealt）
  - 权威描述：当你对其他角色造成伤害时，你可以防止此伤害，然后获得其区域里的一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/masu-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-spec-optional-24.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界马谡）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 散谣**（界马谡）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 散谣**（界马谡）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 散谣**（界马谡）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 制蛮**（界马谡）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **边界 · 制蛮**（界马谡）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界马谡（masu_jie）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：散谣（`masu_sanyao`）、制蛮（`masu_zhiman`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=masu_jie
```
