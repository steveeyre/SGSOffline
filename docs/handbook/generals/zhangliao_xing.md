---
schema: 3
id: zhangliao_xing
name: 星张辽
status: auto-draft
sourceHash: d716f722f52e66aca81293f3d67474a65a60f39b51767cd754d11a256abd4cb5
---

# 星张辽（zhangliao_xing）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：星张辽（zhangliao_xing）
- 定位：菜刀 / 加伤
- 合并形态数：1
- 审校优先级：2
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`d716f722f52e`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 威风**：「威风」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 星张辽（zhangliao_xing） | 4 / male / wei | `brawl` | 菜刀 / 加伤 | 威风 | auto-draft |

## 技能组与差异

### 威风（zhangliao_xing_weifeng）

- 星张辽（zhangliao_xing） · `zhangliao_xing_weifeng`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：转换技，你使用伤害牌指定目标后，你可：阳，令任意名目标角色下次受到的伤害+1直至你下回合开始；阴，获得一名目标角色的一张牌。
  - 引用：实现 8 处（`src/engine/game-actions/zhanghe-xing-skills.ts`×5、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（星张辽）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 威风**（星张辽）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。

## 形态详情

### 星张辽（zhangliao_xing）

- 定位：菜刀 / 加伤
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：威风（`zhangliao_xing_weifeng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangliao_xing
```
