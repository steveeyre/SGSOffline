---
schema: 3
id: xiahouba
name: 夏侯霸
status: auto-draft
sourceHash: df2b6031bf8147cdee6fc829579f3429ae3f3710274d01912f0f200e5040f158
---

# 夏侯霸（xiahouba）

## 形态详情

- 技能组：夏侯霸（xiahouba）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`df2b6031bf81`

- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：毁驾（`xiahouba_huijia`）、托心（`xiahouba_tuoxin`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 毁驾**：「毁驾」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 毁驾**：「毁驾」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **给牌目标 · 托心**：「托心」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 技能组与差异

### 毁驾（xiahouba_huijia）

- 夏侯霸（xiahouba） · `xiahouba_huijia`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置场上一张装备牌，视为使用一张无距离与次数限制的【杀】。此【杀】结算结束后，若弃置的不为你/为你的牌且此【杀】未造成/造成过伤害，你弃置两张手牌/你摸两张牌。
  - 引用：实现 1 处（`src/engine/game-actions/liuhong-zhangbao-xiahouba-skills.ts`×1）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1 等 4 个文件）；检查 8 处（`checks/engine/_checks-liuhong-zhangbao-xiahouba.ts`×4、`checks/engine/_checks-brawl-offense-78.ts`×2、`checks/engine/ai-wiring-baseline.ts`×2）；登记：否
- 文本一致性：一致

### 托心（xiahouba_tuoxin）

- 夏侯霸（xiahouba） · `xiahouba_tuoxin`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以令一名其他角色交给你至少一张牌，然后直到回合结束，当你造成伤害时，其摸一张牌。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/liuhong-zhangbao-xiahouba-skills.ts`×1）；AI 3 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-liuhong-zhangbao-xiahouba.ts`×4、`checks/engine/_checks-brawl-offense-78.ts`×3、`checks/engine/_checks-preselect-five.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（夏侯霸）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 毁驾**（夏侯霸）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 毁驾**（夏侯霸）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 毁驾**（夏侯霸）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 毁驾**（夏侯霸）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 毁驾**（夏侯霸）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 托心**（夏侯霸）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiahouba
```
