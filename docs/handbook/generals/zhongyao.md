---
schema: 3
id: zhongyao
name: 钟繇
status: auto-draft
sourceHash: 6b4c98d7b0ae57169809e5702f5f845eacd6274827e457b7504c661984bdd6b9
---

# 钟繇（zhongyao）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：钟繇（zhongyao）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：12（无检查引用：活墨；无检查引用：佐定）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`6b4c98d7b0ae`
- 同族其他技能组（技能组不同，不合并）：[SP钟繇（zhongyao_sp）](../generals/zhongyao_sp.md)、[族钟繇（zhongyao_zu）](../generals/zhongyao_zu.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 活墨**：「活墨」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **判定与控顶 · 活墨**：「活墨」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？
- [ ] **卖血安全线 · 佐定**：「佐定」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 佐定**：「佐定」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 钟繇（zhongyao） | 3 / male / wei | `brawl` | 辅助 / 条件补牌 | 活墨、佐定 | auto-draft |

## 技能组与差异

### 活墨（zhongyao_huomo）

- 钟繇（zhongyao） · `zhongyao_huomo`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你需要使用基本牌时（你本回合使用过的基本牌除外），你可以将一张黑色非基本牌置于牌堆顶，视为使用此基本牌。
  - 引用：实现 6 处（`src/engine/ai-respond/dodge-or-aoe.ts`×1、`src/engine/game-actions/card-use.ts`×1、`src/engine/game-actions/dodge-response.ts`×1 等 6 个文件）；AI 4 处（`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai-play.ts`×1 等 4 个文件）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 佐定（zhongyao_zuoding）

- 钟繇（zhongyao） · `zhongyao_zuoding`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当其他角色于其出牌阶段内使用♠牌指定目标后，若本阶段没有角色受到过伤害，你可以令其中一名目标角色摸一张牌。
  - 引用：实现 3 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×1）；AI 3 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（钟繇）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 活墨**（钟繇）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 活墨**（钟繇）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 活墨**（钟繇）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 佐定**（钟繇）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 钟繇（zhongyao）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：活墨（`zhongyao_huomo`）、佐定（`zhongyao_zuoding`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhongyao
```
