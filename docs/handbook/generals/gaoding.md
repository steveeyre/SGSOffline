---
schema: 3
id: gaoding
name: 高定
status: auto-draft
sourceHash: 6317f41aebc54dadf90b62734feaf71fe2ee0ee9e162c4d21e1d13e8f7b5b186
---

# 高定（gaoding）

## 形态详情

- 技能组：高定（gaoding）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`6317f41aebc5`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 高定（gaoding） | 4 / male / qun | `brawl` | 控制 / 影响手牌 | 叛探、蛮异 | auto-draft |

### 高定（gaoding）

- 定位：控制 / 影响手牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 副标签：直伤/技能直伤
- 技能：叛探（`gaoding_pantan`）、蛮异（`gaoding_manyi`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 叛探**：「叛探」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 叛探**：「叛探」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **发动时机 · 蛮异**：「蛮异」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 蛮异**：「蛮异」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 叛探（gaoding_pantan）

- 高定（gaoding） · `gaoding_pantan`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将一张牌当【知己知彼】使用，若因此转化与观看的牌包含：伤害牌，你摸一张牌；相同牌名，你视为使用【决斗】，若均满足，你变更势力。
  - 引用：实现 1 处（`src/engine/game-actions/generals-shared.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-ai-legality.ts`×2、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-generals-shared.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 蛮异（gaoding_manyi）

- 高定（gaoding） · `gaoding_manyi`（主动技（active）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以选择一项：1.对一名与你本回合开始时势力相同但此时不同的角色造成1点伤害；2.令一名与你此时势力相同的角色摸两张牌，背水：你不能变更至本回合开始时的势力。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/generals-shared.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-generals-shared.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（高定）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 叛探**（高定）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 叛探**（高定）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 叛探**（高定）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 蛮异**（高定）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=gaoding
```
