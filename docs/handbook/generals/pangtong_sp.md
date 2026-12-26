---
schema: 3
id: pangtong_sp
name: SP庞统
status: auto-draft
sourceHash: b77126c720e06fe529fb0c48bb767f8c6be79e4fd76ff81671c7c8e658a71df0
---

# SP庞统（pangtong_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP庞统（pangtong_sp）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：11（变体（SP））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`b77126c720e0`
- 同族其他技能组（技能组不同，不合并）：[神庞统（pangtong_shen）](../generals/pangtong_shen.md)、[界庞统（pangtong_jie）](../generals/pangtong_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 过论**：「过论」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 过论**：「过论」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **使用时机 · 送丧**：「送丧」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP庞统（pangtong_sp） | 3 / male / shu | `brawl` | 牌差 / 多摸牌 | 过论、送丧 | auto-draft |

## 技能组与差异

### 过论（pangtong_sp_guolun）

- SP庞统（pangtong_sp） · `pangtong_sp_guolun`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以展示一名其他角色的一张手牌，然后你可以用你的一张牌交换此牌。若如此做，交换前点数小的一方摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/card-play-tail.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/skill-use.ts`×1）；AI 7 处（`src/engine/local-ai-play-tail.ts`×5、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-1.ts`×4、`checks/engine/_checks-phase-limit-95.ts`×2）；登记：否
- 文本一致性：一致

### 送丧（pangtong_sp_songsang）

- SP庞统（pangtong_sp） · `pangtong_sp_songsang`（限定技（limited）；on_killed）
  - 权威描述：限定技，当其他角色死亡时，若你已受伤，则你可以回复1点体力，否则你可以加1点体力上限。若如此做，你获得技能“展骥”。
  - 引用：实现 7 处（`src/engine/game-actions/pangtong-sp-skills.ts`×3、`src/engine/game-actions/skill-asks.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-spec-optional-2.ts`×3、`checks/engine/_checks-otherwise.ts`×2、`checks/engine/_checks-skills-1.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP庞统）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 过论**（SP庞统）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 过论**（SP庞统）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 过论**（SP庞统）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 送丧**（SP庞统）：触发时机 on_killed：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 送丧**（SP庞统）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 送丧**（SP庞统）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **回复 · 送丧**（SP庞统）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP庞统（pangtong_sp）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 副标签：牌差/偷牌
- 技能：过论（`pangtong_sp_guolun`）、送丧（`pangtong_sp_songsang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=pangtong_sp
```
