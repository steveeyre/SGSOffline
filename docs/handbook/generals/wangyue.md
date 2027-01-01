---
schema: 3
id: wangyue
name: 王越
status: auto-draft
sourceHash: 4cb4656034d573f7553b830c109263373dc6986ef881d36f53dffb6fd3953a16
---

# 王越（wangyue）

## 形态详情

- 技能组：王越（wangyue）
- 定位：直伤 / 决斗
- 合并形态数：1
- 审校优先级：10（长文本技能：剑道）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4cb4656034d5`

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：试锋（`wangyue_shifeng`）、剑道（`wangyue_jiandao`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 试锋**：「试锋」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **转化优先级 · 剑道**：「剑道」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **代价取舍 · 剑道**：「剑道」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 技能组与差异

### 试锋（wangyue_shifeng）

- 王越（wangyue） · `wangyue_shifeng`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合每项限一次：1.当其他角色使用目标包含你的伤害牌结算结束后，你可以视为对其使用一张【决斗】；2.当其他角色使用【决斗】指定目标后，若目标不包含你，你可以获得此牌并将目标改为你。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/card-play-tricks.ts`×1、`src/engine/game-actions/wangyue-resolve.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-wangyue-wenyang-sunquan-20261227.ts`×4）；登记：否
- 文本一致性：一致

### 剑道（wangyue_jiandao）

- 王越（wangyue） · `wangyue_jiandao`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，①你的伤害类锦囊牌均视为【决斗】；②当你使用的【决斗】或目标包含你的伤害牌结算结束后，你随机获得一张伤害牌（此牌使用时无次数限制）；③当你因【决斗】造成伤害后，你使用下一张【杀】指定目标后，目标角色选择一项：弃置一张基本牌，或不能响应此【杀】；④当你偶数次造成伤害后，你本局游戏【杀】造成的伤害+1，然后将手牌中一张非伤害牌置入弃牌堆并随机获得一张伤害牌。
  - 引用：实现 6 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/card-use.ts`×1、`src/engine/game-actions/respond-tail.ts`×1 等 6 个文件）；AI 2 处（`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-wangyue-wenyang-sunquan-20261227.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王越）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 试锋**（王越）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 试锋**（王越）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 试锋**（王越）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **机制 · 剑道**（王越）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 剑道**（王越）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 剑道**（王越）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangyue
```
