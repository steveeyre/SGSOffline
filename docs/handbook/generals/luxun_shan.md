---
schema: 3
id: luxun_shan
name: 闪陆逊
status: auto-draft
sourceHash: 1be34924384a6032bb2f52bb73d8f3f167506b00117cac2158268177b4883d98
---

# 闪陆逊（luxun_shan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：闪陆逊（luxun_shan）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：14（变体（闪）；无检查引用：逐北）
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`1be34924384a`
- 同族其他技能组（技能组不同，不合并）：[界陆逊（luxun_jie）](../generals/luxun_jie.md)、[谋陆逊（luxun_mou）](../generals/luxun_mou.md)、[SP陆逊（luxun_sp）](../generals/luxun_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 诱进**：「诱进」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 诱进**：「诱进」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **发动时机 · 待劳**：「待劳」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 待劳**：「待劳」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 逐北**：「逐北」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪陆逊（luxun_shan） | 3 / male / wu | `brawl` | 控制 / 限制出牌 | 诱进、待劳、逐北 | auto-draft |

## 技能组与差异

### 诱进（luxun_shan_yujin）

- 闪陆逊（luxun_shan） · `luxun_shan_yujin`（主动技（active）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以与一名其他角色拼点，双方本回合不能使用或打出点数小于各自拼点牌的手牌，赢的角色视为对没赢的角色使用一张【杀】。
  - 引用：实现 11 处（`src/engine/game-actions/luxun-shan-skills.ts`×8、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/pindian.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-luxun-shan.ts`×3、`checks/engine/_checks-spec-optional-32.ts`×2）；登记：否
- 文本一致性：一致

### 待劳（luxun_shan_dailao）

- 闪陆逊（luxun_shan） · `luxun_shan_dailao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，若你没有可以使用的手牌，你可以展示所有手牌并摸两张牌，然后结束此回合。
  - 引用：实现 3 处（`src/engine/game-actions/luxun-shan-skills.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 3 处（`src/engine/local-ai-play.ts`×2、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-luxun-shan.ts`×3）；登记：是
- 文本一致性：一致

### 逐北（luxun_shan_zhubei）

- 闪陆逊（luxun_shan） · `luxun_shan_zhubei`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，你对本回合受到过伤害或失去过最后手牌的角色造成的伤害+1，且你对其使用牌无次数限制。
  - 引用：实现 3 处（`src/engine/game-actions/luxun-shan-skills.ts`×2、`src/engine/game-actions/base.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪陆逊）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 诱进**（闪陆逊）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 诱进**（闪陆逊）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 诱进**（闪陆逊）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 待劳**（闪陆逊）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **机制 · 逐北**（闪陆逊）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 闪陆逊（luxun_shan）

- 定位：控制 / 限制出牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：闪（未找到同名基武将，按独立卡处理）
- 副标签：菜刀/加伤、额外摸牌
- 技能：诱进（`luxun_shan_yujin`）、待劳（`luxun_shan_dailao`）、逐北（`luxun_shan_zhubei`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luxun_shan
```
