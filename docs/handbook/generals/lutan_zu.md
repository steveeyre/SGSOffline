---
schema: 3
id: lutan_zu
name: 族陆昙
status: auto-draft
sourceHash: 1eeba9664bbed48099081b9057ad4d9bf9991a9d642e407f953463be4575b3d2
guideCovers: ["卖血安全线·款曲","代价取舍·款曲","卖血安全线·暗流","代价取舍·暗流","补牌分配·泽烈"]
---

# 族陆昙（lutan_zu）

## 形态详情

- 技能组：族陆昙（lutan_zu）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：9（变体（族））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`1eeba9664bbe`

- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 技能：款曲（`lutan_zu_kuqu`）、暗流（`lutan_zu_anliu`）、泽烈（`lutan_zu_zelie`）
- 审校状态：auto-draft

## 技能组与差异

### 款曲（lutan_zu_kuqu）

- 族陆昙（lutan_zu） · `lutan_zu_kuqu`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可执行至多两项：1、弃置至多两张牌；2、受到1点伤害；3、回复1点体力。然后若你手牌数等于体力值，你获得一名角色一张牌，令其依次执行剩余项。
  - 引用：实现 2 处（`src/engine/game-actions/zu-xun-lu-skills.ts`×2）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-lu-zu.ts`×3、`checks/engine/_checks-brawl-active.ts`×1、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 暗流（lutan_zu_anliu）

- 族陆昙（lutan_zu） · `lutan_zu_anliu`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可以令至多X名角色各弃置一张牌，然后你摸X张牌（X为与你手牌数相同的角色数，至多为5）。
  - 引用：实现 2 处（`src/engine/game-actions/skill-x-builtins.ts`×1、`src/engine/game-actions/zu-xun-lu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 泽烈（lutan_zu_zelie）

- 族陆昙（lutan_zu） · `lutan_zu_zelie`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当同族角色失去其场上最后一张牌后，你可令一名角色本回合下一次摸牌/弃牌后，其再摸一张牌／弃一张牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [族陆昙武将简评：款曲三选二与暗流卖血过牌（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mobile=no&mod=viewthread&tid=2441369)
- [2] [族陆昙武将体验分析（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mobile=no&mod=viewthread&ordertype=1&tid=2436921)

### 款曲

- 款曲出牌阶段开始时可执行至多两项：弃置至多两张牌、受到1点伤害、回复1点体力；若手牌数等于体力值，可获得一名角色一张牌并令其依次执行剩余项。（来源：[1]）
- 款曲代价取舍：先用弃置装备区牌调整手牌数，把受伤害的负面效果转嫁出去；满血时回血项不可选，残血回合优先选回血项把血线抬回手牌数与体力值相等的节点。（来源：[1]）
- 款曲卖血安全线：3血武将，主动选受伤害项前确认不会被当场压到濒死；负面项尽量传给敌人，回血留给自己。（来源：[1]）
- 款曲达成“手牌数=体力值”才拿牌并转嫁剩余项：二血一牌进回合，摸两张后选回血，血牌相等再拿一张敌人的牌，让其崩血弃牌。（来源：[2]）

### 暗流

- 受到伤害后，令至多X名角色各弃置一张牌，再摸X张牌（X为与你手牌数相同的角色数，至多5）；X是动态的，弃牌后手牌与自己一致的角色越多，摸牌越多。（来源：[1]）
- 暗流代价取舍：可弃自己和敌人的装备区牌凑同手牌数；被插入结算打断时X会变，不要为凑X把闪桃弃光。（来源：[1]）
- 暗流是后置位卖血技：满血满状态发挥一般，适合后手位置；回合外挨打的抗压能力来自弃牌摸牌，队友可配合补刀让其用掉回血项并转出负面效果。（来源：[2]）

### 泽烈

- 同族角色失去场上最后一张牌后，令一名角色本回合下一次摸牌/弃牌后再摸一张/弃一张；补牌优先给需要连营的同族队友。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族陆昙）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 款曲**（族陆昙）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 款曲**（族陆昙）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 款曲**（族陆昙）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 暗流**（族陆昙）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 暗流**（族陆昙）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 泽烈**（族陆昙）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lutan_zu
```
