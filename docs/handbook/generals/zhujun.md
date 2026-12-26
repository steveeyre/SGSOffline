---
schema: 3
id: zhujun
name: 朱儁
status: auto-draft
sourceHash: 10e30a7fd23fe11fa8f559fe183751a97374b9bd59b58b4ba79f86f6d76fb6bf
---

# 朱儁（zhujun）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：朱儁（zhujun）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：2
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`10e30a7fd23f`
- 同族其他技能组（技能组不同，不合并）：[闪朱儁（zhujun_shan）](../generals/zhujun_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 摧破**：「摧破」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 朱儁（zhujun） | 4 / male / qun | `brawl` | 直伤 / 技能直伤 | 摧破 | auto-draft |

## 技能组与差异

### 摧破（zhujun_cuipo）

- 朱儁（zhujun） · `zhujun_cuipo`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你于一回合内使用第X张牌时（X为此牌牌名字数），若此牌为伤害牌，则此牌造成的伤害+X，否则你摸X张牌。
  - 引用：实现 2 处（`src/engine/game-actions/wangyun-zu-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-4b.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（朱儁）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **机制 · 摧破**（朱儁）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 朱儁（zhujun）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：摧破（`zhujun_cuipo`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhujun
```
