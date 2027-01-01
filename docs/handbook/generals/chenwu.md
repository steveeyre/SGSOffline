---
schema: 3
id: chenwu
name: 陈武
status: auto-draft
sourceHash: db6d0ab2f9071cb32c591078d8b20f2484efd9ec7c58f4ea5cddc9a9e4cc443b
---

# 陈武（chenwu）

## 形态详情

- 技能组：陈武（chenwu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`db6d0ab2f907`

- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：毅烈（`chenwu_yilie`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 毅烈**：「毅烈」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 毅烈**：「毅烈」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 毅烈（chenwu_yilie）

- 陈武（chenwu） · `chenwu_yilie`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，若你本回合使用基本牌和摸两张牌的次数相同，你使用【杀】无次数限制，锦囊牌视为【无中生有】。
  - 引用：实现 2 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/yuanshao-sp-skills.ts`×1）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 1 处（`checks/engine/_checks-chenwu.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（陈武）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 毅烈**（陈武）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 毅烈**（陈武）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chenwu
```
