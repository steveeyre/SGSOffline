---
schema: 3
id: zhangbao
name: 张宝
status: auto-draft
sourceHash: 1ab4e2c6237a6cdb4cbf5392272ef444f0626fb23e3e5542303f5546339cfd8d
---

# 张宝（zhangbao）

## 形态详情

- 技能组：张宝（zhangbao）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：10（长文本技能：授符）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`1ab4e2c6237a`

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：授符（`zhangbao_shoufu`）、咒缚（`zhangbao_zhoufu`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 授符**：「授符」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 授符**：「授符」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **卖血安全线 · 咒缚**：「咒缚」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 咒缚**：「咒缚」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 技能组与差异

### 授符（zhangbao_shoufu）

- 张宝（zhangbao） · `zhangbao_shoufu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以摸一张牌，将一张手牌明置于一名武将牌上没有“箓”的其他角色的武将牌上，称为“箓”，直到其受到伤害或于其弃牌阶段弃置至少两张与“箓”同类型的牌。有“箓”的角色不能使用或打出与“箓”同类型的牌。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/liuhong-zhangbao-xiahouba-skills.ts`×1）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1 等 4 个文件）；检查 10 处（`checks/engine/_checks-brawl-offense-78.ts`×4、`checks/engine/_checks-liuhong-zhangbao-xiahouba.ts`×3、`checks/engine/ai-wiring-baseline.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

### 咒缚（zhangbao_zhoufu）

- 张宝（zhangbao） · `zhangbao_zhoufu`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到1点伤害后，你可以观看伤害来源的所有手牌，然后弃置其中一种花色的所有手牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/liuhong-zhangbao-xiahouba-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-offense-78.ts`×2、`checks/engine/_checks-liuhong-zhangbao-xiahouba.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张宝）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 授符**（张宝）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 授符**（张宝）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 授符**（张宝）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 咒缚**（张宝）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 咒缚**（张宝）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 咒缚**（张宝）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangbao
```
