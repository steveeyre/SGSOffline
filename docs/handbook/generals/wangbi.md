---
schema: 3
id: wangbi
name: 王必
status: auto-draft
sourceHash: 0d99dd146a50fe1bf34cc4d1ab829cc10a3dbfba4f6d68e7b9f2363016478308
---

# 王必（wangbi）

## 形态详情

- 技能组：王必（wangbi）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`0d99dd146a50`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：指逆（`wangbi_zhini`）、炴营（`wangbi_yingying`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 指逆**：「指逆」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 技能组与差异

### 指逆（wangbi_zhini）

- 王必（wangbi） · `wangbi_zhini`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以选择一名其他角色并依次执行下列操作：展示其三张牌；重铸其两张牌；弃置其一张牌，然后若此过程中：出现过三张伤害牌，你对其造成1点伤害；三次均出现伤害牌，其翻面。
  - 引用：实现 1 处（`src/engine/game-actions/wangbi-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-wangbi.ts`×2、`checks/engine/_checks-ai-b.ts`×1）；登记：否
- 文本一致性：一致

### 炴营（wangbi_yingying）

- 王必（wangbi） · `wangbi_yingying`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以重铸任意名角色共计三张牌，若均为你的牌，你可以依次蓄谋之；失去基本牌的角色可以将一张牌当【火攻】或火【杀】对你使用，且你可以使用被重铸的牌进行响应。
  - 引用：实现 2 处（`src/engine/ai-respond/dodge-or-aoe.ts`×1、`src/engine/game-actions/wangbi-skills.ts`×1）；AI 2 处（`src/engine/ai-reference-variants.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-wangbi.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王必）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 指逆**（王必）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 指逆**（王必）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 指逆**（王必）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **时机 · 炴营**（王必）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangbi
```
