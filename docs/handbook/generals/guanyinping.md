---
schema: 3
id: guanyinping
name: 关银屏
status: auto-draft
sourceHash: 2b45786e8d03abbc48dd5fe941e9e72026802a8a1a35b3019dd3744b5d108018
---

# 关银屏（guanyinping）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：关银屏（guanyinping）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：14（长文本技能：雪恨）
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`2b45786e8d03`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 雪恨**：「雪恨」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **使用时机 · 雪恨**：「雪恨」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 虎啸**：「虎啸」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **使用时机 · 武继**：「武继」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 武继**：「武继」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 关银屏（guanyinping） | 4 / female / shu | `brawl` | 直伤 / 技能直伤 | 雪恨、虎啸、武继 | auto-draft |

## 技能组与差异

### 雪恨（guanyinping_xuehen）

- 关银屏（guanyinping） · `guanyinping_xuehen`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你每回合首次造成或受到伤害后，你可以展示至多X张手牌（X为你已损失的体力值），这些牌只能当不计入次数限制的【杀】使用或打出，直到你使用这些牌造成伤害。（修改后：使用以此法转化的【杀】结算结束后摸一张牌）
  - 引用：实现 6 处（`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/general-meta.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

### 虎啸（guanyinping_huxiao）

- 关银屏（guanyinping） · `guanyinping_huxiao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以对一名体力值大于等于你的角色造成1点火焰伤害，然后你本回合使用牌无距离限制。
  - 引用：实现 5 处（`src/engine/game-actions/card-play-tail.ts`×3、`src/engine/game-actions/skill-use.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 8 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×2、`src/engine/ai-memory.ts`×1）；检查 5 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-3.ts`×2、`checks/engine/_mistakes.ts`×1）；登记：否
- 文本一致性：一致

### 武继（guanyinping_wuji）

- 关银屏（guanyinping） · `guanyinping_wuji`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以修改“雪恨”直到本阶段结束。若你因“雪恨”获得大于等于两张牌，你改为永久修改“雪恨”。
  - 引用：实现 4 处（`src/engine/game-actions/card-play-tail.ts`×3、`src/engine/game-actions/skill-use.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（关银屏）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 雪恨**（关银屏）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 雪恨**（关银屏）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 虎啸**（关银屏）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 虎啸**（关银屏）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 虎啸**（关银屏）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 武继**（关银屏）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 武继**（关银屏）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 武继**（关银屏）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 关银屏（guanyinping）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / female / shu
- 将池：`brawl`
- 变体关系：无
- 技能：雪恨（`guanyinping_xuehen`）、虎啸（`guanyinping_huxiao`）、武继（`guanyinping_wuji`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guanyinping
```
