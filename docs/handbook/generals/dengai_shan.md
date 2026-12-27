---
schema: 3
id: dengai_shan
name: 闪邓艾
status: auto-draft
sourceHash: b2be60d9dd34083bf91ef595f9a5f9eb906e16dea6ae6a6a654a9ec7167296bb
---

# 闪邓艾（dengai_shan）

## 形态详情

- 技能组：闪邓艾（dengai_shan）
- 定位：控制 / 拆牌控制
- 合并形态数：1
- 审校优先级：14（变体（闪）；长文本技能：辟奇；无检查引用：骤临）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`b2be60d9dd34`
- 同族其他技能组（技能组不同，不合并）：[界邓艾（dengai）](../generals/dengai.md)、[SP邓艾（dengai_sp）](../generals/dengai_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪邓艾（dengai_shan） | 4 / male / wei | `brawl` | 控制 / 拆牌控制 | 辟奇、骤临 | auto-draft |

### 闪邓艾（dengai_shan）

- 定位：控制 / 拆牌控制
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：闪（未找到同名基武将，按独立卡处理）
- 副标签：拆装备
- 技能：辟奇（`dengai_shan_piqi`）、骤临（`dengai_shan_zhoushuo`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 辟奇**：「辟奇」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 辟奇**：「辟奇」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 辟奇（dengai_shan_piqi）

- 闪邓艾（dengai_shan） · `dengai_shan_piqi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限两次，你可以视为对一名其他角色使用【顺手牵羊】（两次目标不能为同一名）。此牌结算过程中目标及其相邻角色可令【闪】视为【无懈可击】直到本回合结束，然后你再视为对其及一名如此做的角色使用【杀】。
  - 引用：实现 3 处（`src/engine/game-actions/dengai-shan-skills.ts`×1、`src/engine/game-actions/respond-batch.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-shan18.ts`×4）；登记：否
- 文本一致性：一致

### 骤临（dengai_shan_zhoushuo）

- 闪邓艾（dengai_shan） · `dengai_shan_zhoushuo`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，当你使用【杀】造成伤害时，若本回合开始时你不在受伤角色的攻击范围内，此伤害+1。
  - 引用：实现 1 处（`src/engine/game-actions/dengai-shan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪邓艾）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **目标**（闪邓艾）：拆装备标签：优先拆掉能改变距离/防御/爆发的关键装备。
- **时机 · 辟奇**（闪邓艾）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 辟奇**（闪邓艾）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **机制 · 骤临**（闪邓艾）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 骤临**（闪邓艾）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dengai_shan
```
