---
schema: 3
id: zhenji_shan
name: 闪甄姬
status: auto-draft
sourceHash: ffeee4960dee78f02c7cbcc16a2e0290bae4a92b0f6a44d1de06d108b62fb34a
---

# 闪甄姬（zhenji_shan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：闪甄姬（zhenji_shan）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：9（变体（闪））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`ffeee4960dee`
- 同族其他技能组（技能组不同，不合并）：[甄姬 / 界甄姬（zhenji）](../generals/zhenji&zhenji_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 济乡**：「济乡」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **代价取舍 · 济乡**：「济乡」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **发动时机 · 称贤**：「称贤」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪甄姬（zhenji_shan） | 3 / female / wei | `brawl` | 防御 / 团队保护 | 济乡、称贤 | auto-draft |

## 技能组与差异

### 济乡（zhenji_shan_jixiang）

- 闪甄姬（zhenji_shan） · `zhenji_shan_jixiang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：回合内每种牌名限一次，当一名其他角色需要使用或打出一张基本牌时，你可以弃置一张牌令其视为使用或打出之，然后你摸一张牌并令“称贤”于此阶段可发动次数+1。
  - 引用：实现 1 处（`src/engine/game-actions/zhenji-shan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 称贤（zhenji_shan_chengxian）

- 闪甄姬（zhenji_shan） · `zhenji_shan_chengxian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限两次，你可以将一张手牌当一张本回合未以此法使用过的普通锦囊牌使用，目标由你选择且数量最多为原卡牌的合法目标数。
  - 引用：实现 1 处（`src/engine/game-actions/zhenji-shan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-shan18.ts`×1、`checks/engine/_checks-skills-17.ts`×1、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪甄姬）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 济乡**（闪甄姬）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 济乡**（闪甄姬）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 济乡**（闪甄姬）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 济乡**（闪甄姬）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 称贤**（闪甄姬）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 闪甄姬（zhenji_shan）

- 定位：防御 / 团队保护
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：闪（基武将：甄姬（zhenji））
- 技能：济乡（`zhenji_shan_jixiang`）、称贤（`zhenji_shan_chengxian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhenji_shan
```
