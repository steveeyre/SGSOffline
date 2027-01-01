---
schema: 3
id: chenzhi
name: 陈祗
status: auto-draft
sourceHash: 094520da5e206fbe761fc423d085a22d0f5fb09273582ad6e8ae52f8478e60bd
guideCovers: ["卖血安全线·仇隙","转化优先级·仇隙"]
---

# 陈祗（chenzhi）

## 形态详情

- 技能组：陈祗（chenzhi）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：8（长文本技能：仇隙）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`094520da5e20`

- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：权势（`chenzhi_quanshi`）、仇隙（`chenzhi_chouxi`）
- 审校状态：auto-draft

## 技能组与差异

### 权势（chenzhi_quanshi）

- 陈祗（chenzhi） · `chenzhi_quanshi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：转换技，当你使用牌时，你可以：阳：摸此牌名字数张牌，令此牌不可响应，若此牌未造成伤害则此技能本回合失效；阴：弃此牌名字数张牌，令此牌不可响应，若此牌造成伤害则此技能本回合失效。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/conversion-skill.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-offense-51.ts`×4、`checks/engine/_checks-five-new-generals.ts`×1）；登记：否
- 文本一致性：一致

### 仇隙（chenzhi_chouxi）

- 陈祗（chenzhi） · `chenzhi_chouxi`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可视为使用一张无次数限制的牌名字数至多为X的伤害牌（X为本轮此技能发动的次数）。当你弃置手牌后，若弃置手牌数大于当前你剩余手牌数，你随机获得一张牌名字数至多为X的伤害牌且此牌使用无次数限制。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-five-new-generals.ts`×2、`checks/engine/_checks-brawl-offense-51.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [武将爆料：冥系列武将首发（陈祗 权势/仇隙 技能文本核对）（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=2684926)
- [2] [新品武将陈祗上线公告（站点：三国杀一将成名官网）](https://x.sanguosha.com/news/20261203_8893_5511.html)

### 权势

- 权势为转换技：阳面使用牌时摸此牌名字数张牌并令此牌不可响应，若此牌未造成伤害则权势本回合失效；阴面弃此牌名字数张牌并令此牌不可响应，若此牌造成伤害则权势本回合失效。（来源：[1]）
- 阳面优先配能打到人的伤害牌（杀、决斗等）：阳面摸牌后若未造成伤害，权势本回合就用不出来，不要拿阳面打空牌。（来源：[1]）
- 权势阳摸阴弃都按牌名字数结算，使用高牌名长度的牌（如【无中生有】【过河拆桥】）时摸弃的牌数更多，注意手牌余量能否承接。（来源：[2]）

### 仇隙

- 受到伤害后可视为使用一张牌名字数至多为X的伤害牌（X为本轮仇隙发动次数），X越大可用的伤害牌牌名越长；卖血触发后优先补刀残血敌人。（来源：[1]）
- **卖血安全线**：3体力脆皮，仇隙反击随本轮次数成长，前期X低、反击牌短，不要刻意吃伤害换收益；被集火时优先保命。（来源：[1]）
- 仇隙获得的无次数限制伤害牌按牌名字数受X限制；轮内多次发动仇隙后X升高，再反击才够用长牌名的伤害牌。（来源：[2]）

### 其他要点

- 阴面优先用非伤害牌（锦囊、装备）开：阴面弃牌后若反而造成伤害会使技能失效；反过来不要拿阴面硬塞伤害牌。（来源：[1]）
- 弃置手牌后若弃置数大于当前剩余手牌数，随机获得一张牌名字数至多为X的伤害牌且使用无次数限制；弃牌阶段大量弃牌可攒一张无次数伤害牌，留到关键回合再打。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（陈祗）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 权势**（陈祗）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 仇隙**（陈祗）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 仇隙**（陈祗）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 仇隙**（陈祗）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chenzhi
```
