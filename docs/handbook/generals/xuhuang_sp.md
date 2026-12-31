---
schema: 3
id: xuhuang_sp
name: SP徐晃
status: auto-draft
sourceHash: c1cb136c67b08679ff30ed08a1da9edcec81a8ccb6179c13787987fe8df3abe3
---

# SP徐晃（xuhuang_sp）

## 形态详情

- 技能组：SP徐晃（xuhuang_sp）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：5（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`c1cb136c67b0`
- 同族其他技能组（技能组不同，不合并）：[徐晃 / 界徐晃（xuhuang）](../generals/xuhuang&xuhuang_jie.md)

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：徐晃（xuhuang））
- 技能：长驱（`xuhuang_sp_changqu`）
- 审校状态：auto-draft

## 技能组与差异

### 长驱（xuhuang_sp_changqu）

- SP徐晃（xuhuang_sp） · `xuhuang_sp_changqu`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用牌结算后，你可以观看一名手牌数为偶数的角色的手牌，然后你可以对其的上家或下家使用其中一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/xuhuang-sp-skills.ts`×1）；AI 2 处（`src/engine/ai-reference-variants.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-reference-96.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP徐晃）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 长驱**（SP徐晃）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuhuang_sp
```
