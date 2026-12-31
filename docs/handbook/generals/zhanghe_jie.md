---
schema: 3
id: zhanghe_jie
name: 界张郃
status: auto-draft
sourceHash: bdb9288f16c6647b7dddd4cb5a958bf633654a3b552bd7f599dcbc420f11db71
guideCovers: ["代价取舍·巧变","补牌分配·巧变"]
---

# 界张郃（zhanghe_jie）

## 形态详情

- 技能组：界张郃（zhanghe_jie）
- 定位：控制 / 控制距离
- 合并形态数：1
- 审校优先级：7（变体（界）；长文本技能：巧变）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`bdb9288f16c6`
- 同族其他技能组（技能组不同，不合并）：[SP张郃（zhanghe_sp）](../generals/zhanghe_sp.md)、[闪张郃（zhanghe_shan）](../generals/zhanghe_shan.md)

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：巧变（`zhanghe_jing_qiaobian`）
- 审校状态：auto-draft

## 技能组与差异

### 巧变（zhanghe_qiaobian）

- 界张郃（zhanghe_jie） · `zhanghe_jing_qiaobian`（被动技（passive）；on_game_start）
  - 权威描述：游戏开始时，你额外摸两张牌。回合结束时，若本回合你有阶段被跳过，你摸一张牌。你可以弃置一张手牌，跳过一个阶段（准备阶段和结束阶段除外）。若你以此法跳过了：摸牌阶段，你可以获得至多两名角色的各一张手牌；出牌阶段，你可以移动场上的一张牌。
  - 引用：实现 13 处（`src/engine/turn-discard-phase.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 12 个文件）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 5 处（`checks/engine/_checks-skills-1.ts`×2、`checks/engine/_checks-brawl-offense-43.ts`×1、`checks/engine/_checks-skills-2b.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀界张郃武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/486)
- [2] [三国杀巧变技能解读：跳阶段抢牌挪牌思路（站点：多特软件站）](https://m.duote.com/android/1159861.html)

### 巧变

- **代价取舍**：跳阶段要弃一张手牌作代价；优先跳摸牌阶段抢牌或跳出牌阶段挪牌，不要轻易跳判定/弃牌阶段白亏牌；抢来的牌优先补自己防御。（来源：[1]）
- **补牌分配**：跳过摸牌阶段摸到的手牌可优先给缺牌队友，但自己血线紧张时先留杀闪无懈；挪牌优先把敌人防具、+1马、判定牌移向关键目标。（来源：[1]）
- **代价取舍**：手牌少时别为挪一张装备反复跳阶段；跳出牌阶段会占用本阶段用牌机会，先算清是抢牌收益高还是挪牌收益高。（来源：[1]）
- 巧变多数时候只用来抢牌、挪牌；跳判定阶段通常要再弃一张把判定移到敌人身上，两牌换判定位置一般不划算，除非能确保让敌人弃牌或断其配合。（来源：[2]）

### 其他要点

- 敌人在张郃面前不要留桃、+1马、防具等关键牌；张郃跳出牌阶段一般移动关键装备，队友出牌收益高时也可把队友的判定牌移给敌人。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界张郃）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 巧变**（界张郃）：触发时机 on_game_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 巧变**（界张郃）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhanghe_jie
```
