---
schema: 3
id: xiahouyuan_sp
name: SP夏侯渊
status: auto-draft
sourceHash: 78b86ec01882328c753dae197ebc9a76204d57f659482c76b2128bf84fbde294
---

# SP夏侯渊（xiahouyuan_sp）

## 形态详情

- 技能组：SP夏侯渊（xiahouyuan_sp）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：7（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`78b86ec01882`
- 同族其他技能组（技能组不同，不合并）：[夏侯渊 / 界夏侯渊（xiahouyuan）](../generals/xiahouyuan&xiahouyuan_jie.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP夏侯渊（xiahouyuan_sp） | 4 / male / wei | `brawl` | 菜刀 / 多刀 | 神速 | auto-draft |

### SP夏侯渊（xiahouyuan_sp）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：夏侯渊（xiahouyuan））
- 技能：神速（`xiahouyuan_sp_shensu`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xiahouyuan_sp.json`。

## 技能组与差异

### 神速（xiahouyuan_sp_shensu）

- SP夏侯渊（xiahouyuan_sp） · `xiahouyuan_sp_shensu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：每轮开始时，你可以进行一个使用牌无距离限制的额外回合，在此回合结束时，你将武将牌翻面。
  - 引用：实现 1 处（`src/engine/game-actions/xiahouyuan-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP夏侯渊）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 神速**（SP夏侯渊）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 神速**（SP夏侯渊）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **目标 · 神速**（SP夏侯渊）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiahouyuan_sp
```
