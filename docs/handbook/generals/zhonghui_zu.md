---
schema: 3
id: zhonghui_zu
name: 族钟会
status: auto-draft
sourceHash: 8bac25a5803f93cf3e4e1d512fb382ff21222462c6b829c3ab4e815b689981b2
guideCovers: ["代价取舍·迂志","补牌分配·迂志","卖血安全线·挟术","代价取舍·挟术","使用时机·保族"]
---

# 族钟会（zhonghui_zu）

## 形态详情

- 技能组：族钟会（zhonghui_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：18（变体（族）；长文本技能：迂志；无检查引用：保族）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`8bac25a5803f`
- 同族其他技能组（技能组不同，不合并）：[界钟会（zhonghui_jie）](../generals/zhonghui_jie.md)

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 副标签：防御/团队保护、牌差/爆发式牌差
- 技能：迂志（`zhonghui_zu_yuzhi`）、挟术（`zhonghui_zu_xieshu`）、保族（`zhonghui_zu_baozu`）
- 审校状态：auto-draft

## 技能组与差异

### 迂志（zhonghui_zu_yuzhi）

- 族钟会（zhonghui_zu） · `zhonghui_zu_yuzhi`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，①每轮开始时，你展示一张手牌，标记之并摸 X 张牌（X 为此牌牌名字数）；②每轮结束时，你弃置标记的牌，然后若你本轮使用过的牌数或上一轮因此技能摸的牌数小于 X，你选择一项：1.受到 1 点雷电伤害；2.失去技能“保族”。
  - 引用：实现 5 处（`src/engine/game-actions/skill-hooks.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

### 挟术（zhonghui_zu_xieshu）

- 族钟会（zhonghui_zu） · `zhonghui_zu_xieshu`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你使用牌造成伤害后，或受到牌造成的伤害后，你可以横置并弃置伤害牌名字数张牌，摸已损失体力值数张牌。若本回合有角色进入过濒死状态，本回合此技能失效。
  - 引用：实现 7 处（`src/engine/game-actions/damage-triggers.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-zhong-zu.ts`×2、`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

### 保族（zhonghui_zu_baozu）

- 族钟会（zhonghui_zu） · `zhonghui_zu_baozu`（限定技（limited）；濒死时（on_dying））
  - 权威描述：限定技，当一名同族角色进入濒死状态时，你可以令其横置并回复 1 点体力。
  - 引用：实现 5 处（`src/engine/game-actions/responses/card-advantage.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/base.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【族钟会武将攻略】心大志迂，挟术难保（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1333383-1-1.html)
- [2] [【武将攻略】族钟会：从量变到质变，向牌堆突围（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/1624366642_1766556784689_13)

### 迂志

- 锁定技，每轮开始时展示一张手牌标记之并摸X张牌（X为此牌牌名字数）；每轮结束时弃置标记牌，若本轮使用过的牌数或上一轮因此技能摸的牌数小于X，选受到1点雷电伤害或失去技能“保族”。（来源：[1]）
- 迂志选标记牌要兼顾字数：字数高摸牌多，但收尾凑牌数缺口也大；若用牌数和上轮摸牌数都凑不齐X，宁可吃1点雷电伤害，也要保住保族这个宗族限定技。（来源：[1]）

### 挟术

- 挟术摸牌数只看已损失体力值，满血发动收益低；已处于连环（横置）状态不能再触发；技能直接造成的伤害不触发挟术，只有牌造成的伤害可以。（来源：[1]）
- 挟术和保族互斥：自己进入濒死发动保族后不能再挟术；选择吃桃、酒脱离濒死而不用保族，脱离濒死后才可以发动挟术。（来源：[2]）
- 挟术弃置牌数等于伤害牌牌名字数，摸牌数等于已损失体力；血量健康时发动挟术弃牌多、摸牌少，注意手牌别被掏空。（来源：[2]）

### 保族

- 限定技，当一名同族角色进入濒死状态时，令其横置并回复1点体力；结算顺序在进入濒死状态时、求桃之前，与挟术互斥——用保族进入连环后不能再发动挟术。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族钟会）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 迂志**（族钟会）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 迂志**（族钟会）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 挟术**（族钟会）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 挟术**（族钟会）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **联动 · 挟术**（族钟会）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **时机 · 保族**（族钟会）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 保族**（族钟会）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 保族**（族钟会）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **联动 · 保族**（族钟会）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **回复 · 保族**（族钟会）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhonghui_zu
```
