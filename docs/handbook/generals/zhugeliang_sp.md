---
schema: 3
id: zhugeliang_sp
name: SP诸葛亮
status: auto-draft
sourceHash: a5be13719ab8f4f59b15497aec725e5b139ecbb03f10caaa3f3f5ae1b0b5b543
guideCovers: ["定位与运行逻辑"]
---

# SP诸葛亮（zhugeliang_sp）

## 形态详情

- 技能组：SP诸葛亮（zhugeliang_sp）
- 定位：特殊
- 合并形态数：1
- 审校优先级：15（特殊/未分类流派；变体（SP））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`a5be13719ab8`
- 同族其他技能组（技能组不同，不合并）：[诸葛亮 / 界诸葛亮（zhugeliang）](../generals/zhugeliang&zhugeliang_jie.md)、[势诸葛亮（zhugeliang_shi）](../generals/zhugeliang_shi.md)

- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：SP（基武将：诸葛亮（zhugeliang））
- 技能：并驱（`zhugeliang_sp_bingqu`）、燔心（`zhugeliang_sp_fanxin`）
- 审校状态：auto-draft

## 技能组与差异

### 并驱（zhugeliang_sp_bingqu）

- SP诸葛亮（zhugeliang_sp） · `zhugeliang_sp_bingqu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以与一名其他角色各声明一种普通锦囊牌，然后双方依次将半数手牌（向上取整）当对方声明的牌使用。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/zhugeliang-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-offense-78.ts`×1、`checks/engine/_checks-zhugeliang-sp.ts`×1）；登记：否
- 文本一致性：一致

### 燔心（zhugeliang_sp_fanxin）

- SP诸葛亮（zhugeliang_sp） · `zhugeliang_sp_fanxin`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：游戏开始或“燔心”角色死亡后，你可以令一名其他角色获得“狂暴”“无谋”；其回合开始时，你可以移去其至多5个“暴怒”并摸等量的牌。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/zhugeliang-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zhugeliang-sp.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [SP诸葛亮并驱燔心技能规则集描述（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80%3A%E8%AF%B8%E8%91%9B%E4%BA%AE)
- [2] [蚀心入魔嗔诸葛亮并驱燔心武将文字版（站点：哔哩哔哩专栏）](https://www.bilibili.com/opus/1202547897534513284)
- [3] [嗔诸葛亮并驱燔心武将介绍视频（站点：哔哩哔哩）](https://www.bilibili.com/video/BV1115i6EELD/)
- [4] [线下官正新产品蚀心入魔嗔诸葛亮结算讨论（站点：哔哩哔哩专栏）](https://www.bilibili.com/opus/1202862280564277273)

### 并驱

- 并驱是回合内双方手牌对赌转化：声明锦囊时选自己手牌中同花色/牌名多的牌，避免手里凑不出对方声明的牌；燔心把狂暴/无谋挂给队友还是敌方，看谁更能攒暴怒与扛锦囊代价。（来源：[1]）
- 并驱准备阶段发动，双方各声明一种普通锦囊牌，依次将半数手牌（向上取整）当对方声明的牌使用。（来源：[2]）
- 并驱双方各声明普通锦囊并转化半数手牌；燔心给目标挂狂暴、无谋，回合开始时清暴怒换摸牌，形成暴怒攒存与锦囊消耗的循环。（来源：[3]）

### 燔心

- 游戏开始时或当“燔心”角色死亡后，你可以令一名其他角色获得【狂暴】和【无谋】；其回合开始时，你可以移去其至多 5 枚“暴怒”并摸等量的牌。（来源：[1]）
- 燔心在游戏开始或“燔心”角色死亡后发动，指定一名其他角色获得狂暴、无谋；其回合开始时可移去至多 5 枚暴怒并摸等量牌。（来源：[2]）
- 后置位诸葛亮给前置位发狂暴、无谋时不会令其立即获得暴怒标记；燔心角色死亡后，其“燔心”可转移给另一名角色，继续挂狂暴、无谋。（来源：[4]）

### 其他要点

- 定位与运行逻辑·：【狂暴】为锁定技，游戏开始时获得 2 枚“暴怒”，造成或受到 1 点伤害后获得 1 枚“暴怒”；【无谋】为锁定技，使用普通锦囊牌时选择弃 1 枚“暴怒”或失去 1 点体力。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP诸葛亮）：机制特殊，先逐技能确认发动条件、代价与联动，再用探针/复盘固定规则。
- **时机 · 并驱**（SP诸葛亮）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 燔心**（SP诸葛亮）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugeliang_sp
```
