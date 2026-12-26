---
schema: 3
id: caimao
name: 蔡瑁
status: auto-draft
sourceHash: 3592b972f132b3ed726185a7e260da0375fae84ca5e78a3dd76d09bfdede1276
---

# 蔡瑁（caimao）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：蔡瑁（caimao）
- 定位：直伤 / 属性传导
- 合并形态数：1
- 审校优先级：8
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`3592b972f132`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 佐练**：「佐练」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **卖血安全线 · 精舟**：「精舟」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 蔡瑁（caimao） | 4 / male / qun | `brawl` | 直伤 / 属性传导 | 佐练、精舟 | auto-draft |

## 技能组与差异

### 佐练（caimao_zuolian）

- 蔡瑁（caimao） · `caimao_zuolian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令至多体力值数名有手牌的角色各随机展示一张手牌，然后你可以用牌堆或弃牌堆中的火【杀】随机交换这些牌（若牌堆或弃牌堆中没有火【杀】，则改为用雷【杀】随机交换）。
  - 引用：实现 3 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/skill-state.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1）；登记：否
- 文本一致性：一致

### 精舟（caimao_jingzhou）

- 蔡瑁（caimao） · `caimao_jingzhou`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害时，你可以选择至多体力值数名角色，若这些角色已横置，则其重置，否则其横置。
  - 引用：实现 3 处（`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/game-actions/respond.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-10.ts`×2、`checks/engine/_checks-otherwise.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（蔡瑁）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 佐练**（蔡瑁）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 佐练**（蔡瑁）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 精舟**（蔡瑁）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **联动 · 精舟**（蔡瑁）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 蔡瑁（caimao）

- 定位：直伤 / 属性传导
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：佐练（`caimao_zuolian`）、精舟（`caimao_jingzhou`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caimao
```
