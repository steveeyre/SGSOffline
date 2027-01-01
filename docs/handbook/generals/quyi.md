---
schema: 3
id: quyi
name: 麹义
status: auto-draft
sourceHash: a2d964da3c49c674fa50c944d8e4b9f7390510bc45d93ce62623befc551b748a
guideCovers: ["卖血安全线·骄恣"]
---

# 麹义（quyi）

## 形态详情

- 技能组：麹义（quyi）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：7（无检查引用：伏骑）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`a2d964da3c49`

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：伏骑（`quyi_fuqi`）、骄恣（`quyi_jiaozi`）
- 审校状态：auto-draft

## 技能组与差异

### 伏骑（quyi_fuqi）

- 麹义（quyi） · `quyi_fuqi`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你使用【杀】或普通锦囊牌指定目标后，与你距离为1的其他角色不能响应此牌。
  - 引用：实现 3 处（`src/engine/game-actions/card-play.ts`×1、`src/engine/game-actions/skill-core.ts`×1、`src/engine/negate.ts`×1）；AI 3 处（`src/engine/ai-locked-play.ts`×2、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 骄恣（quyi_jiaozi）

- 麹义（quyi） · `quyi_jiaozi`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，当你造成或受到伤害时，若你的手牌数为全场唯一最多，此伤害+1。
  - 引用：实现 4 处（`src/engine/game-actions/quyi-skills.ts`×2、`src/engine/general-meta.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 3 处（`src/engine/ai-locked-play.ts`×2、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-engine-rules.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [麹义武将攻略：伏骑封响应与骄恣加伤（站点：三国杀移动版官网）](https://www.sanguosha.cn/index.php/pc/guide-info-165.html)
- [2] [【核心团攻略】定叫你有来无回——麹义（站点：三国杀官方社区）](https://club.sanguosha.com/young/thread-1441561-1-1.html)

### 伏骑

- 出牌顺序：手牌最多时先放锦囊再出杀，规划好本回合剩余手牌；距离1以内的目标伏骑不能响应，优先压身边的敌人。（来源：[1]）
- 伏骑不要上+1坐骑扩大不到封响应范围，反而会让身边目标脱离距离1。（来源：[1]）

### 骄恣

- 骄恣锁定技：造成或受到伤害时，若你的手牌数为全场唯一最多，此伤害+1；自己手牌最多时，打出去的伤害加成，挨打的伤害也会加成。（来源：[1]）
- **卖血安全线**：手牌全场唯一最多时不要硬吃强命伤害，骄恣会把受到的伤害一并放大；面对小乔、界夏侯惇等能卡手牌数的角色，容易被反杀，提前留闪或下掉自己手牌。（来源：[1]）
- 骄恣加伤只在手牌唯一最多时触发，铁索连环属性伤可多次叠加加成；传导伤害只从起点计算，别期待链式多次加伤。（来源：[2]）
- 手牌被敌人故意压到并列最多时骄恣不触发，自己回合内注意别把牌打空后再遭集火。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（麹义）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **机制 · 伏骑**（麹义）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 伏骑**（麹义）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **机制 · 骄恣**（麹义）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=quyi
```
