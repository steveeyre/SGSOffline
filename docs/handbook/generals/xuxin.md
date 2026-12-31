---
schema: 3
id: xuxin
name: 徐馨
status: auto-draft
sourceHash: a1ea69aa484fd0b7c0b20681cfd52c0d74c480795080902fbced3bc682e9c312
guideCovers: ["补牌分配·育贤","卖血安全线·愍善"]
---

# 徐馨（xuxin）

## 形态详情

- 技能组：徐馨（xuxin）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：10 条操作逻辑
- 本文件源哈希：`a1ea69aa484f`

- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：无
- 技能：育贤（`xuxin_yuxian`）、愍善（`xuxin_minshan`）
- 审校状态：auto-draft

## 技能组与差异

### 育贤（xuxin_yuxian）

- 徐馨（xuxin） · `xuxin_yuxian`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：①每轮开始时，你可依次选择至多四张手牌，展示并依次记录花色直到下一轮开始时；②当其他角色于其出牌阶段内使用牌时，若你记录的第X个花色与此牌相同（X为其本阶段使用的牌数），你可以与其各摸一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-state.ts`×3、`checks/engine/_checks-brawl-offense-81.ts`×1）；登记：否
- 文本一致性：一致

### 愍善（xuxin_minshan）

- 徐馨（xuxin） · `xuxin_minshan`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到1点伤害后，你可以令一名角色随机获得两张牌堆中的牌（优先获得“育贤”记录的花色）。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-state.ts`×2、`checks/engine/_checks-brawl-offense-81.ts`×1、`checks/engine/_checks-engine-rules.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [武将徐馨育贤愍善分析评价（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1891439)
- [2] [徐馨吴国卖血过牌武将使用方法（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1891922)
- [3] [徐馨考验队友与自己的花色配合（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1891161)
- [4] [徐馨育贤愍善修改后制图速递（站点：哔哩哔哩专栏）](https://www.bilibili.com/read/cv43152824/?opus_fallback=1)

### 育贤

- **补牌分配**：育贤由队友配合触发，前置位优先启动；观察自己与队友手牌，凑出双方可打出的同花色顺序，把记录位置让给队友跟得上的花色。（来源：[1]）
- 育贤记录的花色顺序按从左到右排在武将牌上，队友可对照花色提示配合出牌；无懈抵消自己判定牌等回合内用牌也计入使用牌数。（来源：[2]）
- 双排或能看队友手牌的模式发挥更好；单排时育贤触发权在队友手里，不要预期每轮都能刷满互相摸牌。（来源：[2]）
- 育贤先记录自己打出手牌的花色，再由队友按顺序配合；自己回合选记录牌时优先留与队友手牌花色一致的牌。（来源：[3]）
- 愍善兼具防御与补牌，受击后可顺带触发育贤摸牌；适合欢乐成双、斗地主农民等手牌互通模式。（来源：[3]）
- 育贤每轮开始自选至多四张手牌展示记录花色；他人回合内前四张牌按顺序对位匹配，花色对上即各摸一张。（来源：[4]）

### 愍善

- 受到 1 点伤害后，可令一名角色随机获得两张牌堆中的牌（优先获得育贤记录的花色）；1 血换 2 牌的卖血补牌，缺桃闪时定向花色可能拿不到，别把愍善当成定向检索。（来源：[1]）
- **卖血安全线**：愍善只受 1 点伤害后触发，残血回合避免主动吃伤害；记录四色时愍善等于随机给 2 张牌。（来源：[1]）
- 愍善卖血后给牌优先记录花色；记录四色时退化为随机两张，给队友补牌前留意其当前缺什么花色。（来源：[2]）
- 愍善受击后从牌堆给牌两张，优先记录花色；自己残血时愍善是兜底补牌，不要为了卖血刻意接伤害。（来源：[4]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（徐馨）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 育贤**（徐馨）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **留牌 · 育贤**（徐馨）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 愍善**（徐馨）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **留牌 · 愍善**（徐馨）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuxin
```
