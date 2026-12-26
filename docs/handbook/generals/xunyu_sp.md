---
schema: 3
id: xunyu_sp
name: SP荀彧
status: auto-draft
sourceHash: c0b57c078b8ad073ac02216bcc934526dbc78a947409803e1b980b93031f2f4e
---

# SP荀彧（xunyu_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP荀彧（xunyu_sp）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：15（变体（SP））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`c0b57c078b8a`
- 同族其他技能组（技能组不同，不合并）：[界荀彧（xunyu）](../generals/xunyu.md)、[族荀彧（xunyu_zu）](../generals/xunyu_zu.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 迴策**：「迴策」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **卖血安全线 · 异合**：「异合」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 异合**：「异合」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **使用时机 · 赍志**：「赍志」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP荀彧（xunyu_sp） | 3 / male / qun | `brawl` | 直伤 / 技能直伤 | 迴策、异合、赍志 | auto-draft |

## 技能组与差异

### 迴策（xunyu_sp_huice）

- SP荀彧（xunyu_sp） · `xunyu_sp_huice`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以依次与两名不同的角色拼点，然后每次赢的角色各对另一次拼点中没赢的角色造成1点伤害。
  - 引用：实现 7 处（`src/engine/game-actions/xunyu-zu-luxun-skills.ts`×5、`src/engine/game-actions/pindian.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 6 处（`src/engine/local-ai-play-tail.ts`×5、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-xunyu-zu-luxun.ts`×5、`checks/engine/_checks-phase-limit-95.ts`×2）；登记：是
- 文本一致性：一致

### 异合（xunyu_sp_yihe）

- SP荀彧（xunyu_sp） · `xunyu_sp_yihe`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，回合内各限一次，当一名角色受到伤害时，若其与来源的体力值和手牌数大小关系：不同，此伤害+1；相同，双方各摸两张牌。
  - 引用：实现 1 处（`src/engine/game-actions/xunyu-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-xunyu-zu-luxun.ts`×1、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 赍志（xunyu_sp_jizhi）

- SP荀彧（xunyu_sp） · `xunyu_sp_jizhi`（锁定技（locked）；濒死时（on_dying））
  - 权威描述：锁定技，其他角色不能对你使用【桃】；当你每回合首次进入濒死状态时，你回复1点体力。
  - 引用：实现 3 处（`src/engine/game-actions/xunyu-sp-skills.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-xunyu-zu-luxun.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP荀彧）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 迴策**（SP荀彧）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 迴策**（SP荀彧）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 异合**（SP荀彧）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 异合**（SP荀彧）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 赍志**（SP荀彧）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 赍志**（SP荀彧）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **回复 · 赍志**（SP荀彧）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP荀彧（xunyu_sp）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：迴策（`xunyu_sp_huice`）、异合（`xunyu_sp_yihe`）、赍志（`xunyu_sp_jizhi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xunyu_sp
```
