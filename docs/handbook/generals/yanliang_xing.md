---
schema: 3
id: yanliang_xing
name: 星颜良
status: auto-draft
sourceHash: 8fa364fcec6a9b412d6a8ea76230ed85798efb146567561a1d179883713c0452
---

# 星颜良（yanliang_xing）

## 形态详情

- 技能组：星颜良（yanliang_xing）
- 定位：直伤 / 决斗
- 合并形态数：1
- 审校优先级：6
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`8fa364fcec6a`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 星颜良（yanliang_xing） | 4 / male / qun | `brawl` | 直伤 / 决斗 | 骁决、促狭 | auto-draft |

### 星颜良（yanliang_xing）

- 定位：直伤 / 决斗
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：骁决（`yanliang_xing_xiaojue`）、促狭（`yanliang_xing_cuxia`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 骁决**：「骁决」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 骁决**：「骁决」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 促狭**：「促狭」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 促狭**：「促狭」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 骁决（yanliang_xing_xiaojue）

- 星颜良（yanliang_xing） · `yanliang_xing_xiaojue`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限两次，你可视为使用一张【决斗】。你使用【决斗】指定唯一目标后，你可重铸若干张牌，然后你重铸此牌目标等量张牌，且令你与其本回合只能使用或打出因此重铸获得的牌。
  - 引用：实现 1 处（`src/engine/game-actions/zhugeguo-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-state.ts`×4、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 促狭（yanliang_xing_cuxia）

- 星颜良（yanliang_xing） · `yanliang_xing_cuxia`（锁定技（locked）；on_used_as_target）
  - 权威描述：锁定技，体力值大于你或本轮对你造成过伤害的其他角色对你使用牌时，你令其随机弃置一张手牌（若其两个条件均满足，则你摸一张牌）。
  - 引用：实现 1 处（`src/engine/game-actions/zhugeguo-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（星颜良）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 骁决**（星颜良）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 骁决**（星颜良）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **机制 · 促狭**（星颜良）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 促狭**（星颜良）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yanliang_xing
```
