---
schema: 3
id: wenpin_sp
name: SP文聘
status: auto-draft
sourceHash: 71e084fece0338d58dfade8638d02f2aa7a6c7601100f777682ecec963c5f465
---

# SP文聘（wenpin_sp）

## 形态详情

- 技能组：SP文聘（wenpin_sp）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：9（变体（SP））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`71e084fece03`
- 同族其他技能组（技能组不同，不合并）：[文聘 / 文聘-竞（wenpin）](../generals/wenpin&wenpin_jing.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP文聘（wenpin_sp） | 4 / male / wei | `brawl` | 防御 / 肉盾 | 庇部、金汤 | auto-draft |

### SP文聘（wenpin_sp）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：文聘（wenpin））
- 技能：庇部（`wenpin_sp_bibu`）、金汤（`wenpin_sp_jintang`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 庇部**：「庇部」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **代价取舍 · 庇部**：「庇部」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **卖血安全线 · 金汤**：「金汤」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 金汤**：「金汤」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 庇部（wenpin_sp_bibu）

- SP文聘（wenpin_sp） · `wenpin_sp_bibu`（被动技（passive）；on_used_as_target）
  - 权威描述：当你距离1以内的角色每回合首次成为不为你使用的【杀】或普通锦囊牌的唯一目标时，你可以弃置一张牌，将此牌的目标改为你
  - 引用：实现 6 处（`src/engine/game-actions/brawl-card-skills.ts`×2、`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×2）；登记：否
- 文本一致性：一致

### 金汤（wenpin_sp_jintang）

- SP文聘（wenpin_sp） · `wenpin_sp_jintang`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：一名角色的回合结束时，每达成一项，你便摸一张牌：1.本回合没有其他角色受到过伤害；2.你的手牌数不小于体力值。
  - 引用：实现 5 处（`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP文聘）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 庇部**（SP文聘）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 庇部**（SP文聘）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 庇部**（SP文聘）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 庇部**（SP文聘）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 金汤**（SP文聘）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wenpin_sp
```
