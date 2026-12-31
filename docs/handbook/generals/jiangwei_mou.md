---
schema: 3
id: jiangwei_mou
name: 谋姜维
status: auto-draft
sourceHash: adefa2efd7e116b7ed80550aee6e5a15dfc971f8cf645afc78fdd495533ead15
guideCovers: ["卖血安全线·逐日","使用时机·燃己"]
---

# 谋姜维（jiangwei_mou）

## 形态详情

- 技能组：谋姜维（jiangwei_mou）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`adefa2efd7e1`
- 同族其他技能组（技能组不同，不合并）：[姜维 / 界姜维（jiangwei）](../generals/jiangwei&jiangwei_jie.md)、[神姜维（jiangwei_shen）](../generals/jiangwei_shen.md)、[SP姜维（jiangwei_sp）](../generals/jiangwei_sp.md)

- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：谋（基武将：姜维（jiangwei））
- 技能：逐日（`jiangwei_mou_zhuri`）、燃己（`jiangwei_mou_ranji`）
- 审校状态：auto-draft

## 技能组与差异

### 逐日（jiangwei_mou_zhuri）

- 谋姜维（jiangwei_mou） · `jiangwei_mou_zhuri`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：你的一个阶段结束时，若你的手牌数于此阶段内变化过，你可以与一名其他角色拼点。若你赢，则你可以使用其中一张拼点牌，否则你选择一项：1.失去1点体力；2.失去此技能直到回合结束。
  - 引用：实现 8 处（`src/engine/game-actions/skill-core.ts`×4、`src/engine/game-actions/respond-target-pick.ts`×2、`src/engine/game-actions/pindian.ts`×1 等 4 个文件）；AI 3 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-brawl-offense-4.ts`×3、`checks/engine/_checks-otherwise.ts`×3、`checks/engine/_checks-skills-2.ts`×3）；登记：否
- 文本一致性：一致

### 燃己（jiangwei_mou_ranji）

- 谋姜维（jiangwei_mou） · `jiangwei_mou_ranji`（限定技（limited）；回合结束时（on_turn_end））
  - 权威描述：限定技，结束阶段，若你本回合使用过牌的阶段数：大于等于体力值，你可以获得“困奋”；小于等于体力值，你可以获得“诈降”。若如此做，你将手牌数或体力值调整至上限，然后你不能回复体力直到你杀死角色。
  - 引用：实现 6 处（`src/engine/turn-end-phase.ts`×3、`src/engine/game-actions/responses/slash.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-spec-optional-49.ts`×3、`checks/engine/_checks-brawl-offense-4.ts`×2、`checks/engine/_checks-skills-2.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [以身柱国的燃己者—谋姜维技能分析（站点：九游）](https://www.9game.cn/sgs/11336206.html)
- [2] [谋姜维排位攻略解析：逐日与燃己时机（站点：新浪财经）](https://finance.sina.com.cn/roll/2026-02-22/doc-inhnsyqf7824597.shtml)

### 逐日

- 任一阶段结束时手牌数在本阶段内变化过即可拼点；拼赢可使用一张拼点牌，拼输二选一——失去1点体力，或失去此技能直到回合结束。（来源：[1]）
- 手牌变化不要求阶段结束时手牌数不同，阶段内出现过 4→3→4 的波动同样触发逐日；摸牌、出牌、弃牌阶段最容易触发，准备/判定阶段多为被给牌、用无懈等被动情形。（来源：[2]）
- 逐日每阶段结束都可发动，但拼输的代价要和当前血线挂钩：低血线拼输宁可封技能也不要继续失血，避免被对手补刀。（来源：[2]）

### 燃己

- 拼点优先用手里用不出去的大点牌，拼赢拿到的拼点牌尽量当回合使用，使该阶段手牌变化计入燃己的阶段数。（来源：[1]）
- 燃己是限定技，结束阶段按本回合用过牌的阶段数与体力值关系获得困奋/诈降；满血满牌时交出只能补手牌，收益很低，不要在此局面觉醒。（来源：[1]）
- 局面健康、对面秒不掉时燃己可保留一轮，不要强行觉醒；觉醒后在未杀死角色前不能回复体力，需依靠队友软保护（曹昂慷慨、秦宓谏征等）或硬保护（大雾、仁心、武烈等）撑过。（来源：[1]）

### 其他要点

- 拼点平局算没赢；手牌少、对方握有大点牌时不要硬拼，拼输后体力安全优先选「失去此技能直到回合结束」，把体力留作下一轮用牌的阶段数。（来源：[1]）
- 本回合用过牌的阶段数与体力值相等时，可同时获得困奋与诈降；注意出牌阶段拼赢并使用拼点牌算同一阶段，不要误当成额外阶段。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋姜维）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 逐日**（谋姜维）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 逐日**（谋姜维）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 燃己**（谋姜维）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 燃己**（谋姜维）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 燃己**（谋姜维）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **回复 · 燃己**（谋姜维）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jiangwei_mou
```
