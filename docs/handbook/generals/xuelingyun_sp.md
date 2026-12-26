---
schema: 3
id: xuelingyun_sp
name: SP薛灵芸
status: auto-draft
sourceHash: 9e6176c98b187acc667b74de5b0546c0f78558cbdde290e598c8ab69f1db7f1d
---

# SP薛灵芸（xuelingyun_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP薛灵芸（xuelingyun_sp）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：9（变体（SP）；长文本技能：思泣）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`9e6176c98b18`
- 同族其他技能组（技能组不同，不合并）：[薛灵芸（xuelingyun）](../generals/xuelingyun.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 思泣**：「思泣」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 巧织**：「巧织」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 巧织**：「巧织」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP薛灵芸（xuelingyun_sp） | 3 / female / wei | `brawl` | 牌差 / 多摸牌 | 思泣、巧织 | auto-draft |

## 技能组与差异

### 思泣（xuelingyun_sp_siqi）

- SP薛灵芸（xuelingyun_sp） · `xuelingyun_sp_siqi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①当你的红色牌进入弃牌堆后，你将之置于牌堆底；②当你受到伤害后，你可以亮出牌堆底的至多三张连续的红色牌，然后可以使用其中的【桃】、【无中生有】和装备牌（你可以将以此法使用的牌的目标改为一名其他角色）。若如此做，你摸其中无法使用的牌数张牌。
  - 引用：实现 1 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 巧织（xuelingyun_sp_qiaozhi）

- SP薛灵芸（xuelingyun_sp） · `xuelingyun_sp_qiaozhi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以弃置一张牌，亮出牌堆顶的两张牌并获得其中一张，然后此技能失效直到你失去此牌。
  - 引用：实现 3 处（`src/engine/game-actions/brawl-active-new-skills.ts`×2、`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-state.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP薛灵芸）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 思泣**（SP薛灵芸）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 思泣**（SP薛灵芸）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 思泣**（SP薛灵芸）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 巧织**（SP薛灵芸）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 巧织**（SP薛灵芸）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP薛灵芸（xuelingyun_sp）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：SP（基武将：薛灵芸（xuelingyun））
- 技能：思泣（`xuelingyun_sp_siqi`）、巧织（`xuelingyun_sp_qiaozhi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuelingyun_sp
```
