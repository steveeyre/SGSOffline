---
schema: 3
id: ganning
name: 甘宁
status: auto-draft
sourceHash: 8060acbe71a695c045d29a6e3916c64badd610a75ccf81c882fd203a44489be6
---

# 甘宁（ganning）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：甘宁（ganning）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：2
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`8060acbe71a6`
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

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 奇袭优先拆关键牌：距离武器/+1马、防具（八卦/仁王/藤甲）、敌方核心的桃/闪/无懈或延时锦囊；不要用黑牌去拆一张无关紧要的废牌。
- 黑色牌都可以当拆：多余的黑色杀、黑装备、黑色锦囊都可奇袭；保留红色闪/桃和无懈，不要为拆牌把自己的防御全打光。
- 拆牌时机：先拆防具/+1马再出杀，保证后续杀能命中；对残血核心先拆桃/闪；对乐不思蜀/兵粮寸断可帮队友拆判定牌，也可拆敌方关键装备。
- 4血身板但摸牌白：手牌少时不要为了奇袭空城，留具备攻防转换的牌；搭配补牌队友（刘备、刘协、荀彧等）能持续拆牌。
- 反贼/忠臣位优先拆主公关键防具和距离，内奸位留黑牌控场；不要盲目拆队友判定区之外的牌。
- 黑桃/梅花装备也可奇袭；手里留一张红闪比多拆一张废牌更重要。

来源：[甘宁使用攻略（三国杀官方社区）](https://club.sanguosha.com/thread-69351-1-1.html)、[甘宁技能解析与身份适应（小米游戏中心）](https://game.xiaomi.com/viewpoint/1127866428_1588738480230_16)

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
