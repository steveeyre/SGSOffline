---
schema: 3
id: caiwenji_jie
name: 界蔡文姬
status: auto-draft
sourceHash: d05b249fe38d2e76009f3c5514a5dc54b0caa0c81bf107afa939fb804597041b
---

# 界蔡文姬（caiwenji_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界蔡文姬（caiwenji_jie）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`d05b249fe38d`
- 同族其他技能组（技能组不同，不合并）：[SP蔡文姬（caiwenji_sp）](../generals/caiwenji_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 悲歌**：「悲歌」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 悲歌**：「悲歌」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **代价取舍 · 断肠**：「断肠」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界蔡文姬（caiwenji_jie） | 3 / female / qun | `brawl` | 防御 / 团队保护 | 悲歌、断肠 | auto-draft |

## 技能组与差异

### 悲歌（caiwenji_beige）

- 界蔡文姬（caiwenji_jie） · `caiwenji_jie_beige`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当一名角色受到【杀】造成的伤害后，你可以弃置一张牌，令其进行判定：♥，其回复1点体力；♦，其摸三张牌；♣，伤害来源弃置两张牌；♠，伤害来源翻面。若你因此判定过四种花色，你获得“曲终”。
  - 引用：实现 5 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/caiwenji-jie-skills.ts`×1、`src/engine/game-actions/skill-asks.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-core.ts`×4、`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_skill-confirm-policy.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

### 断肠（caiwenji_duanchang）

- 界蔡文姬（caiwenji_jie） · `caiwenji_jie_duanchang`（锁定技（locked）；on_killed）
  - 权威描述：锁定技，当你死亡时，你选择一项：①杀死你的角色选择失去一个技能；②杀死你的角色弃置所有牌。
  - 引用：实现 5 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/caiwenji-jie-skills.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-1b.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界蔡文姬）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 悲歌**（界蔡文姬）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 悲歌**（界蔡文姬）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 悲歌**（界蔡文姬）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **结算 · 悲歌**（界蔡文姬）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 悲歌**（界蔡文姬）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 悲歌**（界蔡文姬）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **机制 · 断肠**（界蔡文姬）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 断肠**（界蔡文姬）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界蔡文姬（caiwenji_jie）

- 定位：防御 / 团队保护
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：悲歌（`caiwenji_jie_beige`）、断肠（`caiwenji_jie_duanchang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caiwenji_jie
```
