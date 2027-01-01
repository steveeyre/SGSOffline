---
schema: 3
id: zhangchunhua_jie
name: 界张春华 / SP张春华
status: auto-draft
sourceHash: 9cf204b10b003c740e26884f6eb9f35039476075770fab2848675e6ba4126186
guideCovers: ["发动时机·翦灭","转化优先级·翦灭","补牌分配·伤逝","卖血安全线·绝情","代价取舍·绝情"]
---

# 界张春华 / SP张春华（zhangchunhua_jie）

## 形态详情

- 技能组：界张春华（zhangchunhua_jie）、SP张春华（zhangchunhua_sp）
- 定位：防御 / 肉盾
- 合并形态数：2
- 审校优先级：11（变体（界）；变体（SP））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`9cf204b10b00`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界张春华（zhangchunhua_jie） | 3 / female / wei | `brawl` | 防御 / 肉盾 | 绝情、伤逝、翦灭 | auto-draft |
| SP张春华（zhangchunhua_sp） | 3 / female / wei | `brawl` | 防御 / 肉盾 | 绝情、伤逝 | auto-draft |

### 界张春华（zhangchunhua_jie）

- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：绝情（`zhangchunhua_jueqing`）、伤逝（`zhangchunhua_shangshi`）、翦灭（`zhangchunhua_jianmie`）

### SP张春华（zhangchunhua_sp）

- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：绝情（`zhangchunhua_sp_jueqing`）、伤逝（`zhangchunhua_shangshi`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 绝情**：「绝情」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 技能组与差异

### 绝情（zhangchunhua_jueqing）

- 界张春华（zhangchunhua_jie） · `zhangchunhua_jueqing`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：每当你造成或受到伤害后，你可以弃置伤害来源和受伤害角色各一张牌。
  - 引用：实现 5 处（`src/engine/general-meta.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/zhangchunhua-skills.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-core.ts`×4、`checks/engine/_checks-skills-4.ts`×1）；登记：否
- 文本一致性：一致

### 伤逝（zhangchunhua_shangshi）

- 界张春华（zhangchunhua_jie）、SP张春华（zhangchunhua_sp） · `zhangchunhua_shangshi`（被动技（passive）；on_hp_changed）
  - 权威描述：当你的手牌数小于X时，你可以将手牌摸至X张（X为你已损失的体力值）。
  - 引用：实现 25 处（`src/engine/general-meta.ts`×11、`src/engine/game-actions/damage-triggers.ts`×4、`src/engine/turn-discard-phase.ts`×4 等 9 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 19 处（`checks/engine/_checks-engine-rules.ts`×12、`checks/engine/_checks-sunluban-sp.ts`×4、`checks/modes/_checks-oddity.ts`×3）；登记：否
- 文本一致性：一致

### 翦灭（zhangchunhua_jianmie）

- 界张春华（zhangchunhua_jie） · `zhangchunhua_jianmie`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以与一名其他角色同时在红色或黑色中选择一种颜色，你与其各弃置此颜色的所有手牌，然后弃牌数较多的角色视为对弃牌数较少的角色使用一张【决斗】。
  - 引用：实现 7 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/game-actions/options.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 7 处（`src/engine/ai-play-skill-offers.ts`×5、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-brawl-cancel-batch.ts`×3、`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2 等 5 个文件）；登记：否
- 文本一致性：一致

### 绝情（zhangchunhua_sp_jueqing）

- SP张春华（zhangchunhua_sp） · `zhangchunhua_sp_jueqing`（被动技（passive）；on_damage_dealt）
  - 权威描述：当你造成伤害时，你可以失去等量的体力。若如此做，此伤害值翻倍。伤害结算完毕后，修改“绝情”为“锁定技，你即将造成的伤害视为失去体力”
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/duanwei-zhangchunhua-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-offense-78.ts`×3、`checks/engine/_checks-duanwei-zhangchunhua-sp.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【界张春华武将攻略】多情自古无情种（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1381174-1-19.html)
- [2] [【界张春华攻略】收益和方差全都要（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1373758-1-1.html)
- [3] [0915OL正式服新武将界张春华制图速递（站点：哔哩哔哩）](https://www.bilibili.com/read/cv38796174/?opus_fallback=1)
- [4] [三国杀界张春华武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/625)

### 绝情

- **代价取舍**：锁定技，你造成或受到伤害后可弃置伤害来源和受伤害角色各一张牌；你造成的伤害视为失去体力，不触发卖血将的受伤技能；针对卖血将平砍即可，对其他情况收益有限。（来源：[2]）
- **卖血安全线**：绝情弃牌双方各一，留意自己手牌；失去体力不触发奸雄、刚烈、反馈等受伤技能，也不给反贼奖励牌。（来源：[2]）
- 绝情让你造成的伤害视为失去体力，可绕过卖血将；伤逝让体力越低手牌补充越足，可持续用牌并转化决斗。（来源：[4]）

### 伤逝

- **补牌分配**：手牌数小于X时可摸至X张（X为已损失体力值）；体力越低越强，靠伤逝不断用牌摸牌，拿牌堆打架。（来源：[1]）
- 伤逝是主技能，实现不断用牌摸牌的高上限；翦灭盘活老武将，既能定向清一色手牌限制对手，也能转化决斗并帮自己卖血触发伤逝。（来源：[2]）

### 翦灭

- **发动时机**：出牌阶段限一次，与一名其他角色同时在红/黑中选一种颜色，各弃置此颜色所有手牌，弃牌数较多者视为对较少者使用一张决斗；双方弃牌数相同则无事发生。（来源：[1]）
- **转化优先级**：可选手牌中没有的颜色；无手牌也能发动；弃牌强制，双方必须弃所选颜色全部手牌；翦灭可定向清空一色手牌、限制对手并转化决斗，也可借机卖血触发伤逝。（来源：[1]）
- 翦灭出牌阶段限一次；双方各自选色，弃牌后比数量，弃得多的一方视为对另一方出决斗，同数无效果。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界张春华、SP张春华）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 绝情**（界张春华）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 绝情**（界张春华）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 伤逝**（界张春华、SP张春华）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **复用 · 伤逝**（界张春华）：与 SP张春华 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 翦灭**（界张春华）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 翦灭**（界张春华）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 翦灭**（界张春华）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 翦灭**（界张春华）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 翦灭**（界张春华）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 绝情**（SP张春华）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 绝情**（SP张春华）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **结算 · 绝情**（SP张春华）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **复用 · 伤逝**（SP张春华）：与 界张春华 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangchunhua_jie
```
