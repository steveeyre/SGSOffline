---
schema: 3
id: caochong_jie
name: 界曹冲
status: auto-draft
sourceHash: 47b7897b196688c67406b2b6314c7bd408cd6afacdf5055cc50c86a2b4ac13ea
---

# 界曹冲（caochong_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界曹冲（caochong_jie）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`47b7897b1966`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 称象**：「称象」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 仁心**：「仁心」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界曹冲（caochong_jie） | 3 / male / wei | `brawl` | 防御 / 肉盾 | 称象、仁心 | auto-draft |

## 技能组与差异

### 称象（caochong_chengxiang）

- 界曹冲（caochong_jie） · `caochong_chengxiang`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到1点伤害后，你可以亮出牌堆顶的四张牌，获得其中任意张点数之和不大于13的牌。若你以此法获得的牌点数之和为13，你下一次发动此技能亮出的牌数+1。
  - 引用：实现 6 处（`src/engine/game-actions/caochong-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/options.ts`×1 等 5 个文件）；AI 3 处（`src/engine/ai-damage.ts`×2、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-spec-optional-34.ts`×2、`checks/engine/_legal-check.ts`×1）；登记：否
- 文本一致性：一致

### 仁心（caochong_renxin）

- 界曹冲（caochong_jie） · `caochong_renxin`（被动技（passive）；濒死时（on_dying））
  - 权威描述：当其他角色进入濒死状态时，你可以翻面并弃置一张装备牌，令其将体力回复至1点。
  - 引用：实现 7 处（`src/engine/game-actions/caochong-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-passive-new-skills.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-core.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界曹冲）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 称象**（界曹冲）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **留牌 · 称象**（界曹冲）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 仁心**（界曹冲）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 仁心**（界曹冲）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 仁心**（界曹冲）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **回复 · 仁心**（界曹冲）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界曹冲（caochong_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：称象（`caochong_chengxiang`）、仁心（`caochong_renxin`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caochong_jie
```
