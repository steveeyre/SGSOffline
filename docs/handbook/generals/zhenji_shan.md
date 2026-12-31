---
schema: 3
id: zhenji_shan
name: 闪甄姬
status: auto-draft
sourceHash: 5455dad586e21508f48ee67182bff21e3eb70965b09f936a4b854b2c7dabad1f
guideCovers: ["转化优先级·济乡","代价取舍·济乡","发动时机·称贤"]
---

# 闪甄姬（zhenji_shan）

## 形态详情

- 技能组：闪甄姬（zhenji_shan）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：9（变体（闪））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`5455dad586e2`
- 同族其他技能组（技能组不同，不合并）：[甄姬 / 界甄姬（zhenji）](../generals/zhenji&zhenji_jie.md)

- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：闪（基武将：甄姬（zhenji））
- 技能：济乡（`zhenji_shan_jixiang`）、称贤（`zhenji_shan_chengxian`）
- 审校状态：auto-draft

## 技能组与差异

### 济乡（zhenji_shan_jixiang）

- 闪甄姬（zhenji_shan） · `zhenji_shan_jixiang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：回合内每种牌名限一次，当一名其他角色需要使用或打出一张基本牌时，你可以弃置一张牌令其视为使用或打出之，然后你摸一张牌并令“称贤”于此阶段可发动次数+1。
  - 引用：实现 1 处（`src/engine/game-actions/zhenji-shan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/repo/_client-view-check.ts`×1、`checks/repo/_skill-buttons-check.ts`×1、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 称贤（zhenji_shan_chengxian）

- 闪甄姬（zhenji_shan） · `zhenji_shan_chengxian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限两次，你可以将一张手牌当一张本回合未以此法使用过的普通锦囊牌使用，目标由你选择且数量最多为原卡牌的合法目标数。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/zhenji-shan-skills.ts`×1）；AI 4 处（`src/engine/local-ai-play-tail.ts`×3、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-shan18.ts`×1、`checks/engine/_checks-skills-17.ts`×1、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 2 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [0826线下江山如故承包新武将更新制图速递·甄宓（站点：哔哩哔哩）](https://www.bilibili.com/opus/834012881701830710)

### 济乡

- 济乡是替队友视为使用/打出基本牌的转化渠道：队友手上缺该基本牌、或自己保留基本牌更关键时，优先用济乡转化响应；同一种牌名回合内只能用一次。（来源：[1]）
- 济乡优先用于队友需要出桃、酒自救或需要打出杀、闪响应的场合；弃一张牌换队友一次基本牌响应加自己摸一牌，是回合外的补位防御技。（来源：[1]）
- 配合节奏：济乡每发动一次，本阶段称贤可发动次数+1，先用济乡帮队友补基本牌，再在出牌阶段多印锦囊。（来源：[1]）

### 称贤

- 称贤转化锦囊受原牌合法目标数限制，不能超出原牌可选目标人数；可把多余手牌转成五谷丰登、桃园结义等多目标锦囊辅助团队。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪甄姬）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 济乡**（闪甄姬）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 济乡**（闪甄姬）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 济乡**（闪甄姬）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 济乡**（闪甄姬）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 称贤**（闪甄姬）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhenji_shan
```
