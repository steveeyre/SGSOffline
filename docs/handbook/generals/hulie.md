---
schema: 3
id: hulie
name: 胡烈
status: auto-draft
sourceHash: a2f187b9106c0d8a2acec32a2e8d4a22fce68f6567effc47f05ee65d11770b8b
guideCovers: ["定位与运行逻辑","给牌目标·传舆","转化优先级·传舆","给牌目标·倚投"]
---

# 胡烈（hulie）

## 形态详情

- 技能组：胡烈（hulie）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：8（长文本技能：传舆）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`a2f187b9106c`

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：传舆（`hulie_chuanyu`）、倚投（`hulie_yitou`）
- 审校状态：auto-draft

## 技能组与差异

### 传舆（hulie_chuanyu）

- 胡烈（hulie） · `hulie_chuanyu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：每轮开始时，你可交给一名角色1张牌，称为“舆”。每当“舆”因使用进入弃牌堆时，你可将其交给本轮未获得过“舆”的一名角色。每轮结束时，弃置所有“舆”，你可令本轮所有获得过“舆”的角色依次视为对你指定的一名角色使用【杀】（不限距离）。
  - 引用：实现 5 处（`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-phase.ts`×1）；登记：否
- 文本一致性：一致

### 倚投（hulie_yitou）

- 胡烈（hulie） · `hulie_yitou`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色的出牌阶段开始时，若其手牌数为全场最多，你可将所有手牌交给该角色，直到本回合结束，该角色造成伤害后，你摸1张牌。
  - 引用：实现 11 处（`src/engine/game-actions/brawl-active-skills.ts`×2、`src/engine/game-actions/brawl-card-skills.ts`×2、`src/engine/game-actions/brawl-damage-skills.ts`×2 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-38.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-phase.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【武将谋胡烈】会包养的丐版许靖：传舆流通与倚投全交（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=2072282)
- [2] [三国杀:胡烈 武将技能规则词条（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E8%83%A1%E7%83%88)

### 传舆

- 传舆目标优先给己方菜刀或核心队友；舆必须“因使用进入弃牌堆”才能继续传递，被弃置、拼点等方式进弃牌堆不算流通。（来源：[1]）
- 传舆素材优先给杀这种容易用出去的牌，或高质量锦囊，让舆在本轮内流通起来；闪、桃等防御牌留在自己手里。（来源：[1]）
- 传舆每轮开始时交一张牌；舆因使用进入弃牌堆后，可再交给本轮未获得过舆的一名角色，轮转对象不要重复。（来源：[2]）

### 倚投

- 倚投目标只选手牌全场最多的己方核心或菜刀，不交给敌人；全交手牌后自身回合外无防御，靠对方伤害后摸一张牌补资源，残局血线低时慎用。（来源：[1]）

### 其他要点

- **定位**：包养型辅助，每轮传一张名为“舆”的牌给队友；舆流通到谁手里，轮末就由谁一起对你指定的一名角色出一张不限距离的杀。（来源：[1]）
- 轮末结算：所有拿过舆的角色依次视为出杀，指定同一个敌方目标；提前观察哪些队友能出杀，避免舆传到打不出牌的人手里断掉链条。（来源：[1]）
- 每轮结束时弃置所有舆，再令本轮所有获得过舆的角色依次视为对你指定角色出一张无距离限制的杀；出牌目标在轮末统一指定。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（胡烈）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 传舆**（胡烈）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 传舆**（胡烈）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 传舆**（胡烈）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 传舆**（胡烈）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 倚投**（胡烈）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=hulie
```
