---
schema: 3
id: fuqian
name: 傅佥
status: auto-draft
sourceHash: da88be1d48c3a4f3b1ca3fe09efd34467621080a6052554bd682c67cdd1624dd
---

# 傅佥（fuqian）

## 形态详情

- 技能组：傅佥（fuqian）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：8（长文本技能：绝勇）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`da88be1d48c3`

- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：破降（`fuqian_pojiang`）、绝勇（`fuqian_jueyong`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 破降**：「破降」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 破降**：「破降」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 技能组与差异

### 破降（fuqian_pojiang）

- 傅佥（fuqian） · `fuqian_pojiang`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以交给一名其他角色一张牌并摸三张牌，然后你移去所有“绝”并失去1点体力（你以此法获得的牌本回合不计入你的手牌上限）。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/liuling-yuanhuan-fuqian-yangzhi-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-liuling-yuanhuan-fuqian-yangzhi.ts`×2、`checks/engine/ai-wiring-baseline.ts`×2、`checks/engine/_checks-brawl-offense-78.ts`×1）；登记：否
- 文本一致性：一致

### 绝勇（fuqian_jueyong）

- 傅佥（fuqian） · `fuqian_jueyong`（锁定技（locked）；on_used_as_target）
  - 权威描述：锁定技，①当你成为一张不因“绝勇”使用的非转换且非虚拟的牌（【桃】和【酒】除外）指定的目标时，若你是此牌的唯一目标且此时“绝”的数量小于你的体力值，你取消之，然后将此牌置于你的武将牌上，称为“绝”。②结束阶段，若你有“绝”，则按照置入顺序从前到后依次结算“绝”，令其原使用者对你使用此牌（若此牌使用者不在场，则将此牌置入弃牌堆）。
  - 引用：实现 1 处（`src/engine/game-actions/liuling-yuanhuan-fuqian-yangzhi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-liuling-yuanhuan-fuqian-yangzhi.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（傅佥）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 破降**（傅佥）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 破降**（傅佥）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 破降**（傅佥）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **留牌 · 破降**（傅佥）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **机制 · 绝勇**（傅佥）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **回复 · 绝勇**（傅佥）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=fuqian
```
