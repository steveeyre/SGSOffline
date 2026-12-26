---
schema: 3
id: ganning
name: 甘宁
status: auto-draft
sourceHash: aaab0bc8e73416fb964bfc2ebc85d20ae711082d0f86b0ca0a0fef2f37ed8e36
---

# 甘宁（ganning）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：甘宁（ganning）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：2
- 需作者确认：无必须确认项（基础口径已内化）
- 本文件源哈希：`aaab0bc8e734`
- 同族其他技能组（技能组不同，不合并）：[界甘宁（ganning_jie）](../generals/ganning_jie.md)、[SP甘宁（ganning_sp）](../generals/ganning_sp.md)、[神甘宁（ganning_shen）](../generals/ganning_shen.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/ganning.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 甘宁（ganning） | 4 / male / wu | `classic2013` | 控制 / 减少手牌 | 奇袭 | auto-draft |

## 技能组与差异

### 奇袭（ganning_qixi）

- 甘宁（ganning） · `ganning_qixi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可将一张黑色牌当【过河拆桥】使用。
  - 引用：实现 3 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 9 处（`src/engine/local-ai-play.ts`×5、`src/engine/local-ai.ts`×2、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 2 处（`checks/engine/_checks-engine-rules.ts`×1、`checks/engine/_checks-zhouyu-jie.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（甘宁）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 奇袭**（甘宁）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 奇袭**（甘宁）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。

## 形态详情

### 甘宁（ganning）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wu
- 将池：`classic2013`
- 变体关系：无
- 技能：奇袭（`ganning_qixi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=ganning
```
