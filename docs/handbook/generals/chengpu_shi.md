---
schema: 3
id: chengpu_shi
name: 势程普
status: auto-draft
sourceHash: 37109aa0d8de352f31bd5ee9defb803ab24baf9896a2e841798998476ee573c5
guideCovers: ["代价取舍·蔽扦"]
---

# 势程普（chengpu_shi）

## 形态详情

- 技能组：势程普（chengpu_shi）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：7（变体（势））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：11 条操作逻辑
- 本文件源哈希：`37109aa0d8de`
- 同族其他技能组（技能组不同，不合并）：[程普 / 界程普（chengpu）](../generals/chengpu&chengpu_jie.md)

- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：势（基武将：程普（chengpu））
- 技能：督佐（`chengpu_shi_duzuo`）、蔽扦（`chengpu_shi_biqian`）
- 审校状态：auto-draft

## 技能组与差异

### 督佐（chengpu_shi_duzuo）

- 势程普（chengpu_shi） · `chengpu_shi_duzuo`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：当你不因此技能获得牌后，你可以令一名角色从牌堆或者弃牌堆中获得一张火【杀】。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-hand-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-hand.ts`×3、`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-preselect-five.ts`×1）；登记：否
- 文本一致性：一致

### 蔽扦（chengpu_shi_biqian）

- 势程普（chengpu_shi） · `chengpu_shi_biqian`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当一名角色受到【杀】造成的伤害时，你可以令你或者其将手牌数弃置至当前体力值（手牌数大于体力值方可选择），然后令此伤害-1。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-damage.ts`×5、`checks/engine/_checks-brawl-defense-9.ts`×1、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【武将解析】势程普：斗地主新晋强力辅助，火杀供给与减伤拆牌（站点：三国杀咸话）](https://xhgame.sanguosha.cn/club/detail.html?id=12858968)
- [2] [三国杀：卖血将最严厉的父亲，势程普蔽扞逻辑解析（站点：网易订阅）](https://www.163.com/dy/article/L2ACDMKI0546I6UX.html)
- [3] [三国杀势程普技能介绍：督佐火杀供给与蔽扞减伤（站点：游侠手游）](https://app.ali213.net/gl/1789591.html)

### 督佐

- 督佐配合：不因此技能获得牌后，可令一名角色从牌堆或弃牌堆获得一张火【杀】；菜刀断杀的队友优先给火杀，火杀克制多数防具并配合铁索连环。（来源：[1]）
- 督佐没有每回合一次的限制：顺手、五谷、借刀、铁索重铸以及队友给牌等获得牌的动作都能触发，可持续给菜刀队友补火杀。（来源：[3]）

### 蔽扦

- 蔽扦只能在一名角色受到【杀】造成的伤害时发动；手牌数大于当前体力值、有牌可弃时才能选择。（来源：[1]）
- 蔽扦对象可选自己或受伤者：自己手牌富余时替队友弃牌，避免队友丢掉关键防御；自己手牌紧张时再让受伤者弃自己的牌。（来源：[1]）
- 蔽扦触发频率高：绝大多数伤害来自【杀】，只要手牌数大于体力值即可弃牌减伤；两次受伤间丢一张牌换一次减伤，防御收益扎实。（来源：[2]）
- 蔽扦兼具团队减伤与压制卖血/屯牌武将的拆迁效果；对高手牌敌人发动时，拆掉的关键牌比这1点伤害更值钱。（来源：[3]）

### 其他要点

- 保队友优先：队友残血或关键核心被酒杀压血线时，令自己或其弃牌至当前体力值，把这张杀伤害-1；普通杀减1后可变为0伤害。（来源：[1]）
- 压敌方手牌：敌人高牌量屯牌时，可令其弃牌至体力值，用1点伤害换扒掉多张关键牌；只有当1点伤害价值低于被弃掉的手牌时才这么做。（来源：[1]）
- 弃牌优先丢冗余低价值牌（多余的杀、用不上的装备/锦囊），把闪、桃、无懈等防御牌留到最后。（来源：[1]）
- 弃牌至体力值是把手牌压到手牌数=体力值，不是弃光；弃牌前先数清自己和目标剩余手牌，保留回合外能响应用牌的防御牌。（来源：[2]）
- 局势判断：保队友还是让敌人正常掉血，按场面血线与手牌价值取舍；不要为了扒牌放任队友被集火减员。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（势程普）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 督佐**（势程普）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **时机 · 蔽扦**（势程普）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 蔽扦**（势程普）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chengpu_shi
```
