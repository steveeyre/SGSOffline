---
schema: 3
id: zhugejin
name: 诸葛瑾 / 界诸葛瑾
status: auto-draft
sourceHash: e0b9158de22ba72c2cad951a9987da232515a1c28aea3952b5b57e14cf163661
guideCovers: ["判定与控顶·缓释","给牌目标·弘援","使用时机·弘援","代价取舍·明哲","补牌分配·明哲","形态差异"]
---

# 诸葛瑾 / 界诸葛瑾（zhugejin）

## 形态详情

- 技能组：诸葛瑾（zhugejin）、界诸葛瑾（zhugejin_jie）
- 定位：辅助 / 条件补牌；控制 / 控制判定
- 合并形态数：2
- 审校优先级：13（变体（界））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：11 条操作逻辑
- 本文件源哈希：`e0b9158de22b`
- 同族其他技能组（技能组不同，不合并）：[谋诸葛瑾（zhugejin_mou）](../generals/zhugejin_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 诸葛瑾（zhugejin） | 3 / male / wu | `classic2013`、`balance`、`balance_ext` | 辅助 / 条件补牌 | 缓释、弘援、明哲 | auto-draft |
| 界诸葛瑾（zhugejin_jie） | 3 / male / wu | `brawl` | 控制 / 控制判定 | 明哲、缓释、弘援 | auto-draft |

### 诸葛瑾（zhugejin）

- 变体关系：无
- 技能：缓释（`zhugejin_huanshi`）、弘援（`zhugejin_hongyuan`）、明哲（`zhugejin_mingzhe`）

### 界诸葛瑾（zhugejin_jie）

- 变体关系：界（基武将：诸葛瑾（zhugejin））
- 技能：明哲（`zhugejin_jie_mingzhe`）、缓释（`zhugejin_jie_huanshi`）、弘援（`zhugejin_jie_hongyuan`）

## 技能组与差异

### 缓释（zhugejin_huanshi）

- 诸葛瑾（zhugejin） · `zhugejin_huanshi`（被动技（passive）；判定时（on_judge））
  - 权威描述：当一名角色的判定牌生效前，你可以令其观看你的手牌和装备区，并选择你的一张牌，然后你打出此牌代替判定牌。
  - 引用：实现 7 处（`src/engine/turn-judge-phase.ts`×3、`src/engine/game-actions/respond-simple.ts`×2、`src/engine/game-actions/judge.ts`×1 等 4 个文件）；AI 3 处（`src/engine/ai-forecast.ts`×1、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界诸葛瑾（zhugejin_jie） · `zhugejin_jie_huanshi`（被动技（passive）；判定时（on_judge））
  - 权威描述：当一名角色的判定牌生效前，你可以令其观看你的手牌和装备区，并选择你的一张牌，然后你用此牌代替判定牌。
  - 引用：实现 7 处（`src/engine/turn-judge-phase.ts`×3、`src/engine/game-actions/respond-simple.ts`×2、`src/engine/game-actions/judge.ts`×1 等 4 个文件）；AI 3 处（`src/engine/ai-forecast.ts`×1、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_variant-coverage-check.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 弘援（zhugejin_hongyuan）

- 诸葛瑾（zhugejin） · `zhugejin_hongyuan`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段，你可以少摸一张牌，令至多两名其他角色各摸一张牌。
  - 引用：实现 6 处（`src/engine/turn-phase-flow.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-engine-rules.ts`×8、`checks/engine/_checks-spec-optional-46.ts`×2、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界诸葛瑾（zhugejin_jie） · `zhugejin_jie_hongyuan`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：每阶段限一次，当你一次获得至少两张牌后，你可以交给至多两名其他角色各一张牌。
  - 引用：实现 14 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/respond-confirm.ts`×2、`src/engine/game-actions/respond-skill-activate.ts`×2 等 8 个文件）；AI 3 处（`src/engine/local-ai.ts`×2、`src/engine/ai-respond-targets.ts`×1）；检查 16 处（`checks/engine/_checks-engine-rules.ts`×8、`checks/engine/_checks-skills-1.ts`×2、`checks/engine/_checks-skills-4.ts`×2 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 明哲（zhugejin_mingzhe）

- 界诸葛瑾（zhugejin_jie） · `zhugejin_jie_mingzhe`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你于出牌阶段外失去红色牌后，你展示之并摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/zhugejin-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1）；AI 4 处（`src/engine/ai-respond-branches.ts`×2、`src/engine/local-ai.ts`×2）；检查 7 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 4 个文件）；登记：否
- 诸葛瑾（zhugejin） · `zhugejin_mingzhe`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你于回合外因使用、打出或弃置而失去一张红色牌时，你可以摸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/zhugejin-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1）；AI 2 处（`src/engine/ai-respond-branches.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-engine-rules.ts`×1 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 3 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [竞技进阶诸葛瑾缓释弘援明哲指南（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&ordertype=1&page=4&tid=443685)
- [2] [诸葛瑾技能介绍与回合外留牌（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-84.html)
- [3] [诸葛瑾界版加强技能一览（站点：九游）](https://www.9game.cn/news/7412016.html)
- [4] [诸葛瑾弘援缓释明哲武将小贴士（站点：三国杀十周年）](https://sanguosha.game.360.cn/211282862/211290420/211384616.html?channel=617280005&from=473900010319&placeid=172805)

### 缓释

- **判定与控顶**：队友判定（兵乐、闪电、观星类）生效前主动发动；让队友选牌，把不利判定换成需要的花色点数，自己保留关键牌。（来源：[1]）
- 缓释告知队友自己手牌情况，由队友按需要修改判定结果；诸葛瑾后置位发挥优于前置位。（来源：[2]）
- 弘援帮助队友获得额外的牌；友方需要判定时发动缓释调整结果，回合外用红色牌发动明哲保证手牌数量。（来源：[2]）
- 界版与标准版差异：缓释无变化；界版弘援改为每阶段限一次，当你一次获得至少两张牌后，你可以交给至多两名其他角色各一张牌。（来源：[3]）
- 缓释改判选择自己的手牌或装备区牌；发动前先挑好可交出的牌，别把闪桃无懈交出去。（来源：[4]）

### 弘援

- **给牌目标**：优先把补牌给有输出和用牌能力的队友；队友状态良好、手牌充足时，可以把弘援留给自己补空虚的手牌，造成有闪的假象，避免成为突破口。（来源：[1]）
- **使用时机**：摸牌阶段发动，回合外不再补牌；回合内先观察全场手牌与血线，再决定补队友还是自留。（来源：[1]）
- 弘援不是无脑发动：队友手牌充足时可少摸一张自留；回合外失去红牌触发明哲摸牌，避免自己成为反贼团队突破口。（来源：[4]）

### 明哲

- **代价取舍**：回合外失去红牌有摸牌震慑，保留红色闪桃与关键红锦囊；明哲是回合外防御威慑，别在回合内把红牌一次性打空。（来源：[1]）
- **补牌分配**：明哲摸回的牌优先续作防御牌；自己手牌紧张时，弘援优先留给队友，避免两头落空。（来源：[1]）
- 界版明哲为锁定技，当你于出牌阶段外失去红色牌后，你展示之并摸一张牌；标准版明哲是回合外因使用、打出或弃置失去红色牌后可以摸一张牌，非锁定、不展示。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（诸葛瑾）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 缓释**（诸葛瑾、界诸葛瑾）：判定前检查改判牌/花色；只为关键判定（乐/兵粮/闪电/八卦等）交牌。
- **结算 · 缓释**（诸葛瑾、界诸葛瑾）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **时机 · 弘援**（诸葛瑾、界诸葛瑾）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **时机 · 明哲**（诸葛瑾）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 明哲**（诸葛瑾）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 明哲**（诸葛瑾、界诸葛瑾）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **定位**（界诸葛瑾）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **机制 · 明哲**（界诸葛瑾）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 弘援**（界诸葛瑾）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugejin
```
