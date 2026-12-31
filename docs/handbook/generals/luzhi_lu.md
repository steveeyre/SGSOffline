---
schema: 3
id: luzhi_lu
name: 卢植
status: auto-draft
sourceHash: ae25de444514bb676b30b685283de9c98c950cbc8bb450acb776ca54ab82080e
---

# 卢植（luzhi_lu）

## 形态详情

- 技能组：卢植（luzhi_lu）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`ae25de444514`

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：克坚（`luzhi_lu_kejian`）、溃蟒（`luzhi_lu_kuimang`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 克坚**：「克坚」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 溃蟒**：「溃蟒」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 克坚（luzhi_lu_kejian）

- 卢植（luzhi_lu） · `luzhi_lu_kejian`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每名角色的回合限一次，当你使用牌指定目标后，若此牌与上一张牌有相同的目标，则你可以弃置其至多两张牌，并获得其中的【杀】。
  - 引用：实现 1 处（`src/engine/game-actions/zuti-luzhi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-zuti-luzhi.ts`×7）；登记：否
- 文本一致性：一致

### 溃蟒（luzhi_lu_kuimang）

- 卢植（luzhi_lu） · `luzhi_lu_kuimang`（被动技（passive）；on_killed）
  - 权威描述：一名角色死亡时，若你对其造成过伤害，你可以摸两张牌。
  - 引用：实现 1 处（`src/engine/game-actions/zuti-luzhi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zuti-luzhi.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（卢植）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 克坚**（卢植）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 克坚**（卢植）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 克坚**（卢植）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 溃蟒**（卢植）：触发时机 on_killed：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luzhi_lu
```
