---
schema: 3
id: dongzhao_mou
name: 谋董昭
status: auto-draft
sourceHash: a11818b92e0fd1706254b32ca0a8af3806f6e4a8d9bffef046d04b961b044fe4
---

# 谋董昭（dongzhao_mou）

## 形态详情

- 技能组：谋董昭（dongzhao_mou）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：11（变体（谋））
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a11818b92e0f`
- 同族其他技能组（技能组不同，不合并）：[SP董昭（dongzhao_sp）](../generals/dongzhao_sp.md)、[董昭（dongzhao）](../generals/dongzhao.md)

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：谋（基武将：董昭（dongzhao））
- 技能：顺机（`dongzhao_mou_shunji`）、移势（`dongzhao_mou_yishi`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：谋董昭 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **给牌目标 · 顺机**：「顺机」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 顺机**：「顺机」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 移势**：「移势」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 移势**：「移势」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 顺机（dongzhao_mou_shunji）

- 谋董昭（dongzhao_mou） · `dongzhao_mou_shunji`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：每轮每名角色限一次，当一名角色受到伤害后，你可摸至多两张牌，然后交给其等量张牌。若你因此失去了一个牌名的所有牌（每个牌名限一次），你对其造成一点伤害。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/mou-new-batch-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-mou-new-batch.ts`×3）；登记：否
- 文本一致性：一致

### 移势（dongzhao_mou_yishi）

- 谋董昭（dongzhao_mou） · `dongzhao_mou_yishi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可保留手牌中每个花色各一张牌并展示，将其余牌置入弃牌堆，然后移动场上的一张牌。若你未因此失去手牌，直到你的下个回合开始，你不因使用失去与移动牌花色相同的牌后，摸一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/mou-new-batch-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-mou-new-batch.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋董昭）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 顺机**（谋董昭）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 顺机**（谋董昭）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 移势**（谋董昭）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 移势**（谋董昭）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 移势**（谋董昭）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dongzhao_mou
```
