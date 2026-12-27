---
schema: 3
id: zhangni
name: 张嶷
status: auto-draft
sourceHash: 5029675a7226bfc7b9f747522aa397a330d696ed0b27a3a1ea6dc4d089f52e31
---

# 张嶷（zhangni）

## 形态详情

- 技能组：张嶷（zhangni）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：9（无检查引用：矢志）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`5029675a7226`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张嶷（zhangni） | 4 / male / shu | `brawl` | 牌差 / 多摸牌 | 捐往、矢志 | auto-draft |

### 张嶷（zhangni）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：捐往（`zhangni_juanwang`）、矢志（`zhangni_shizhi`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 捐往**：「捐往」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 捐往**：「捐往」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 矢志**：「矢志」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 捐往（zhangni_juanwang）

- 张嶷（zhangni） · `zhangni_juanwang`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以与一名其他角色拼点，然后没赢的角色使用拼点牌中的伤害牌或失去 1 点体力，此流程重复至你赢。
  - 引用：实现 2 处（`src/engine/game-actions/pindian.ts`×1、`src/engine/game-actions/zhangni-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×3、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-ai.ts`×2、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 矢志（zhangni_shizhi）

- 张嶷（zhangni） · `zhangni_shizhi`（锁定技（locked）；弃牌阶段（on_discard））
  - 权威描述：锁定技，你失去最后手牌后，摸四张牌，然后若你体力上限大于1，减1点体力上限，否则结束回合。
  - 引用：实现 1 处（`src/engine/game-actions/zhangni-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张嶷）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 捐往**（张嶷）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 捐往**（张嶷）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 矢志**（张嶷）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangni
```
