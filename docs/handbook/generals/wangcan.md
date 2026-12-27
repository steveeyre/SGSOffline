---
schema: 3
id: wangcan
name: 王粲
status: auto-draft
sourceHash: 375d5ffa772311e5610fbb9a2362454423c1441808d3da52d6bf15c22e5dd9cd
---

# 王粲（wangcan）

## 形态详情

- 技能组：王粲（wangcan）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：12
- 需作者确认：6 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`375d5ffa7723`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 王粲（wangcan） | 3 / male / wei | `brawl` | 辅助 / 条件补牌 | 散文、七哀、登楼 | auto-draft |

### 王粲（wangcan）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：散文（`wangcan_sanwen`）、七哀（`wangcan_qiai`）、登楼（`wangcan_denglou`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 散文**：「散文」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **代价取舍 · 散文**：「散文」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **给牌目标 · 七哀**：「七哀」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **使用时机 · 七哀**：「七哀」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **使用时机 · 登楼**：「登楼」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **补牌分配 · 登楼**：「登楼」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 散文（wangcan_sanwen）

- 王粲（wangcan） · `wangcan_sanwen`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：每回合限一次，当你获得牌时，若你手中有与这些牌牌名相同的牌，你可以展示之，弃置获得的同名牌，摸弃牌数两倍数量的牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/wangcan-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-1b.ts`×1）；登记：否
- 文本一致性：一致

### 七哀（wangcan_qiai）

- 王粲（wangcan） · `wangcan_qiai`（限定技（limited）；濒死时（on_dying））
  - 权威描述：限定技，当你进入濒死状态时，你可以令所有其他角色同时交给你一张牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/wangcan-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-1b.ts`×3）；登记：否
- 文本一致性：一致

### 登楼（wangcan_denglou）

- 王粲（wangcan） · `wangcan_denglou`（限定技（limited）；回合结束时（on_turn_end））
  - 权威描述：限定技，结束阶段，若你没有手牌，你可以观看牌堆顶的四张牌，然后获得其中的基本牌，并以任意顺序使用其中的非基本牌（不能使用则弃置）。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/wangcan-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-1b.ts`×4）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王粲）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 散文**（王粲）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **次数 · 散文**（王粲）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 散文**（王粲）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 七哀**（王粲）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 七哀**（王粲）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 七哀**（王粲）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **时机 · 登楼**（王粲）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 登楼**（王粲）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 登楼**（王粲）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **代价 · 登楼**（王粲）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangcan
```
