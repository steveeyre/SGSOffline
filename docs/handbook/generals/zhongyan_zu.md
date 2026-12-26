---
schema: 3
id: zhongyan_zu
name: 族钟琰
status: auto-draft
sourceHash: 4fc00deb9c0a9353daf31e0a46917aecee203d401bb8dee4852492690b4f1b0d
---

# 族钟琰（zhongyan_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族钟琰（zhongyan_zu）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：15（变体（族））
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4fc00deb9c0a`
- 同族其他技能组（技能组不同，不合并）：[钟琰（zhongyan）](../generals/zhongyan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 观骨**：「观骨」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 观骨**：「观骨」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **使用时机 · 啸咏**：「啸咏」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **转化优先级 · 啸咏**：「啸咏」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **使用时机 · 保族**：「保族」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族钟琰（zhongyan_zu） | 3 / female / wei | `brawl` | 控制 / 影响手牌 | 观骨、啸咏、保族 | auto-draft |

## 技能组与差异

### 观骨（zhongyan_zu_guangu）

- 族钟琰（zhongyan_zu） · `zhongyan_zu_guangu`（被动技（passive）；出牌阶段（主动）（active））
  - 权威描述：转换技，出牌阶段限一次，阳：你可以观看牌堆顶的至多四张牌；阴：你可以观看一名角色的至多四张手牌。然后你可以使用其中一张牌。
  - 引用：实现 3 处（`src/engine/game-actions/zhongyan-zu-skills.ts`×2、`src/engine/conversion-skill.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zhongyan-zu.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 啸咏（zhongyan_zu_xiaoyong）

- 族钟琰（zhongyan_zu） · `zhongyan_zu_xiaoyong`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你于回合内首次使用牌名字数为X的牌时（X为上次发动“观骨”时观看的牌数），“观骨”视为未发动过。
  - 引用：实现 1 处（`src/engine/game-actions/zhongyan-zu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zhongyan-zu.ts`×1）；登记：否
- 文本一致性：一致

### 保族（zhongyan_zu_baozu）

- 族钟琰（zhongyan_zu） · `zhongyan_zu_baozu`（限定技（limited）；濒死时（on_dying））
  - 权威描述：限定技，当一名同族角色进入濒死状态时，你可以令其横置并回复1点体力。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zhongyan-zu.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族钟琰）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 观骨**（族钟琰）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 观骨**（族钟琰）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 啸咏**（族钟琰）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 啸咏**（族钟琰）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 啸咏**（族钟琰）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 保族**（族钟琰）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 保族**（族钟琰）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 保族**（族钟琰）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **联动 · 保族**（族钟琰）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **回复 · 保族**（族钟琰）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族钟琰（zhongyan_zu）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：族（基武将：钟琰（zhongyan））
- 技能：观骨（`zhongyan_zu_guangu`）、啸咏（`zhongyan_zu_xiaoyong`）、保族（`zhongyan_zu_baozu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhongyan_zu
```
