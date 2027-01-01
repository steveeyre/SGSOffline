---
schema: 3
id: furong
name: 傅肜
status: auto-draft
sourceHash: 9c3df42662100857ec24cf64939cabadd434700b8e0db2460784eaaea023009c
---

# 傅肜（furong）

## 形态详情

- 技能组：傅肜（furong）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：8
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`9c3df4266210`

- 体力/性别/势力：5 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：益烈（`furong_yilie`）、断拒（`furong_duanju`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 益烈**：「益烈」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 益烈**：「益烈」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **转化优先级 · 断拒**：「断拒」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **代价取舍 · 断拒**：「断拒」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 技能组与差异

### 益烈（furong_yilie）

- 傅肜（furong） · `furong_yilie`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将所有手牌当作【杀】使用，此【杀】无视距离，并可以选择至多等量名角色为目标。然后你可以体力上限-1，并将手牌摸至体力上限。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/futong-zhugedan-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-brawl-offense-78.ts`×4、`checks/engine/_checks-new-batch-1229.ts`×2、`checks/engine/ai-wiring-baseline.ts`×2）；登记：否
- 文本一致性：一致

### 断拒（furong_duanju）

- 傅肜（furong） · `furong_duanju`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每个回合限一次，你可以将所有手牌当作【闪】使用，并摸等量减一张牌。然后你可以使用一张牌，或弃置一名其他角色装备区的一张牌。
  - 引用：实现 2 处（`src/engine/ai-respond/dodge-or-aoe.ts`×1、`src/engine/game-actions/futong-zhugedan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-new-batch-1229.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（傅肜）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 益烈**（傅肜）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 益烈**（傅肜）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 益烈**（傅肜）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **边界 · 益烈**（傅肜）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 断拒**（傅肜）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 断拒**（傅肜）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 断拒**（傅肜）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 断拒**（傅肜）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=furong
```
