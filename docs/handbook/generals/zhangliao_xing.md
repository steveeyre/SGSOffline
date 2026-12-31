---
schema: 3
id: zhangliao_xing
name: 星张辽
status: auto-draft
sourceHash: 080705d945beb63637f5b0c0459aa4a8d7d05239be513bb0446bea2f12dd5864
guideCovers: ["卖血安全线·威风"]
---

# 星张辽（zhangliao_xing）

## 形态详情

- 技能组：星张辽（zhangliao_xing）
- 定位：菜刀 / 加伤
- 合并形态数：1
- 审校优先级：2
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`080705d945be`

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：威风（`zhangliao_xing_weifeng`）
- 审校状态：auto-draft

## 技能组与差异

### 威风（zhangliao_xing_weifeng）

- 星张辽（zhangliao_xing） · `zhangliao_xing_weifeng`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：转换技，你使用伤害牌指定目标后，你可：阳，令任意名目标角色下次受到的伤害+1直至你下回合开始；阴，获得一名目标角色的一张牌。
  - 引用：实现 8 处（`src/engine/game-actions/zhanghe-xing-skills.ts`×5、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-18.ts`×3、`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [星张辽改版后威风转换技评析（站点：手机网易网）](http://m.163.com/dy/article/LDQCGFA20546I6UX.html)
- [2] [星张辽威风阴阳收益与用法（站点：今日头条）](http://m.toutiao.com/group/7717620608447693348/)

### 威风

- 威风触发依赖伤害牌（杀、决斗、火攻、南蛮、万箭等）；每回合触发一次比较容易，转换技阴阳交替，记住当前状态。（来源：[1]）
- **卖血安全线**：阳态加伤可存储到下回合开始，即使这一刀打不中，队友也能借加伤效果收人头；加伤可指定任意名目标，不会误伤队友。（来源：[1]）

### 其他要点

- 阴态偷取一名目标角色一张牌，可创造两张牌的牌差；自身一回合难以打出多张伤害牌，偷牌是稳定下限，不必强行追求爆发上限。（来源：[1]）
- 阳态加伤可指定多名目标，开火攻、南万时也可给队友挂上加伤标记，配合属性传导打击敌方。（来源：[2]）
- 阴态拿牌是抢牌下限；手牌与血线优势时优先把伤害牌留给阳态压血线，残血或断牌时靠阴态偷牌补牌差。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（星张辽）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 威风**（星张辽）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangliao_xing
```
