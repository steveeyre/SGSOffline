---
schema: 3
id: pangtong_jie
name: 界庞统
status: auto-draft
sourceHash: 7407c26c0ad9a1cb530bfd3539c64289244b341639e83e04e15da658cce36fb2
guideCovers: ["使用时机·连环","使用时机·涅槃","补牌分配·涅槃"]
---

# 界庞统（pangtong_jie）

## 形态详情

- 技能组：界庞统（pangtong_jie）
- 定位：直伤 / 属性传导
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：12 条操作逻辑
- 本文件源哈希：`7407c26c0ad9`
- 同族其他技能组（技能组不同，不合并）：[SP庞统（pangtong_sp）](../generals/pangtong_sp.md)、[神庞统（pangtong_shen）](../generals/pangtong_shen.md)、[谋庞统（pangtong_mou）](../generals/pangtong_mou.md)

- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：连环（`pangtong_jie_lianhuan`）、涅槃（`pangtong_jie_niepan`）
- 审校状态：auto-draft

## 技能组与差异

### 连环（pangtong_lianhuan）

- 界庞统（pangtong_jie） · `pangtong_jie_lianhuan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可以将一张手牌当【铁索连环】使用或重铸。每回合限一次，一名角色首次对连环状态的目标使用牌时，你可以为此牌增加任意名处于连环状态的目标。
  - 引用：实现 18 处（`src/engine/game-actions/card-play-tail.ts`×8、`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/game-actions/skill-use.ts`×2 等 8 个文件）；AI 7 处（`src/engine/local-ai-play-tail.ts`×5、`src/engine/local-ai.ts`×2）；检查 7 处（`checks/engine/_checks-skills-1b.ts`×2、`checks/engine/_checks-spec-optional-25.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

### 涅槃（pangtong_niepan）

- 界庞统（pangtong_jie） · `pangtong_jie_niepan`（限定技（limited）；濒死时（on_dying））
  - 权威描述：限定技，出牌阶段或你处于濒死状态时，你可以弃置你区域里所有的牌，摸三张牌，将体力值回复至3点，复原武将牌，并获得技能“覆火”。
  - 引用：实现 9 处（`src/engine/game-actions/pangtong-skills.ts`×3、`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 6 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-1b.ts`×7、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界庞统打法见解：连环与涅槃（站点：哔哩哔哩专栏）](https://www.bilibili.com/opus/523166027849308110)
- [2] [三国杀界庞统 武将详情与技能介绍（站点：三国杀移动版官网）](https://wwwtest.sanguosha.cn/hero-detail-268.html)
- [3] [OL界庞统攻略：连环串联与涅槃翻盘（站点：4399游戏吧）](https://my.4399.com/mforums/thread-62082675-host-1)
- [4] [三国杀OL界庞统 武将详情（站点：三国杀OL官网）](https://www.sanguosha.com/hero/455)

### 连环

- 出牌阶段，可将一张手牌当【铁索连环】使用或重铸；每回合限一次，当一名角色首次对处于连环状态的目标使用牌时，你可为此牌增加任意名处于连环状态的目标。（来源：[1]）
- **使用时机**：出牌阶段把手牌转化为铁索；重铸是过牌手段，出牌前先决定手牌是连人还是重铸摸牌。（来源：[1]）
- 连环追加目标：队友出aoe、火杀、闪电等伤害牌命中连环目标时，顺势把场上其他连环角色追加进此牌，放大传导伤害；追加目标必须处于连环状态。（来源：[1]）
- 连环可主动重铸换牌，也可连横敌我；手牌利用率高，回合内先过牌再决定连谁。（来源：[2]）
- 连环配合火攻、火杀、闪电传导伤害；先连住敌方关键目标，等队友出火焰伤害牌时再追加连环目标扩大战果。（来源：[3]）

### 涅槃

- 限定技，出牌阶段或濒死状态时，你可弃置区域内所有牌，摸三张牌、回复三点体力、复原武将牌，然后获得【覆火】。（来源：[1]）
- **使用时机**：既可以濒死自救，也可以主动在出牌阶段满残血启动；限定技整局只一次，启动前确认队友已铺好可配合的牌。（来源：[1]）
- **补牌分配**：启动后摸三张，弃牌阶段弃掉无用手牌；先摸牌再回血复原，获得覆火后靠火焰传导再打一波，不要刚复活就把摸到的关键牌浪费在重铸上。（来源：[1]）
- 涅槃复活后清空区域内所有牌再摸3回3；复活瞬间手牌装备全换，依赖旧装备的配合提前安排。（来源：[2]）
- 涅槃为限定技，濒死时可触发保命；出牌阶段主动启动等于一次高强度换血翻盘，前期不要把自己卖残导致被动复活没手牌。（来源：[4]）

### 其他要点

- 每回合限一次追加目标，注意留给真正能打出传导伤害的牌；普通杀不传导，不必浪费追加机会。（来源：[3]）
- 复活获得的覆火属于复活后新技能；摸牌回血后优先防守一轮，等下回合再打火焰传导。（来源：[4]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界庞统）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 连环**（界庞统）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 连环**（界庞统）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **联动 · 连环**（界庞统）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **时机 · 涅槃**（界庞统）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 涅槃**（界庞统）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 涅槃**（界庞统）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **代价 · 涅槃**（界庞统）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 涅槃**（界庞统）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=pangtong_jie
```
