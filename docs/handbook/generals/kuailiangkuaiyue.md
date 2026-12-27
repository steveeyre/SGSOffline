---
schema: 3
id: kuailiangkuaiyue
name: 蒯良蒯越
status: auto-draft
sourceHash: 33aab6b5141e2187d9c5790005a33b2d88425db40618a9ad6f8857e7d0f45659
---

# 蒯良蒯越（kuailiangkuaiyue）

## 形态详情

- 技能组：蒯良蒯越（kuailiangkuaiyue）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`33aab6b5141e`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 蒯良蒯越（kuailiangkuaiyue） | 3 / male / qun | `brawl` | 辅助 / 条件补牌 | 荐降、审时 | auto-draft |

### 蒯良蒯越（kuailiangkuaiyue）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 副标签：直伤/技能直伤、额外摸牌
- 技能：荐降（`kuailiang_jiandjiang`）、审时（`kuailiang_shenshi`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/kuailiangkuaiyue.json`。

## 技能组与差异

### 荐降（kuailiang_jiandjiang）

- 蒯良蒯越（kuailiangkuaiyue） · `kuailiang_jiandjiang`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为其他角色使用牌的目标后，你可以令全场手牌数最少的一名角色摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-1b.ts`×1）；登记：否
- 文本一致性：一致

### 审时（kuailiang_shenshi）

- 蒯良蒯越（kuailiangkuaiyue） · `kuailiang_shenshi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：转换技，出牌阶段限一次，阳：你令任意名角色各将手牌摸至5-X张（X为所选角色数）；阴：你弃置任意名角色的各一张牌，然后对其中手牌数唯一最多的角色造成1点伤害。
  - 引用：实现 3 处（`src/engine/game-actions/zhanghe-xing-skills.ts`×2、`src/engine/conversion-skill.ts`×1）；AI 11 处（`src/engine/local-ai-play-tail.ts`×10、`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-engine-rules.ts`×8、`checks/engine/_checks-skills-4.ts`×3）；登记：是
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [审时度势——蒯越蒯良攻略（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/guide-info-88.html)
- [2] [雍论臼谋之士：蒯良蒯越技能解析（站点：哔哩哔哩专栏）](https://www.bilibili.com/read/cv7076408/?opus_fallback=1)

### 荐降

- 成为其他角色使用牌的目标后，令全场手牌数最少的一名角色摸一张牌；补给手牌最少、刚行动完的队友，对面手牌最少时可以不给，具体按局势权衡。（来源：[1]）
- 荐降可被杀、顺拆、南万、桃园等单体或群体目标触发，也能被转化牌触发；己方最需要牌的人是谁就把这张牌给谁。（来源：[1]）
- 荐降只有在双蒯成为敌方牌的目标时才触发；被集火时反而容易给队友创造补牌机会，自己手牌不足时也可让自己成为最少者摸牌。（来源：[2]）

### 审时

- 审时为转换技，阳用过转阴、阴用过转阳，一回合只能发动一次；阳阶段优先把手牌补到队友身上，阴阶段优先拆敌人关键牌后再结算伤害。（来源：[1]）
- 审时阴的弃牌优先拆敌人的武器、防具与关键手牌；不要为了凑目标数把队友的装备或防御牌弃掉，所选角色数越少，阳阶段补牌上限 5-X 越高。（来源：[2]）

### 审时阴

- 先弃置任意名角色各一张牌，再对其中手牌数唯一最多的角色造成1点伤害；发动前确认目标手牌数满足「唯一最多」，避免拆完后无人符合伤害条件。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（蒯良蒯越）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 荐降**（蒯良蒯越）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 审时**（蒯良蒯越）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 审时**（蒯良蒯越）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 审时**（蒯良蒯越）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=kuailiangkuaiyue
```
