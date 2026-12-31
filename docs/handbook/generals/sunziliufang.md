---
schema: 3
id: sunziliufang
name: 孙资刘放
status: auto-draft
sourceHash: 4550d838f5b0bfeea291ce206eeeb0674dfb3bdbdfe9a9f8a62a1a8ee4f39b14
guideCovers: ["发动时机·勤慎","补牌分配·勤慎","发动时机·伪谠"]
---

# 孙资刘放（sunziliufang）

## 形态详情

- 技能组：孙资刘放（sunziliufang）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`4550d838f5b0`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 副标签：额外摸牌
- 技能：勤慎（`sunziliufang_qinshen`）、伪谠（`sunziliufang_weidang`）
- 审校状态：auto-draft

## 技能组与差异

### 勤慎（sunziliufang_qinshen）

- 孙资刘放（sunziliufang） · `sunziliufang_qinshen`（主动技（active）；弃牌阶段（on_discard））
  - 权威描述：弃牌阶段结束时，你可以摸X张牌（X为本回合没有进入过弃牌堆的花色数量）。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/generals-shared.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-ai-legality.ts`×1、`checks/engine/_checks-generals-shared.ts`×1）；登记：否
- 文本一致性：一致

### 伪谠（sunziliufang_weidang）

- 孙资刘放（sunziliufang） · `sunziliufang_weidang`（主动技（active）；回合结束时（on_turn_end））
  - 权威描述：其他角色的结束阶段，你可以将一张字数为X的牌置于牌堆底，然后获得牌堆中相同字数的牌（X为本回合没有进入过弃牌堆的花色数量），若你能使用此牌，使用之。
  - 引用：实现 1 处（`src/engine/game-actions/generals-shared.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-generals-shared.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【三国杀武将更新0413｜新服】孙资刘放：勤慎、伪谠技能解析（站点：哔哩哔哩专栏）](https://m.bilibili.com/opus/784046370283585537)

### 勤慎

- 弃牌阶段结束时，你可以摸X张牌（X为本回合没有进入过弃牌堆的花色数量）；自己回合谨慎出牌、控制进弃牌堆的花色，能获得较大闭月式摸牌收益。（来源：[1]）
- **发动时机**：结算在弃牌阶段结束时，出牌阶段打进弃牌堆的牌越少、未进弃牌堆的花色越多，可摸牌数越多；尽量别在回合内把四个花色都用进弃牌堆。（来源：[1]）
- **补牌分配**：摸到的牌先留足闪、桃、无懈等防御牌，再把凑不出组合的废牌留在手里等待伪谠洗牌；自己三血脆皮，不要把防御牌全交出去。（来源：[1]）

### 伪谠

- **发动时机**：触发在别人回合结束阶段，属于回合外小制衡；字数1为基本牌、字数2为部分锦囊和坐骑、字数3为部分装备、字数4为部分装备和大部分锦囊，先按手牌字数配牌再发动。（来源：[1]）
- 伪谠可用装备区里的牌控底，不必特意在手牌里留多字牌；拿到的新牌若能使用会自动使用，出牌前先确认手里要打的牌不会被顶替。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙资刘放）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 勤慎**（孙资刘放）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 勤慎**（孙资刘放）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 伪谠**（孙资刘放）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **留牌 · 伪谠**（孙资刘放）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunziliufang
```
