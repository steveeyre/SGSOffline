---
schema: 3
id: liulanzhi
name: 刘兰芝
status: auto-draft
sourceHash: a15f31427e407fef23c217ffcb4e0b59c7b4b60ee24b39c40365c81d7a7ef46d
---

# 刘兰芝（liulanzhi）

## 形态详情

- 技能组：刘兰芝（liulanzhi）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：10（长文本技能：相赴）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a15f31427e40`

- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：无
- 技能：相赴（`liulanzhi_xiangfu`）、一心（`liulanzhi_yixin`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：刘兰芝 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **转化优先级 · 相赴**：「相赴」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 相赴**：「相赴」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **转化优先级 · 一心**：「一心」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 技能组与差异

### 相赴（liulanzhi_xiangfu）

- 刘兰芝（liulanzhi） · `liulanzhi_xiangfu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每回合每项限一次，当你需要使用基本牌时，你可以选择一名其他异性角色，与其同时将手牌向对方调整一张，若你与其手牌数之差（你的手牌数减其手牌数）变化符合以下条件，则视为使用之：1.相思·正负性不变，【杀】；2.相逢·变为0，【酒】；3.相失·变为之前的相反数，【闪】；4.相守·未变化，【桃】。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/changxi-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play.ts`×4、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 16 处（`checks/engine/_checks-new-four-20261225.ts`×5、`checks/engine/_checks-xunshu-zu.ts`×5、`checks/engine/_checks-ai-b.ts`×2 等 6 个文件）；登记：否
- 文本一致性：一致

### 一心（liulanzhi_yixin）

- 刘兰芝（liulanzhi） · `liulanzhi_yixin`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你“相赴”唯一选择的其他角色视为拥有技能“相赴”。
  - 引用：实现 1 处（`src/engine/game-actions/changxi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-xunshu-zu.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘兰芝）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 相赴**（刘兰芝）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 相赴**（刘兰芝）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 相赴**（刘兰芝）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **回复 · 相赴**（刘兰芝）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **机制 · 一心**（刘兰芝）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 一心**（刘兰芝）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liulanzhi
```
