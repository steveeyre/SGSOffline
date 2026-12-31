---
schema: 3
id: huangzu_shi
name: 势黄祖
status: auto-draft
sourceHash: 7978d9383c1951144c562de87852703183c8d3f02fe7112c03b5fa3f6d7f306b
---

# 势黄祖（huangzu_shi）

## 形态详情

- 技能组：势黄祖（huangzu_shi）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：11（变体（势）；长文本技能：断鞅）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`7978d9383c19`
- 同族其他技能组（技能组不同，不合并）：[黄祖（huangzu）](../generals/huangzu.md)

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：势（基武将：黄祖（huangzu））
- 技能：鸱张（`huangzu_shi_chizhang`）、断鞅（`huangzu_shi_duanyang`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 鸱张**：「鸱张」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **使用时机 · 断鞅**：「断鞅」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **补牌分配 · 断鞅**：「断鞅」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 鸱张（huangzu_shi_chizhang）

- 势黄祖（huangzu_shi） · `huangzu_shi_chizhang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用伤害类卡牌无距离限制。当你使用手牌中除闪电外的伤害类卡牌指定目标后，你可以弃置若干张手牌，令其他角色不能使用或者打出与你以此法弃置牌颜色相同的牌响应此牌。
  - 引用：实现 3 处（`src/engine/game-actions/card-play.ts`×1、`src/engine/game-actions/zu-zhuge-misc-skills.ts`×1、`src/engine/legal-actions.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-card.ts`×3、`checks/engine/_checks-brawl-offense-19.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 断鞅（huangzu_shi_duanyang）

- 势黄祖（huangzu_shi） · `huangzu_shi_duanyang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合限一次，当你不因使用失去手牌后，你可以将其中随机一张【杀】置于武将牌上，并于本阶段结束时使用之（无次数限制）；当你以此法使用【杀】造成伤害后，你可以重铸受伤角色区域里的至多两张牌，然后你摸四张牌。
  - 引用：实现 1 处（`src/engine/game-actions/zu-zhuge-misc-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（势黄祖）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 鸱张**（势黄祖）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 鸱张**（势黄祖）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 鸱张**（势黄祖）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 断鞅**（势黄祖）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 断鞅**（势黄祖）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangzu_shi
```
