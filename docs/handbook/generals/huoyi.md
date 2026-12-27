---
schema: 3
id: huoyi
name: 霍弋
status: auto-draft
sourceHash: 0b47df7b6864446b3fc220108a5e9cfc2661d1bd4683c89cfb08ad8f2f896129
---

# 霍弋（huoyi）

## 形态详情

- 技能组：霍弋（huoyi）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：2
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`0b47df7b6864`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 霍弋（huoyi） | 4 / male / shu | `brawl` | 菜刀 / 强中 | 继锋 | auto-draft |

### 霍弋（huoyi）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：继锋（`huoyi_jifeng`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/huoyi.json`。

## 技能组与差异

### 继锋（huoyi_jifeng）

- 霍弋（huoyi） · `huoyi_jifeng`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你需要使用你上两次使用的基本牌或普通锦囊牌中的唯一一张时，你将【杀】当之或将之当【无中生有】使用。
  - 引用：实现 1 处（`src/engine/game-actions/zaozhi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-card.ts`×3、`checks/engine/_checks-brawl-defs.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（霍弋）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 继锋**（霍弋）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huoyi
```
