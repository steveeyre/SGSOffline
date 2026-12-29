---
schema: 3
id: yanbaihu
name: 严白虎
status: auto-draft
sourceHash: e0681dd4a5e71648a5a59d4b920e81c2d5aa527318ab237dd6791ee5a564d724
---

# 严白虎（yanbaihu）

## 形态详情

- 技能组：严白虎（yanbaihu）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：7（无检查引用：寄篱）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`e0681dd4a5e7`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 严白虎（yanbaihu） | 4 / male / qun | `brawl` | 菜刀 / 多刀 | 雉盗、寄篱 | auto-draft |

### 严白虎（yanbaihu）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：雉盗（`yanbaihu_zhidao`）、寄篱（`yanbaihu_jili`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/yanbaihu.json`。

## 技能组与差异

### 雉盗（yanbaihu_zhidao）

- 严白虎（yanbaihu） · `yanbaihu_zhidao`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，当你于出牌阶段内第一次对其他角色造成伤害后，你获得其每个区域内的各一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/yangxiu-yanbaihu-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-branches.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-4.ts`×1）；登记：否
- 文本一致性：一致

### 寄篱（yanbaihu_jili）

- 严白虎（yanbaihu） · `yanbaihu_jili`（锁定技（locked）；on_used_as_target）
  - 权威描述：锁定技，当一名与你距离为1的角色成为红色基本牌或红色普通锦囊牌的目标时，若你不为此牌的目标，你成为此牌的目标。
  - 引用：实现 1 处（`src/engine/game-actions/yangxiu-yanbaihu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（严白虎）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 雉盗**（严白虎）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **机制 · 寄篱**（严白虎）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 寄篱**（严白虎）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 寄篱**（严白虎）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yanbaihu
```
