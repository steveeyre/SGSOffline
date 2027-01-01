---
schema: 3
id: zhangjiao_shan
name: 闪张角
status: auto-draft
sourceHash: 35a6afc4b636dcb7a91a62ab85ac04d625bf70981c375c6c8bd71d20329da1e3
guideCovers: ["给牌目标·相濡","卖血安全线·相濡","发动时机·惊雷"]
---

# 闪张角（zhangjiao_shan）

## 形态详情

- 技能组：闪张角（zhangjiao_shan）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：15（变体（闪）；无检查引用：悟道；无检查引用：惊雷）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`35a6afc4b636`
- 同族其他技能组（技能组不同，不合并）：[张角 / 界张角（zhangjiao）](../generals/zhangjiao&zhangjiao_jie.md)

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：闪（基武将：张角（zhangjiao））
- 副标签：卖血
- 技能：相濡（`zhangjiao_shan_xiangru`）、悟道（`zhangjiao_shan_wudao`）、惊雷（`zhangjiao_shan_jinglei`）
- 审校状态：auto-draft

## 技能组与差异

### 相濡（zhangjiao_shan_xiangru）

- 闪张角（zhangjiao_shan） · `zhangjiao_shan_xiangru`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当一名已受伤其他角色/你受到致命伤害时，你/已受伤其他角色可以交给伤害来源一张牌防止此伤害，然后本回合发动此技能改为弃置两张。
  - 引用：实现 1 处（`src/engine/game-actions/zhangjiao-shan-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defense-12.ts`×2）；登记：否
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

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 2 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [诛逆0609江山如故衰包制图速递：张角相濡/悟道/惊雷（站点：哔哩哔哩）](https://www.bilibili.com/opus/940985639277428736)

### 相濡

- 当一名已受伤其他角色受到致命伤害时，你可以交给伤害来源一张牌防止此伤害；当你受到致命伤害时，一名已受伤其他角色可以交给伤害来源一张牌防止此伤害。本回合再次发动此技能时，改为弃置两张牌。（来源：[1]）
- **给牌目标**：防伤害的牌交给伤害来源；优先用冗余牌救队友或自救，手牌紧张时算清本回合是否已发动过相濡——第二次发动要弃两张，别为救人打空手牌。（来源：[1]）
- **卖血安全线**：相濡是防致命伤害的兜底手段，不能主动卖血换收益；自己残血且无已受伤队友可交牌时，不要把防御牌提前交出。（来源：[1]）

### 惊雷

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
