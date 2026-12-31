---
schema: 3
id: caozhen_sp
name: SP曹真
status: auto-draft
sourceHash: bcd69926281a6d62bf1ce0bdc15b155270735ea49979fb01dfb47d353b1928e5
---

# SP曹真（caozhen_sp）

## 形态详情

- 技能组：SP曹真（caozhen_sp）
- 定位：控制 / 封牌
- 合并形态数：1
- 审校优先级：9（变体（SP）；长文本技能：司敌）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`bcd69926281a`
- 同族其他技能组（技能组不同，不合并）：[曹真（caozhen）](../generals/caozhen.md)、[势曹真（caozhen_shi）](../generals/caozhen_shi.md)

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：曹真（caozhen））
- 技能：司敌（`caozhen_sp_sidi`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 司敌**：「司敌」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 司敌**：「司敌」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 司敌（caozhen_sp_sidi）

- SP曹真（caozhen_sp） · `caozhen_sp_sidi`（被动技（passive）；on_game_start）
  - 权威描述：游戏开始时和结束阶段，你可以将一张非基本牌置于武将牌上，称为“司”。其他角色的出牌阶段开始时，你可以移去一张“司”，然后该角色于此阶段内不能使用或打出与此“司”颜色相同的牌。此阶段结束时，若其没有使用【杀】，视为对其使用一张【杀】；若其没有使用锦囊牌，你摸两张牌
  - 引用：实现 1 处（`src/engine/game-actions/caozhen-sp-skills.ts`×1）；AI 2 处（`src/engine/ai-reference-variants.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-caozhen-sp-fuhuanghou-yujin-new.ts`×3、`checks/engine/_checks-brawl-reference-96.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP曹真）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 司敌**（SP曹真）：触发时机 on_game_start：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 司敌**（SP曹真）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caozhen_sp
```
