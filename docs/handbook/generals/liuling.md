---
schema: 3
id: liuling
name: 刘伶
status: auto-draft
sourceHash: 8867a2c5db13fb0c87d099b604a8c79b944fb48e6a8e61bb74ed2402b470153c
---

# 刘伶（liuling）

## 形态详情

- 技能组：刘伶（liuling）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：8
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`8867a2c5db13`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：酾醉（`liuling_shizui`）、啸野（`liuling_xiaoye`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 酾醉**：「酾醉」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **转化优先级 · 酾醉**：「酾醉」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **转化优先级 · 啸野**：「啸野」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 技能组与差异

### 酾醉（liuling_shizui）

- 刘伶（liuling） · `liuling_shizui`（被动技（passive）；on_used_as_target）
  - 权威描述：每回合限一次。当你成为基本牌或普通锦囊牌的目标后，你可以弃置一张牌，然后视为使用一张【酒】。若你弃置的牌与其使用的牌花色相同，则此牌对你无效：若你弃置的牌为♣️，则你获得其使用的牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/liuling-yuanhuan-fuqian-yangzhi-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-liuling-yuanhuan-fuqian-yangzhi.ts`×3、`checks/engine/_checks-brawl-offense-78.ts`×2）；登记：否
- 文本一致性：一致

### 啸野（liuling_xiaoye）

- 刘伶（liuling） · `liuling_xiaoye`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：一名角色的结束阶段开始时，若你于当前回合内使用过【酒】，则你可以视为使用一张其于本回合内使用过的【杀】或普通锦囊牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/liuling-yuanhuan-fuqian-yangzhi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-78.ts`×2、`checks/engine/_checks-liuling-yuanhuan-fuqian-yangzhi.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘伶）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 酾醉**（刘伶）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 酾醉**（刘伶）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 酾醉**（刘伶）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 酾醉**（刘伶）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 酾醉**（刘伶）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **边界 · 酾醉**（刘伶）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 啸野**（刘伶）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **结算 · 啸野**（刘伶）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liuling
```
