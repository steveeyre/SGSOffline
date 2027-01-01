---
schema: 3
id: liuhong
name: 刘宏
status: auto-draft
sourceHash: 101606b416b8f673c0e6669b042f1f42178b6a44e08840f0181066bd2fc507e5
---

# 刘宏（liuhong）

## 形态详情

- 技能组：刘宏（liuhong）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`101606b416b8`

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：鬻爵（`liuhong_yujue`）、图兴（`liuhong_tuxing`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 鬻爵**：「鬻爵」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 鬻爵**：「鬻爵」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 鬻爵（liuhong_yujue）

- 刘宏（liuhong） · `liuhong_yujue`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以废除你的一个装备栏，然后选择有手牌的一名其他角色，令其交给你一张手牌，然后其获得技能“执笏”直到你的下回合开始。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/liuhong-zhangbao-xiahouba-skills.ts`×1）；AI 3 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-liuhong-zhangbao-xiahouba.ts`×4、`checks/engine/_checks-brawl-offense-78.ts`×3、`checks/engine/ai-wiring-baseline.ts`×2）；登记：否
- 文本一致性：一致

### 图兴（liuhong_tuxing）

- 刘宏（liuhong） · `liuhong_tuxing`（锁定技（locked）；on_hp_changed）
  - 权威描述：锁定技，每当你废除一个装备栏时，你加1点体力上限并回复1点体力。你所有装备栏均废除后，你减4点体力上限，然后本局游戏你造成的伤害+1。
  - 引用：实现 2 处（`src/engine/game-actions/liuhong-tuxing-notify.ts`×1、`src/engine/game-actions/liuhong-zhangbao-xiahouba-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-liuhong-zhangbao-xiahouba.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘宏）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 鬻爵**（刘宏）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 鬻爵**（刘宏）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 图兴**（刘宏）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **回复 · 图兴**（刘宏）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liuhong
```
