---
schema: 3
id: xiahoushi
name: 界夏侯氏
status: auto-draft
sourceHash: 948962f8f1f62b8cb4ca566524f3c622819f5d9380730926e728f70ba5556a81
---

# 界夏侯氏（xiahoushi）

## 形态详情

- 技能组：界夏侯氏（xiahoushi）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：10（变体（界）；无检查引用：燕语）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`948962f8f1f6`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界夏侯氏（xiahoushi） | 3 / female / shu | `brawl` | 辅助 / 条件补牌 | 樵拾、燕语 | auto-draft |

### 界夏侯氏（xiahoushi）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / female / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：需【杀】、3血无防
- 技能：樵拾（`xiahoushi_qiaoshi`）、燕语（`xiahoushi_yanyu`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xiahoushi.json`。

## 技能组与差异

### 樵拾（xiahoushi_qiaoshi）

- 界夏侯氏（xiahoushi） · `xiahoushi_qiaoshi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每个结束阶段，你可以与当前回合角色各摸一张牌。然后若其与你手牌数不相等，此技能本轮失效。
  - 引用：实现 5 处（`src/engine/game-actions/caoying-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-4b.ts`×2、`checks/engine/_skill-confirm-policy.ts`×2、`checks/engine/_checks-spec-optional-6.ts`×1）；登记：否
- 文本一致性：一致

### 燕语（xiahoushi_yanyu）

- 界夏侯氏（xiahoushi） · `xiahoushi_yanyu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以重铸【杀】。出牌阶段结束时，若你本阶段失去过至少两张【杀】，你可以令一名男性角色摸两张牌。
  - 引用：实现 6 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/game-actions/caoying-skills.ts`×1、`src/engine/hand-tendency.ts`×1 等 5 个文件）；AI 4 处（`src/engine/ai-play-skill-offers.ts`×3、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀:一将成名·夏侯氏技能分析（站点：三国杀十周年官网）](http://sanguosha.game.360.cn/211282862/211290418/211374323.html)
- [2] [举个栗子 炒炒冷饭一览一下夏侯氏（站点：九游手机游戏）](https://www.9game.cn/sgs/11075840.html)
- [3] [【武将攻略】采缘撷睦——夏侯氏（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=657&mobile=no&mod=viewthread&page=7&tid=69306)

### 燕语发动时机

- 出牌阶段可重铸杀；出牌阶段结束时，若本阶段失去过至少两张杀，可令一名男性角色摸两张牌。先正常出牌再重铸杀，重铸次数直接决定第二段补牌能否发动。（来源：[1]）

### 燕语补牌分配

- 重铸杀相当于一换一制衡，有概率换到闪、桃、酒与过拆、顺手、无懈等关键牌；第二段摸牌只给男性角色，优先包养队内男性核心，杀要攒够两张再走补牌流程。（来源：[1]）

### 燕语

- 重铸无法触发落英、甚贤等技能；燕语第二段从牌堆摸牌，给法正这类角色摸牌不会触发恩怨。（来源：[1]）

### 燕语两个效果绑定

- 第一段重铸杀发动次数影响第二段能否发动；重铸的必须是正版杀，丈八蛇矛打出的杀不能触发。樵拾在其他角色结束阶段与当前回合角色各摸一张，按双方手牌余量决定是否配合，别硬在手牌悬殊时跟牌。（来源：[2]）

### 樵拾跟回合角色结算

- 结束阶段按双方手牌状态选择是否各摸一张；夏侯氏定位辅助与爆发，补牌优先跟队友联动，手牌被压薄时优先保自己防御再谈包养。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界夏侯氏）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **留牌**（界夏侯氏）：依赖【杀】：留牌与摸牌计划要保证有杀可用；火杀/雷杀/冰杀/刺杀都按【杀】族口径计算。
- **风险**（界夏侯氏）：3 血无防侧写：前期优先保命与留【闪】/防具，不要把自己当肉盾。
- **时机 · 樵拾**（界夏侯氏）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 燕语**（界夏侯氏）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiahoushi
```
