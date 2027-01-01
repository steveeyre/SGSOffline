---
schema: 3
id: zhongyu
name: 钟毓
status: auto-draft
sourceHash: 88720e5cd94969809a1b0b60aaa3027f53fcd8bb591eb351c979d681c14e24ae
guideCovers: ["补牌分配·智对","发动时机·捷思","代价取舍·捷思"]
---

# 钟毓（zhongyu）

## 形态详情

- 技能组：钟毓（zhongyu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：9（无检查引用：捷思）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`88720e5cd949`
- 同族其他技能组（技能组不同，不合并）：[族钟毓（zhongyu_zu）](../generals/zhongyu_zu.md)

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：智对（`zhongyu_zhidui`）、捷思（`zhongyu_jiesi`）
- 审校状态：auto-draft

## 技能组与差异

### 智对（zhongyu_zhidui）

- 钟毓（zhongyu） · `zhongyu_zhidui`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用牌时，若此牌与上一张被使用的牌牌名字数与类别：均相同，你可以摸两张牌或令此牌不计入次数；均不同，此技能本回合失效。
  - 引用：实现 6 处（`src/engine/game-actions/liujinliupei-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-4b.ts`×4）；登记：否
- 文本一致性：一致

### 捷思（zhongyu_jiesi）

- 钟毓（zhongyu） · `zhongyu_jiesi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一个不大于5的正整数，随机获得一张此牌名字数的牌。若本阶段未以此法获得过此牌名的牌，你可以弃置此牌牌名字数张牌，令此技能本阶段发动次数上限+1。
  - 引用：实现 2 处（`src/engine/game-actions/liujinliupei-skills.ts`×1、`src/engine/skill-max-uses.ts`×1）；AI 4 处（`src/engine/local-ai-play-tail.ts`×3、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【武将钟毓】钟毓攻略（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=2060484)
- [2] [【三国杀三服单挑专栏特别篇】钟毓-智辩捷才（站点：哔哩哔哩）](https://www.bilibili.com/opus/1177768006437044232)

### 智对

- 当你使用牌时，若此牌与上一张被使用的牌牌名字数与类别均相同，可摸两张牌或令此牌不计入次数；若两者均不同，此技能本回合失效。（来源：[1]）
- 只相同一项既不触发也不失效：如无中生有接诸葛连弩无事发生，再接方天画戟时才触发智对；先装备诸葛连弩再出杀，字数与类别皆不同，智对本回合失效。（来源：[1]）
- 若本阶段未以此法获得过该牌名的牌，可弃置该牌牌名字数张牌，令捷思本阶段发动次数上限+1；找四字牌较耗手牌，需要靠智对摸牌补充手牌后再用捷思检索。（来源：[1]）
- 智对触发时二选一：摸两张牌用于续牌蓄爆，或令此牌不计入出杀次数用于连杀；按当前手牌量与输出需求选择。（来源：[2]）

### 捷思

- 捷思检索指定字数的牌是方差技，弃牌加次数上限要在手牌充裕时使用，不要为多搜一张把自己手牌抽空。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（钟毓）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 智对**（钟毓）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 捷思**（钟毓）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 捷思**（钟毓）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 捷思**（钟毓）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhongyu
```
