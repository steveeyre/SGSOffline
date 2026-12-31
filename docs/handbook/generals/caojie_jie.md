---
schema: 3
id: caojie_jie
name: 界曹节
status: auto-draft
sourceHash: 162a3dc8883ef213d6d2b3dd94b5a6a8efaa8149280346340044fb43b4103d8a
guideCovers: ["使用时机","代价取舍","发动时机","补牌分配"]
---

# 界曹节（caojie_jie）

## 形态详情

- 技能组：界曹节（caojie_jie）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`162a3dc8883e`

- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：守玺（`caojie_jie_shouxi`）、惠民（`caojie_jie_huimin`）
- 审校状态：auto-draft

## 技能组与差异

### 守玺（caojie_shouxi）

- 界曹节（caojie_jie） · `caojie_jie_shouxi`（被动技（passive）；on_used_as_target）
  - 权威描述：每回合限一次，当你成为伤害牌的目标后，你可弃置包含伤害牌的若干张手牌，对使用者造成1点伤害。然后若此牌未对你造成伤害，你摸牌至手牌上限。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/caojie-jie-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-offense-77.ts`×3、`checks/engine/_checks-new-four-20261225.ts`×2、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 惠民（caojie_huimin）

- 界曹节（caojie_jie） · `caojie_jie_huimin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可令你与任意手牌数小于等于体力值的角色摸一张牌，然后你的手牌上限+X至你的下个回合开始（X为这些角色数）。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/caojie-jie-skills.ts`×1、`src/engine/game-state.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-brawl-offense-77.ts`×4、`checks/engine/_checks-new-four-20261225.ts`×4、`checks/engine/ai-wiring-baseline.ts`×2 等 5 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界曹节技能浅析：守玺与惠民（高手游）](https://m.gaoshouyou.com/zhuanqu/968574.html)
- [2] [界曹节技能分析与实战（三国杀官方社区）](https://club.sanguosha.com/thread-2396195-1-1.html)

### 守玺

- 成为伤害牌目标后，弃置至少一张伤害牌（通常用杀）对使用者造成1点伤害；若能确认此牌不会造成伤害（有闪/防具/被无效），可放心弃牌反伤并摸至手牌上限。（来源：[1]）
- 守玺留牌：手里尽量保留至少1张杀+1闪；每回合限一次，不要为小伤害弃掉关键伤害牌，但也不要因怕弃牌而放弃能反伤+补牌的机会。（来源：[1]）
- 连动：先惠民抬高本回合及下回合手牌上限，再靠回合外守玺把牌摸到上限；回合内先出牌降低手牌数，保证惠民与守玺的收益。（来源：[1]）
- 特殊过牌：残局且手牌上限较高、确保不会濒死时，可对自己使用火攻等伤害牌触发守玺，弃伤害牌反伤自己后摸至手牌上限。（来源：[1]）
- 守玺弃牌数已改为任意张，可按需要弃1张触发反伤，再根据是否受到伤害决定能否补牌。（来源：[2]）

### 惠民

- 出牌阶段限一次，令自己与手牌数≤体力值的角色各摸1张，手牌上限+X；优先选刚行动完、手牌少的队友和自己，尽量选满能受益目标。（来源：[1]）
- 惠民时机：尽量在自己手牌数≤体力值时发动（自己多摸1张），并先用牌/清手牌再惠民；配4血队友可让更多目标受益并抬高X。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界曹节）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 守玺**（界曹节）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 守玺**（界曹节）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 守玺**（界曹节）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 守玺**（界曹节）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 惠民**（界曹节）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 惠民**（界曹节）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 惠民**（界曹节）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caojie_jie
```
