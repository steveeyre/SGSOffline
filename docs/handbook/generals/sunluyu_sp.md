---
schema: 3
id: sunluyu_sp
name: SP孙鲁育
status: auto-draft
sourceHash: a3a4c7772a08c9e62a644d7f23c018f275c07d30b13f42d55848dd7767e0b994
guideCovers: ["代价取舍·魅步","代价取舍·穆穆","代价取舍·☆止息"]
---

# SP孙鲁育（sunluyu_sp）

## 形态详情

- 技能组：SP孙鲁育（sunluyu_sp）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：11（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`a3a4c7772a08`
- 同族其他技能组（技能组不同，不合并）：[孙鲁育（sunluyu）](../generals/sunluyu.md)

- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：SP（基武将：孙鲁育（sunluyu））
- 技能：魅步（`sunluyu_sp_meibu`）、穆穆（`sunluyu_sp_mumu`）、☆止息（`sunluyu_sp_zhixi`）
- 审校状态：auto-draft

## 技能组与差异

### 魅步（sunluyu_sp_meibu）

- SP孙鲁育（sunluyu_sp） · `sunluyu_sp_meibu`（被动技（passive）；on_action_start）
  - 权威描述：其他角色的出牌阶段开始时，若你在其攻击范围内，你可以弃置一张牌，令该角色于本阶段获得技能“止息”。当其因“止息”弃置牌时，若此牌与你发动此技能弃置的牌花色相同，你获得之。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/sunluyu-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-ai-strategy-ag.ts`×2、`checks/engine/_checks-new-four-20261225.ts`×2）；登记：否
- 文本一致性：一致

### 穆穆（sunluyu_sp_mumu）

- SP孙鲁育（sunluyu_sp） · `sunluyu_sp_mumu`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以弃置/获得一名其他角色装备区里的一张牌，然后你本阶段使用【杀】的次数上限+1/-1。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/sunluyu-sp-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-branches.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-ai-strategy-ag.ts`×2、`checks/engine/_checks-new-four-20261225.ts`×2）；登记：否
- 文本一致性：一致

### ☆止息（sunluyu_sp_zhixi）

- SP孙鲁育（sunluyu_sp） · `sunluyu_sp_zhixi`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你于出牌阶段使用【杀】或普通锦囊牌时，弃置一张手牌。
  - 引用：实现 1 处（`src/engine/game-actions/sunluyu-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-new-four-20261225.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀:孙鲁育 武将词条（SP版·魅步/穆穆/止息）（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E5%AD%99%E9%B2%81%E8%82%B2)
- [2] [孙鲁育 武将技（2024珍藏版）（站点：三国杀 Wiki·Fandom）](https://sanguosha.fandom.com/zh/wiki/%E5%AD%99%E9%B2%81%E8%82%B2)

### 魅步

- 魅步代价取舍：其他角色出牌阶段开始时，弃一张牌令其本阶段获得止息；其因止息弃置牌时，若此牌与你发动魅步弃置的牌花色相同，你获得之；记清自己弃牌花色，引导对手弃同花色牌以便回收。（来源：[1]）

### 穆穆

- 穆穆代价取舍：出牌阶段开始弃置或获得一名其他角色装备区里的一张牌：弃置则本阶段使用杀次数上限+1，获得则杀次数上限-1；想多出刀就弃敌方装备，想保防具就拿装备但牺牲本回合杀次数。（来源：[1]）
- 穆穆选择弃装备还是拿防具要看自己手牌与装备结构：手牌足、需要压敌距离时拆装备；手牌缺防具、回合外压力大时拿防具，回合内不再强求出杀。（来源：[2]）

### ☆止息

- ☆止息代价取舍：使用杀或普通锦囊牌时须弃一张手牌；每用一张关键牌都要算上手牌消耗，别在空手牌时强开锦囊，弃牌素材优先冗余小牌。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP孙鲁育）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 魅步**（SP孙鲁育）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 魅步**（SP孙鲁育）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 魅步**（SP孙鲁育）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 魅步**（SP孙鲁育）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 穆穆**（SP孙鲁育）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 穆穆**（SP孙鲁育）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · ☆止息**（SP孙鲁育）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · ☆止息**（SP孙鲁育）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunluyu_sp
```
