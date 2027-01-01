---
schema: 3
id: luxun
name: 陆逊 / 界陆逊
status: auto-draft
sourceHash: c748ea02a23f6961667a9897f44c763ff0fb02144cf6e3d4f43e3e470763a05d
guideCovers: ["补牌分配·连营"]
---

# 陆逊 / 界陆逊（luxun）

## 形态详情

- 技能组：陆逊（luxun）、界陆逊（luxun_jie）
- 定位：直伤 / 技能直伤；辅助 / 条件补牌
- 合并形态数：2
- 审校优先级：7（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`c748ea02a23f`
- 同族其他技能组（技能组不同，不合并）：[谋陆逊（luxun_mou）](../generals/luxun_mou.md)、[闪陆逊（luxun_shan）](../generals/luxun_shan.md)、[SP陆逊（luxun_sp）](../generals/luxun_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 陆逊（luxun） | 4 / male / wu | `brawl` | 直伤 / 技能直伤 | 连营 | auto-draft |
| 界陆逊（luxun_jie） | 3 / male / wu | `balance_ext`、`brawl` | 辅助 / 条件补牌 | 谦逊、连营 | auto-draft |

### 陆逊（luxun）

- 变体关系：无
- 技能：连营（`luxun_lianying`）

### 界陆逊（luxun_jie）

- 变体关系：界（基武将：陆逊（luxun））
- 技能：谦逊（`luxun_jie_qianxun`）、连营（`luxun_jie_lianying`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「连营」上的文本/数值不同（涉及 界陆逊、陆逊）：哪些操作可共用、哪些必须按形态分开？
- [ ] **转化优先级 · 连营**：「连营」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 连营**：「连营」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 连营（luxun_lianying）

- 界陆逊（luxun_jie） · `luxun_jie_lianying`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你失去最后的手牌后，你可以令至多X名角色各摸一张牌（X为你此次失去的手牌数）。
  - 引用：实现 16 处（`src/engine/general-meta.ts`×3、`src/engine/activation-preselect.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×2 等 9 个文件）；AI 4 处（`src/engine/local-ai.ts`×2、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-synergy.ts`×1）；检查 16 处（`checks/engine/_checks-brawl-offense-78.ts`×5、`checks/engine/_checks-yanjun-luxun-zhouyu.ts`×3、`checks/engine/_variant-text-data.ts`×2 等 8 个文件）；登记：否
- 陆逊（luxun） · `luxun_lianying`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将手牌数调整至1，视为使用【火攻】或【无懈可击】。
  - 引用：实现 8 处（`src/engine/general-meta.ts`×3、`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/yanjun-luxun-zhouyu-skills.ts`×2 等 4 个文件）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-brawl-offense-78.ts`×5、`checks/engine/_checks-yanjun-luxun-zhouyu.ts`×3、`checks/engine/ai-wiring-baseline.ts`×2 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 谦逊（luxun_qianxun）

- 界陆逊（luxun_jie） · `luxun_jie_qianxun`（被动技（passive）；on_used_as_target）
  - 权威描述：当一张延时锦囊牌或其他角色使用的普通锦囊牌对你生效时，若你是此牌的唯一目标，你可以将所有手牌置于武将牌上，然后于当前回合结束时获得之。
  - 引用：实现 5 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-40.ts`×2、`checks/engine/_checks-skills-4.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界限突破武将：陆逊攻略文（三国杀OL官网）](https://www.sanguosha.com/news/20161101_4092_1918)
- [2] [界陆逊使用攻略（游戏狗）](https://www.gamedog.cn/sanguosha/gl739827.html)

### 连营

- 主动用掉最后一张手牌可让队友+自己摸1；最后一张是锦囊/杀时在结算前先连营摸牌，可连续响应（如仅有1张闪被吕布杀：闪→连营摸闪→再闪）；不要为了连营把防御乱打空。（来源：[1]）
- 手牌3张时被队友过拆/顺手：谦逊扣3牌→连营自己+2队友各摸1→结算拆掉随机摸的1张→再连营摸1，团队净赚牌。（来源：[2]）

### 谦逊

- 谦逊+连营：成为延时锦囊或其他角色普通锦囊的唯一目标时，可把所有手牌扣置武将牌上，触发连营令至多X名角色各摸1（X为此失去手牌数），回合结束再取回手牌。手牌越多，团队摸牌越多。（来源：[1]）
- 队友配合：队友用顺手/过河拆桥/火攻/借刀/单体铁索指定陆逊，可主动谦逊刷牌；被拆时把关键牌暂存武将牌上保护，敌人拆完后自己仍能收回。（来源：[1]）
- 发动风险：谦逊后本回合只剩摸到的牌防御，低血/被集火/敌方有多刀连弩时慎发；不要为了刷牌把自己变成空城被一轮带走。（来源：[1]）
- 敌人对陆逊用顺手/过河拆桥/火攻/乐/兵/闪电时判定：能保住关键牌且手牌多可谦逊反制；被火攻/决斗时若手里没杀/被看穿，果断谦逊。（来源：[1]）
- **定位**：控制/辅助向，怕多刀爆发（张飞、黄盖、许褚等）和强命，留闪/桃，别把谦逊当无伤。（来源：[1]）

### 其他要点

- 和甘宁、鲁肃等能主动拆/撸牌的队友配合最好；敌人一般不敢拆多牌陆逊，可安全挂武器参与集火。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（陆逊）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 连营**（陆逊）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 连营**（陆逊）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **定位**（界陆逊）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 谦逊**（界陆逊）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 连营**（界陆逊）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luxun
```
