---
schema: 3
id: taishici_jie
name: 界太史慈
status: auto-draft
sourceHash: 88788b1e3dff101272ffe0f98b3a3505e88316e300c5b32b6f722eb5febc82ef
---

# 界太史慈（taishici_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界太史慈（taishici_jie）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`88788b1e3dff`
- 同族其他技能组（技能组不同，不合并）：[SP太史慈（taishici_sp）](../generals/taishici_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 天义**：「天义」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **发动时机 · 酣战**：「酣战」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界太史慈（taishici_jie） | 4 / male / wu | `brawl` | 菜刀 / 多刀 | 天义、酣战 | auto-draft |

## 技能组与差异

### 天义（taishici_tianyi）

- 界太史慈（taishici_jie） · `taishici_tianyi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以与一名其他角色拼点，然后你本回合根据拼点结果获得对应效果：若你赢，则你使用【杀】的次数上限+1、使用【杀】无距离限制、使用【杀】的目标数上限+1，否则你不能使用【杀】。
  - 引用：实现 9 处（`src/engine/game-actions/card-play-tail.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-passive-new-skills.ts`×1 等 6 个文件）；AI 9 处（`src/engine/local-ai-play-tail.ts`×5、`src/engine/ai-forecast.ts`×1、`src/engine/ai-memory.ts`×1 等 5 个文件）；检查 5 处（`checks/engine/_checks-otherwise.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2）；登记：否
- 文本一致性：一致

### 酣战（taishici_hanzhan）

- 界太史慈（taishici_jie） · `taishici_hanzhan`（被动技（passive）；出牌阶段（主动）（active））
  - 权威描述：①当你拼点时，你可以令其改为用随机的一张手牌拼点；②当你拼点结束后，你可以获得拼点牌中点数最大的【杀】。
  - 引用：实现 7 处（`src/engine/game-actions/pindian.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 5 个文件）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 1 处（`checks/engine/_checks-zero-assert.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界太史慈）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 天义**（界太史慈）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 天义**（界太史慈）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 天义**（界太史慈）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 酣战**（界太史慈）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **留牌 · 酣战**（界太史慈）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界太史慈（taishici_jie）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：天义（`taishici_tianyi`）、酣战（`taishici_hanzhan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=taishici_jie
```
