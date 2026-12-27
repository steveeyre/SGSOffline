---
schema: 3
id: caochong_shu
name: 数曹冲
status: auto-draft
sourceHash: 830e9a31fa7828c6314e3cd881026087fd4f02cf07222d30d06e8b2f6c9b6d67
---

# 数曹冲（caochong_shu）

## 形态详情

- 技能组：数曹冲（caochong_shu）
- 定位：辅助 / 团队保护
- 合并形态数：1
- 审校优先级：8
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：2 条操作逻辑
- 本文件源哈希：`830e9a31fa78`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 数曹冲（caochong_shu） | 3 / male / wei | `brawl` | 辅助 / 团队保护 | 称象、仁心 | auto-draft |

### 数曹冲（caochong_shu）

- 定位：辅助 / 团队保护
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：称象（`caochong_shu_chengxiang`）、仁心（`caochong_shu_renxin`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 称象**：「称象」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 称象**：「称象」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 称象（caochong_shu_chengxiang）

- 数曹冲（caochong_shu） · `caochong_shu_chengxiang`（被动技（passive）；on_used_as_target）
  - 权威描述：你的手牌上限 +2。当你成为其他角色使用牌的目标时，你可以弃置至少两张 能通过加、减、乘、除和括号（每张牌恰好使用一次）算出此牌点数的 牌，以取消此牌的任意个目标，然后你摸两张牌
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/caochong-sp-skills.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-b22.ts`×2、`checks/engine/_checks-brawl-1221.ts`×2）；登记：否
- 文本一致性：一致

### 仁心（caochong_shu_renxin）

- 数曹冲（caochong_shu） · `caochong_shu_renxin`（被动技（passive）；濒死时（on_dying））
  - 权威描述：当其他角色进入濒死状态时，你可以翻面并弃置一张装备牌，令其将体力回复至1点。
  - 引用：实现 6 处（`src/engine/game-actions/caochong-skills.ts`×2、`src/engine/game-actions/brawl-passive-new-skills.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-b22.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀武将技能评析（曹冲·仁心）（站点：哔哩哔哩）](https://m.bilibili.com/opus/825473369771081799)

### 仁心

- 其他角色进入濒死状态时，你可以翻面并弃置一张装备牌（手牌或装备区均可），令其体力回复至1点；可防酒杀等多点伤害，只能救其他角色，因失去体力进入濒死等不适用本技能的场合不要强交。（来源：[1]）

### 其他要点

- 手牌中常备一张装备牌作为救援素材；不要把装备区防具全部用光，否则救队友时只能弃手牌装备，自己回合外会变脆。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（数曹冲）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 称象**（数曹冲）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 称象**（数曹冲）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 称象**（数曹冲）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **留牌 · 称象**（数曹冲）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 仁心**（数曹冲）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 仁心**（数曹冲）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 仁心**（数曹冲）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **回复 · 仁心**（数曹冲）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caochong_shu
```
