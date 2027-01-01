---
schema: 3
id: taishici_jie
name: 界太史慈
status: auto-draft
sourceHash: c4dccc7bf8c4de82cb7174f73032c2054a564446e8c7204c715269d3d3cf34c5
guideCovers: ["发动时机·天义","发动时机·酣战"]
---

# 界太史慈（taishici_jie）

## 形态详情

- 技能组：界太史慈（taishici_jie）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`c4dccc7bf8c4`
- 同族其他技能组（技能组不同，不合并）：[SP太史慈（taishici_sp）](../generals/taishici_sp.md)

- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：天义（`taishici_tianyi`）、酣战（`taishici_hanzhan`）
- 审校状态：auto-draft

## 技能组与差异

### 天义（taishici_tianyi）

- 界太史慈（taishici_jie） · `taishici_tianyi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以与一名其他角色拼点，然后你本回合根据拼点结果获得对应效果：若你赢，则你使用【杀】的次数上限+1、使用【杀】无距离限制、使用【杀】的目标数上限+1，否则你不能使用【杀】。
  - 引用：实现 10 处（`src/engine/game-actions/card-play-tail.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/brawl-passive-new-skills.ts`×1 等 6 个文件）；AI 11 处（`src/engine/local-ai-play-tail.ts`×5、`src/engine/ai-skill-option.ts`×2、`src/engine/ai-forecast.ts`×1 等 6 个文件）；检查 11 处（`checks/engine/_checks-brawl-offense-8.ts`×6、`checks/engine/_checks-otherwise.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2）；登记：否
- 文本一致性：一致

### 酣战（taishici_hanzhan）

- 界太史慈（taishici_jie） · `taishici_hanzhan`（被动技（passive）；出牌阶段（主动）（active））
  - 权威描述：①当你拼点时，你可以令其改为用随机的一张手牌拼点；②当你拼点结束后，你可以获得拼点牌中点数最大的【杀】。
  - 引用：实现 7 处（`src/engine/game-actions/pindian.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 5 个文件）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 4 处（`checks/engine/_checks-brawl-offense-8.ts`×3、`checks/engine/_checks-zero-assert.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀界太史慈攻略（4399 / 哔哩哔哩 / 九游 / 萌娘百科）](https://a.4399.cn/gl/41976469_105522.html)

### 天义

- **定位**：4血菜刀爆发，【天义】拼赢后本回合【杀】次数上限+1、目标数上限+1、使用【杀】无距离限制；拼没赢则本回合不能使用【杀】。【酣战】让对手随机手牌拼点，并可回收拼点牌中点数最大的【杀】。（来源：[1]）
- 天义时机：出牌阶段先用天义拼点再出【杀】（先出杀会浪费次数/距离加成）；确认手牌有杀再拼；优先找敌方手牌少、依赖手牌的核心拼点；拼赢后先出普通杀/双目标杀，再考虑后续输出；拼输则本回合转用锦囊/技能或蓄爆。（来源：[1]）
- 牌序与目标：先拼点→再出【杀】，利用天义的无距离优先打远位敌方核心/脆皮；目标数+1可同时压两名敌人或收人头；有连弩/多杀时尽量把低点数杀用于拼点回收再打输出。（来源：[1]）
- 生存：4血无防，回合外留闪/桃，别为拼点把防御牌打空；天义拼输时不要硬冲，保留手牌等下一轮或让队友先压血线。（来源：[1]）

### 酣战

- 酣战发动：每次拼点都可发动令对手改为用随机一张手牌拼点，降低被大牌埋伏的概率并拆其1张手牌；对秦宓等有拼点技能的武将注意其红桃/牌堆顶反制，随机拼点并非必胜；对方空城/手牌极少时按收益决定是否发动。（来源：[1]）
- 拼点牌选择：可以用小点【杀】或计划回收的【杀】拼点——酣战结算后能获得拼点牌中点数最大的【杀】，用杀拼点往往是“无损拆”；想赢就出大点，想蓄爆可用小点杀拼；不要把唯一输出杀拼掉导致后续无杀。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界太史慈）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 天义**（界太史慈）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 天义**（界太史慈）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 天义**（界太史慈）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 酣战**（界太史慈）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **留牌 · 酣战**（界太史慈）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=taishici_jie
```
