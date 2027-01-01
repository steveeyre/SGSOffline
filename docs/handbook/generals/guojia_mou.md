---
schema: 3
id: guojia_mou
name: 谋郭嘉
status: auto-draft
sourceHash: 5558a12862800083383bfdc0dd6b49a6244c7668a01e27070100e4458fb0b370
guideCovers: ["转化优先级·天妒","发动时机·天妒","给牌目标·遗计","卖血安全线·遗计"]
---

# 谋郭嘉（guojia_mou）

## 形态详情

- 技能组：谋郭嘉（guojia_mou）
- 定位：辅助 / 受伤补牌
- 合并形态数：1
- 审校优先级：12（变体（谋）；无检查引用：遗计）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`5558a1286280`
- 同族其他技能组（技能组不同，不合并）：[郭嘉 / 界郭嘉（guojia）](../generals/guojia&guojia_jie.md)、[SP郭嘉（guojia_sp）](../generals/guojia_sp.md)

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：谋（基武将：郭嘉（guojia））
- 副标签：任意锦囊牌
- 技能：天妒（`guojia_mou_tiandu`）、遗计（`guojia_mou_yiji`）
- 审校状态：auto-draft

## 技能组与差异

### 天妒（guojia_mou_tiandu）

- 谋郭嘉（guojia_mou） · `guojia_mou_tiandu`（主动技（active）；on_action_start）
  - 权威描述：转换技，出牌阶段开始时：阳，你可以弃置两张手牌，视为使用一张普通锦囊牌；阴，你判定并获得判定牌，若判定结果与你本局游戏内发动此技能弃置过的牌的其中一种花色相同，你受到1点无来源伤害。
  - 引用：实现 6 处（`src/engine/game-actions/guojia-mou-skills.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 5 个文件）；AI 4 处（`src/engine/ai-respond-branches.ts`×1、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 19 处（`checks/engine/_checks-brawl-offense-22.ts`×6、`checks/engine/_checks-engine-rules.ts`×6、`checks/engine/_checks-guojia-mou.ts`×3 等 5 个文件）；登记：否
- 文本一致性：一致

### 遗计（guojia_mou_yiji）

- 谋郭嘉（guojia_mou） · `guojia_mou_yiji`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：①当你受到1点伤害后，你可以摸两张牌，然后你可以将至多等量张手牌分配给其他角色；②当你每轮首次进入濒死状态时，你可以摸两张牌，然后你可以将至多等量张牌交给一名其他角色。
  - 引用：实现 5 处（`src/engine/game-actions/damage-triggers.ts`×1、`src/engine/game-actions/guojia-mou-skills.ts`×1、`src/engine/game-actions/guojia-skills.ts`×1 等 5 个文件）；AI 2 处（`src/engine/ai-respond-branches.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [郭嘉新形态（谋郭嘉）技能与卖血节奏分析（站点：网易订阅·三国杀移动版）](https://www.163.com/dy/article/JI8J6C4T0546I6UX.html)
- [2] [谋攻篇武将修改记录：谋郭嘉天妒/遗计词条（站点：B站游戏中心·三国杀移动版WIKI）](https://wiki.biligame.com/msgs/%E6%AD%A6%E5%B0%86%E4%BF%AE%E6%94%B9%E7%9B%B8%E5%85%B3%E8%AE%B0%E5%BD%95%E9%A1%B5%E9%9D%A2%EF%BC%88%E8%B0%8B%E6%94%BB%E7%AF%87%EF%BC%89)

### 天妒

- 天妒转化优先级：阳状态优先印即时收益锦囊（顺手牵羊、过河拆桥、无中生有、决斗）；不要把桃、闪、关键防御牌当素材弃掉。（来源：[1]）
- 天妒发动时机：出牌阶段开始时主动发动；阴状态判定并获得判定牌，若判定花色与本局发动此技能弃置过的牌其中一种花色相同，会受到1点无来源伤害，3血时先看血线，血线低不要硬判触发自伤。（来源：[1]）
- 节奏：前期靠天妒印锦囊打主动收益，中期卖血遗计补团队；阴轮主动控制弃置花色，降低判定自伤概率。（来源：[1]）
- 天妒为转换技：阳弃两张手牌视为使用一张普通锦囊；阴判定并获得判定牌，同花色历史弃置会自伤1点，印锦囊前先规划好要弃的花色。（来源：[2]）

### 遗计

- 遗计给牌目标：受到1点伤害后摸两张，再将至多等量张手牌分配给其他角色；优先给当前回合能立即用牌的输出核心（杀、酒、决斗、连弩），缺防队友补闪、桃、无懈，自己至少留一张防御牌。（来源：[1]）
- 遗计卖血安全线：3血不要连续卖血；先确认队友有桃/救援、对手无补刀再吃伤害换遗计；每轮首次进入濒死还可摸两张并交给一名其他角色，不要刻意求死。（来源：[1]）
- 遗计摸牌后分配量与摸到的牌等量；濒死额外摸牌只在每轮首次濒死触发，给牌优先给即时能转化成收益的队友，不囤积在自己手里。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋郭嘉）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 天妒**（谋郭嘉）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 天妒**（谋郭嘉）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 天妒**（谋郭嘉）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **结算 · 天妒**（谋郭嘉）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 天妒**（谋郭嘉）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 遗计**（谋郭嘉）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 遗计**（谋郭嘉）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guojia_mou
```
