---
schema: 3
id: zhangjiao_shan
name: 闪张角
status: auto-draft
sourceHash: 4d140627918626d0a58d4167e724e973827bcb54ea3c8a81e4c371cd816f44c4
---

# 闪张角（zhangjiao_shan）

## 形态详情

- 技能组：闪张角（zhangjiao_shan）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：18（变体（闪）；无检查引用：相濡；无检查引用：悟道；无检查引用：惊雷）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`4d1406279186`
- 同族其他技能组（技能组不同，不合并）：[张角 / 界张角（zhangjiao）](../generals/zhangjiao&zhangjiao_jie.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪张角（zhangjiao_shan） | 3 / male / qun | `brawl` | 防御 / 团队保护 | 相濡、悟道、惊雷 | auto-draft |

### 闪张角（zhangjiao_shan）

- 定位：防御 / 团队保护
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：闪（基武将：张角（zhangjiao））
- 副标签：卖血
- 技能：相濡（`zhangjiao_shan_xiangru`）、悟道（`zhangjiao_shan_wudao`）、惊雷（`zhangjiao_shan_jinglei`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhangjiao_shan.json`。

## 技能组与差异

### 相濡（zhangjiao_shan_xiangru）

- 闪张角（zhangjiao_shan） · `zhangjiao_shan_xiangru`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当一名已受伤其他角色/你受到致命伤害时，你/已受伤其他角色可以交给伤害来源一张牌防止此伤害，然后本回合发动此技能改为弃置两张。
  - 引用：实现 1 处（`src/engine/game-actions/zhangjiao-shan-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 悟道（zhangjiao_shan_wudao）

- 闪张角（zhangjiao_shan） · `zhangjiao_shan_wudao`（awakened；濒死时（on_dying））
  - 权威描述：觉醒技，当一名角色进入濒死状态时，若你没有手牌，你加1点体力上限并回复1点体力，获得“惊雷”并修改“相濡”。
  - 引用：实现 1 处（`src/engine/game-actions/zhangjiao-shan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 惊雷（zhangjiao_shan_jinglei）

- 闪张角（zhangjiao_shan） · `zhangjiao_shan_jinglei`（主动技（active）；回合开始时（on_turn_start））
  - 权威描述：准备阶段或当有角色死亡后，你可以选择一名角色，然后你令任意名手牌数之和小于其的角色各对其造成1点雷电伤害。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/zhangjiao-shan-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [诛逆0609江山如故衰包制图速递：张角相濡/悟道/惊雷（站点：哔哩哔哩）](https://www.bilibili.com/opus/940985639277428736)

### 相濡

- 当一名已受伤其他角色受到致命伤害时，你可以交给伤害来源一张牌防止此伤害；当你受到致命伤害时，一名已受伤其他角色可以交给伤害来源一张牌防止此伤害。本回合再次发动此技能时，改为弃置两张牌。（来源：[1]）
- **给牌目标**：防伤害的牌交给伤害来源；优先用冗余牌救队友或自救，手牌紧张时算清本回合是否已发动过相濡——第二次发动要弃两张，别为救人打空手牌。（来源：[1]）
- **卖血安全线**：相濡是防致命伤害的兜底手段，不能主动卖血换收益；自己残血且无已受伤队友可交牌时，不要把防御牌提前交出。（来源：[1]）

### 惊雷

- 准备阶段，或当有角色死亡后，你可以选择一名角色，然后令任意名手牌数之和小于其的角色各对其造成1点雷电伤害。（来源：[1]）
- **发动时机**：准备阶段或有角色死亡后触发；先统计目标手牌与可联动角色手牌数之和，选出手牌数能被多名角色合力压制的目标打雷电伤害。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪张角）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **风险**（闪张角）：卖血标签：确认这一下不会直接进入对手斩杀线；有桃/救兵时再考虑吃伤害换收益。
- **时机 · 相濡**（闪张角）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 相濡**（闪张角）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **边界 · 相濡**（闪张角）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 悟道**（闪张角）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **回复 · 悟道**（闪张角）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 惊雷**（闪张角）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangjiao_shan
```
