---
schema: 3
id: wanniangongzhu
name: 万年公主
status: auto-draft
sourceHash: 1d144d3baa36dafd8d00bd9dc392549fe76d1a52044bf77516612c4a43d45f81
---

# 万年公主（wanniangongzhu）

## 形态详情

- 技能组：万年公主（wanniangongzhu）
- 定位：辅助 / 进攻辅助
- 合并形态数：1
- 审校优先级：6
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`1d144d3baa36`

- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：无
- 技能：枕戈（`wanniangongzhu_zhenge`）、兴汉（`wanniangongzhu_xinghan`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 枕戈**：「枕戈」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 兴汉**：「兴汉」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 枕戈（wanniangongzhu_zhenge）

- 万年公主（wanniangongzhu） · `wanniangongzhu_zhenge`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以令一名角色的攻击范围+1（每名角色至多+5）。若所有除其以外的角色都在其攻击范围内，你可以令其视为对你选择的另一名角色使用一张【杀】。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/wannian-jiangwei-shen-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-78.ts`×2、`checks/engine/_checks-preselect-five.ts`×1、`checks/engine/_checks-wannian-jiangwei-shen.ts`×1）；登记：否
- 文本一致性：一致

### 兴汉（wanniangongzhu_xinghan）

- 万年公主（wanniangongzhu） · `wanniangongzhu_xinghan`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，当被“枕戈”选择过的角色使用本回合的第一张【杀】造成伤害后，你摸一张牌（若你的手牌数不是全场唯一最多的，改为摸X张牌，X为其攻击范围且至多为5）。
  - 引用：实现 1 处（`src/engine/game-actions/wannian-jiangwei-shen-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-wannian-jiangwei-shen.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（万年公主）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 枕戈**（万年公主）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 枕戈**（万年公主）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 枕戈**（万年公主）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **机制 · 兴汉**（万年公主）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 兴汉**（万年公主）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wanniangongzhu
```
