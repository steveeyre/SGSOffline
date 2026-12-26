---
schema: 3
id: zhaoyun_shan
name: 闪赵云
status: auto-draft
sourceHash: f62fb116c241b18c6efac4f83e42d1061b8901aaf5aba7093affdac6533dfbe7
---

# 闪赵云（zhaoyun_shan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：闪赵云（zhaoyun_shan）
- 定位：回复
- 合并形态数：1
- 审校优先级：9（变体（闪））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`f62fb116c241`
- 同族其他技能组（技能组不同，不合并）：[赵云-竞 / SP赵云（zhaoyun_jing）](../generals/zhaoyun_jing&zhaoyun_sp.md)、[赵云（zhaoyun）](../generals/zhaoyun.md)、[势赵云（zhaoyun_shi）](../generals/zhaoyun_shi.md)、[界赵云（zhaoyun_jie）](../generals/zhaoyun_jie.md)、[神赵云（zhaoyun_shen）](../generals/zhaoyun_shen.md)、[谋赵云（zhaoyun_mou）](../generals/zhaoyun_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 龙临**：「龙临」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **代价取舍 · 龙临**：「龙临」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **卖血安全线 · 镇胆**：「镇胆」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 镇胆**：「镇胆」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪赵云（zhaoyun_shan） | 4 / male / shu | `brawl` | 回复 | 龙临、镇胆 | auto-draft |

## 技能组与差异

### 龙临（zhaoyun_shan_longlin）

- 闪赵云（zhaoyun_shan） · `zhaoyun_shan_longlin`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当其他角色于其出牌阶段内第一次使用【杀】指定目标后，你可以弃置一张牌，令此【杀】无效。若如此做，其可以视为对你使用一张【决斗】，然后当你以此法造成伤害后，其本阶段使用的下一张牌只能指定自己为目标。
  - 引用：实现 8 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-core.ts`×1）；登记：否
- 文本一致性：一致

### 镇胆（zhaoyun_shan_zhendan）

- 闪赵云（zhaoyun_shan） · `zhaoyun_shan_zhendan`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：①你可以将一张非基本手牌当任意一张基本牌使用或打出（你本轮使用过的基本牌除外）；②当你受到伤害后，或每轮结束时，你摸X张牌，然后本轮此技能失效（X为本轮所有角色执行过的回合数且至多为5）。
  - 引用：实现 9 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/game-actions/respond-tail.ts`×2、`src/engine/game-actions/damage-triggers.ts`×1 等 7 个文件）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_legal-check.ts`×1）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪赵云）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **时机 · 龙临**（闪赵云）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 龙临**（闪赵云）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 龙临**（闪赵云）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **边界 · 龙临**（闪赵云）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 镇胆**（闪赵云）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 闪赵云（zhaoyun_shan）

- 定位：回复
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：闪（基武将：赵云（zhaoyun））
- 技能：龙临（`zhaoyun_shan_longlin`）、镇胆（`zhaoyun_shan_zhendan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyun_shan
```
