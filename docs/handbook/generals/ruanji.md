---
schema: 3
id: ruanji
name: 阮籍
status: auto-draft
sourceHash: 4cc307e5773e51b79f2cbb6267afd1ec4b339b8c10639f89cd8af8cdde634887
---

# 阮籍（ruanji）

## 形态详情

- 技能组：阮籍（ruanji）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：8
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4cc307e5773e`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：同醉（`ruanji_tongzui`）、咏怀（`ruanji_yonghuai`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：阮籍 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **转化优先级 · 咏怀**：「咏怀」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 技能组与差异

### 同醉（ruanji_tongzui）

- 阮籍（ruanji） · `ruanji_tongzui`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：其他角色使用仅指定自己为目标的基本牌或普通锦囊牌时，你可以翻面并成为此牌的额外目标。
  - 引用：实现 2 处（`src/engine/game-actions/ruanji-skills.ts`×2）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-ruanji.ts`×5）；登记：否
- 文本一致性：一致

### 咏怀（ruanji_yonghuai）

- 阮籍（ruanji） · `ruanji_yonghuai`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：你仅成为过一张牌的目标的回合结束时，你可以视为使用一张与该牌牌名字数和为 5 的基本牌或普通锦囊牌；若你不处于【酒】状态，以此法使用的牌仅对一个目标生效。
  - 引用：实现 3 处（`src/engine/game-actions/ruanji-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-ruanji.ts`×7、`checks/engine/_checks-brawl-offense-78.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（阮籍）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 同醉**（阮籍）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 同醉**（阮籍）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **时机 · 咏怀**（阮籍）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **结算 · 咏怀**（阮籍）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=ruanji
```
