---
schema: 3
id: lusu_jie
name: 界鲁肃
status: auto-draft
sourceHash: 3a31919ea58bae73d703ba7f49ed2efb7ca562836749ce50002757511a665500
guideCovers: ["给牌目标·好施","发动时机·缔盟","代价取舍·缔盟"]
---

# 界鲁肃（lusu_jie）

## 形态详情

- 技能组：界鲁肃（lusu_jie）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`3a31919ea58b`
- 同族其他技能组（技能组不同，不合并）：[谋鲁肃（lusu_mou）](../generals/lusu_mou.md)、[SP鲁肃（lusu_sp）](../generals/lusu_sp.md)、[神鲁肃（lusu_shen）](../generals/lusu_shen.md)

- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：好施（`lusu_jie_haoshi`）、缔盟（`lusu_jie_dimeng`）
- 审校状态：auto-draft

## 技能组与差异

### 好施（lusu_haoshi）

- 界鲁肃（lusu_jie） · `lusu_jie_haoshi`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段，你可以多摸两张牌，然后若你的手牌数大于5，你将一半的手牌（向下取整）交给手牌最少的一名其他角色。然后直到你的下个回合开始，当你成为【杀】或普通锦囊牌的目标后，其可以交给你一张手牌。
  - 引用：实现 22 处（`src/engine/game-actions/respond-target-pick.ts`×5、`src/engine/general-meta.ts`×5、`src/engine/turn-phase-flow.ts`×4 等 9 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-offense-44.ts`×3、`checks/engine/_checks-skills-1.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 缔盟（lusu_dimeng）

- 界鲁肃（lusu_jie） · `lusu_jie_dimeng`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择X不大于你的牌数的两名其他角色（X为这两名角色手牌数的差），令这两名角色交换手牌。若如此做，此阶段结束时，你弃置X张牌。
  - 引用：实现 11 处（`src/engine/game-actions/card-play-tail.ts`×6、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/skill-use.ts`×2 等 4 个文件）；AI 11 处（`src/engine/local-ai-play-tail.ts`×10、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-offense-44.ts`×2、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-1.ts`×1 等 5 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀OL界鲁肃攻略与鲁肃使用攻略（三国杀OL / 搜狐 / 九游 / 官方社区）](https://www.sohu.com/a/225515766_119742)

### 好施

- **定位**：3血控制与包养辅助，核心收益来自【缔盟】换手牌拉牌差；【好施】补牌但手牌多时可能把一半牌交给全场手牌最少的其他角色，发动前先看手牌最少者是谁。（来源：[1]）
- 自己手牌≤1时可放心发动（多摸2后通常不超过5，不用分牌）；手牌>1且发动后会超过5时，若全场手牌最少者是敌方则通常不发动，若最少者是队友或分牌可接受才发动。（来源：[1]）
- **给牌目标**：好施分出的牌交给手牌最少的一名其他角色——优先能立即用牌的队友/核心（杀、决斗、火攻等输出，或桃、无懈等关键牌）；自己优先留闪、桃、无懈、防具、+1马，避免把防御牌分光。（来源：[1]）
- 回合外：好施给牌的队友在你成为【杀】或普通锦囊牌目标后可以交给你一张手牌，尽量把好施牌给能存活/能回牌的队友；自身3血高嘲讽，留闪防酒杀，先活下来再谈缔盟收益。（来源：[1]）

### 缔盟

- 缔盟时机：出牌阶段先缔盟再出牌（除非确定己方有【无懈可击】可先开【无中生有】再缔盟）；优先交换手牌数差大、交换后对己方明显有利的两名其他角色，把敌方高牌量核心的手牌换给低牌量队友，拉回或拉开牌差。（来源：[1]）
- **代价取舍**：缔盟结束阶段要弃X张自己的牌（X为两者手牌数差）；优先弃不再需要的装备、多余杀/废牌，保留闪、桃、无懈、防具、+1马；手牌差过大、弃不起或会把自己弃到空城/无防御时不要强行缔盟。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界鲁肃）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 好施**（界鲁肃）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **时机 · 缔盟**（界鲁肃）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 缔盟**（界鲁肃）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 缔盟**（界鲁肃）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lusu_jie
```
