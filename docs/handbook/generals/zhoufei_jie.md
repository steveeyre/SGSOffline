---
schema: 3
id: zhoufei_jie
name: 界周妃
status: auto-draft
sourceHash: 85f3c038370aa1792993db9f92dc0de3bccb33a0467f49abf5b46df99abf2b7a
---

# 界周妃（zhoufei_jie）

## 形态详情

- 技能组：界周妃（zhoufei_jie）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`85f3c038370a`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界周妃（zhoufei_jie） | 3 / female / wu | `brawl` | 辅助 / 条件补牌 | 良姻、箜声 | auto-draft |

### 界周妃（zhoufei_jie）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：良姻（`zhoufei_liangyin`）、箜声（`zhoufei_kongsheng`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhoufei_jie.json`。

## 技能组与差异

### 良姻（zhoufei_liangyin）

- 界周妃（zhoufei_jie） · `zhoufei_liangyin`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：①当有牌移出游戏时，你可以令一名手牌数大于你的其他角色摸一张牌；②当有游戏外的牌进入角色的手牌区时，你可以令一名手牌数小于你的其他角色弃置一张牌。
  - 引用：实现 5 处（`src/engine/general-meta.ts`×3、`src/engine/game-actions/skill-core.ts`×1、`src/engine/turn-manager.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

### 箜声（zhoufei_kongsheng）

- 界周妃（zhoufei_jie） · `zhoufei_kongsheng`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段、当你失去或回复体力时，你可以将当前回合角色的若干张牌扣置于其武将牌上。若如此做，该角色的结束阶段，你可以使用其中一张牌，然后其获得其余的牌。
  - 引用：实现 13 处（`src/engine/game-actions/zhoufei-kongsheng.ts`×6、`src/engine/turn-start-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-zero-assert.ts`×6）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀界周妃技能介绍：良姻/箜声（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-663.html)
- [2] [宣太子妃周妃新版攻略（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&tid=1168057)
- [3] [界周妃强度评析：摸牌存牌拆牌一体（站点：网易订阅）](https://www.163.com/dy/article/L1LTMC8F0546I6UX.html)

### 良姻

- **代价取舍**：摸牌给手牌比自己多的角色，弃牌压手牌比自己少的角色；不占用自己出牌阶段，留意牌置于武将牌上、武将牌上牌进入手牌区的时机触发。（来源：[1]）
- **补牌分配**：摸牌优先给缺牌队友补防御，弃牌优先压敌人关键手牌；自己手牌紧张时别为触发良姻把防御牌交光。（来源：[1]）
- 良姻对应牌移出游戏让牌多者摸一张、牌进入手牌区让牌少者弃一张；结合让牌进入/离开武将牌上的技能最大化收益，摸牌给队友、弃牌拆敌人关键牌。（来源：[2]）

### 箜声

- **卖血安全线**：失去或回复体力都可触发箜声扣牌；3血将，箜声扣置的牌结束阶段自己用一张、其余归还，不要为扣牌卖血；把回合内用不到、想长期保留或想规避次数限制的牌扣置收益最大。（来源：[1]）
- 箜声盖当前回合角色任意张牌，结束阶段周妃可用其中一张，其余归还；盖牌选回合内用不到、希望长期保留的牌，残血时不要为扣置牌反复失去体力。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界周妃）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 良姻**（界周妃）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 良姻**（界周妃）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 箜声**（界周妃）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 箜声**（界周妃）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhoufei_jie
```
