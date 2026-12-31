---
schema: 3
id: yanliangwenchou_jie
name: 界颜良文丑
status: auto-draft
sourceHash: b3bdaa4b33cd180e10feededdb1430f1c82031bcb2bc7c7e200b70cce5d102c2
guideCovers: ["代价取舍·双雄"]
---

# 界颜良文丑（yanliangwenchou_jie）

## 形态详情

- 技能组：界颜良文丑（yanliangwenchou_jie）
- 定位：直伤 / 决斗
- 合并形态数：1
- 审校优先级：5（变体（界））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`b3bdaa4b33cd`

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：双雄（`yanliang_shuangxiong`）
- 审校状态：auto-draft

## 技能组与差异

### 双雄（yanliang_shuangxiong）

- 界颜良文丑（yanliangwenchou_jie） · `yanliang_shuangxiong`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：①摸牌阶段结束时，你可以弃置一张牌，若如此做，本回合你可以将任意一张与以此法弃置的牌颜色不同的牌当【决斗】使用；②结束阶段，你获得本回合对你造成伤害的牌。
  - 引用：实现 11 处（`src/engine/turn-phase-flow.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/card-play-tail.ts`×1 等 10 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-offense-75.ts`×3、`checks/engine/_checks-spec-optional-19.ts`×2、`checks/engine/_checks-zero-assert.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【侵略如火】——界颜良文丑攻略（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1232566-1-1.html)
- [2] [全方面综合评析讲解——界颜良文丑（站点：三国杀官方社区）](https://club.sanguosha.com/thread-2449782-1-1.html)

### 双雄

- 双雄①摸牌阶段结束时，你可以弃置一张牌，然后本回合可以将任意一张与弃牌颜色不同的牌当【决斗】使用；②结束阶段，你获得本回合对你造成伤害的牌。（来源：[1]）
- 先选定要弃的牌的颜色，手牌里另一种颜色的牌才能转化为决斗；回合外尽量留住颜色分散的手牌，机会不好可以不发动双雄。（来源：[1]）
- 双雄转化的决斗失败会吃反打，结束阶段拿回本回合对你造成伤害的牌是对失败的补偿，别把关键防御牌全打出去；需要连爆时优先留同色手牌争取一轮多张决斗。（来源：[1]）
- 双雄决斗击杀反贼后可继续摸牌连决斗，手牌厚度越大发挥越好；斗地主不适合当地主，农民遇到拆牌流地主时技能受限。（来源：[2]）

### 其他要点

- 界颜良文丑是摸牌白、回合外无防的爆发菜刀，一轮爆发后需要休整，排位一号位靠队友配合起手压制敌人，被拆牌流针对时技能容易近乎白板。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界颜良文丑）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 双雄**（界颜良文丑）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **代价 · 双雄**（界颜良文丑）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yanliangwenchou_jie
```
