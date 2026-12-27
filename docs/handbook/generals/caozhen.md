---
schema: 3
id: caozhen
name: 曹真
status: auto-draft
sourceHash: a5079ab83762c83ec7eb1cb8041d1250a6c00fef78915b7391f9afe7c8fddc12
---

# 曹真（caozhen）

## 形态详情

- 技能组：曹真（caozhen）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a5079ab83762`
- 同族其他技能组（技能组不同，不合并）：[势曹真（caozhen_shi）](../generals/caozhen_shi.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 曹真（caozhen） | 4 / male / wei | `brawl` | 控制 / 限制出牌 | 镇敌、明伐 | auto-draft |

### 曹真（caozhen）

- 定位：控制 / 限制出牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：镇敌（`caozhen_zhendi`）、明伐（`caozhen_mingfa`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 镇敌**：「镇敌」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 镇敌**：「镇敌」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **发动时机 · 明伐**：「明伐」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 镇敌（caozhen_zhendi）

- 曹真（caozhen） · `caozhen_zhendi`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时或当你受到伤害后，你可以令一名角色摸一张牌，然后其不能使用和打出牌直到本回合结束或其的体力值改变。
  - 引用：实现 1 处（`src/engine/game-actions/caozhen-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-caozhen.ts`×2）；登记：否
- 文本一致性：一致

### 明伐（caozhen_mingfa）

- 曹真（caozhen） · `caozhen_mingfa`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以对一名体力值大于1的角色造成1点伤害，然后此技能失效直到其死亡或回复体力。
  - 引用：实现 1 处（`src/engine/game-actions/caozhen-skills.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-caozhen.ts`×6）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（曹真）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 镇敌**（曹真）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 明伐**（曹真）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **回复 · 明伐**（曹真）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caozhen
```
