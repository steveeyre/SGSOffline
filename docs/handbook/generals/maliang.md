---
schema: 3
id: maliang
name: 马良
status: auto-draft
sourceHash: b2e6ac293a5b327b878c8304a51121242b9f1145a424934297982ddcf7b42baa
---

# 马良（maliang）

## 形态详情

- 技能组：马良（maliang）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`b2e6ac293a5b`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 马良（maliang） | 3 / male / shu | `brawl` | 辅助 / 主动补牌 | 自书、应援 | auto-draft |

### 马良（maliang）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：自书（`maliang_zishu`）、应援（`maliang_yingyuan`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/maliang.json`。

## 技能组与差异

### 自书（maliang_zishu）

- 马良（maliang） · `maliang_zishu`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，①其他角色的结束阶段结束时，你将本回合获得的牌置入弃牌堆；②你的回合内，当你不是因此技能获得牌时，你摸一张牌。
  - 引用：实现 8 处（`src/engine/general-meta.ts`×6、`src/engine/game-actions/respond-batch.ts`×1、`src/engine/turn-end-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

### 应援（maliang_yingyuan）

- 马良（maliang） · `maliang_yingyuan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你于回合内使用牌结算结束置入弃牌堆时，你可以将之交给一名其他角色（每种牌名的牌每回合限一次）。
  - 引用：实现 3 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/respond.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-20.ts`×1、`checks/engine/_checks-skills-3.ts`×1、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【马良攻略】画一个姑娘陪着我，再画个花边的被窝（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&ordertype=1&page=5&tid=364709)
- [2] [三国杀:马良 武将词条（站点：萌娘百科）](https://mzh.moegirl.tw/%E4%B8%89%E5%9B%BD%E6%9D%80:%E9%A9%AC%E8%89%AF)
- [3] [三国杀马良-技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/index.php/pc/hero-detail-89.html)

### 自书补牌分配

- 回合外获得的牌在其他角色结束阶段置入弃牌堆，留不住外援；回合内不因此技能获得牌时摸一张。回合内顺手牵羊、无中生有、重铸铁索等过牌动作都会额外摸一，留好锦囊刷牌差。（来源：[1]）

### 应援给牌目标

- 回合内使用的牌结算结束后置入弃牌堆时，可交给一名其他角色（每种牌名每回合限一次）；把用过的关键装备、锦囊交给能发挥的队友，自己至少留闪桃防御。（来源：[1]）

### 应援使用时机

- 每种牌名每回合限一次，只有回合内用过的牌才能应援；先输出后交牌，不要把回合内还要用的基本牌提前交给队友。（来源：[1]）

### 自书

- 自书负面是回合外获得的牌留不住，无法和马钧、刘备这类给牌辅助长期配合；回合内摸到的牌才能沉淀，爆发回合集中把手牌转化为输出与应援。（来源：[2]）

### 应援

- 应援把自己发挥过的牌交给队友，将合适的牌交给特定队友进一步提高我方能力；交牌前先确认队友位置与需求，避免关键牌落到不动白手里。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（马良）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 自书**（马良）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 应援**（马良）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 应援**（马良）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=maliang
```
