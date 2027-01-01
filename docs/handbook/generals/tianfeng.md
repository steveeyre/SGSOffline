---
schema: 3
id: tianfeng
name: 田丰
status: auto-draft
sourceHash: 9cc2830bd207c55a0cf5580b60955a711dbb19b60e86cc5ffcbc8fa0dbd0651d
guideCovers: ["转化优先级·刚谏","转化优先级·瑰杰","代价取舍·瑰杰"]
---

# 田丰（tianfeng）

## 形态详情

- 技能组：田丰（tianfeng）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`9cc2830bd207`
- 同族其他技能组（技能组不同，不合并）：[势田丰（tianfeng_shi）](../generals/tianfeng_shi.md)、[谋田丰（tianfeng_mou）](../generals/tianfeng_mou.md)

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 副标签：条件视为【闪】
- 技能：刚谏（`tianfeng_gangjian`）、瑰杰（`tianfeng_guijie`）
- 审校状态：auto-draft

## 技能组与差异

### 刚谏（tianfeng_gangjian）

- 田丰（tianfeng） · `tianfeng_gangjian`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色的准备阶段，你可以令其视为对你使用一张【杀】，若此【杀】未造成伤害，其本回合不能使用锦囊牌。
  - 引用：实现 1 处（`src/engine/game-actions/tianfeng-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-tianfeng.ts`×4）；登记：否
- 文本一致性：一致

### 瑰杰（tianfeng_guijie）

- 田丰（tianfeng） · `tianfeng_guijie`（被动技（passive）；on_used_as_target）
  - 权威描述：你可以弃置两张同色牌，然后摸一张牌，视为使用或打出一张【闪】。
  - 引用：实现 2 处（`src/engine/game-actions/respond-tail.ts`×1、`src/engine/game-actions/tianfeng-skills.ts`×1）；AI 3 处（`src/engine/ai-respond-helpers.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-tianfeng.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀：田丰 刚谏、瑰杰 规则集词条（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E7%94%B0%E4%B8%B0)

### 刚谏

- **转化优先级**：触发在对方准备阶段，用来封杀依赖锦囊的武将；杀被自己用闪或瑰杰挡下后，对方本回合锦囊牌全部作废，优先对印锦囊、过牌型敌方使用。（来源：[1]）

### 瑰杰

- 你可以弃置两张同色牌，摸一张牌，视为使用或打出一张【闪】；需要响应杀时转化为闪挡刀，再配合刚谏封掉对方锦囊。（来源：[1]）
- **转化优先级**：同色牌凑两张即可印闪；手牌有同色组合时优先留作瑰杰素材，不要把能用的杀、桃随手打散。（来源：[1]）
- **代价取舍**：代价是两张同色牌换一张闪加一张摸牌；缺防御时用冗余同色牌发动，关键装备、桃和无懈不要作为素材弃掉；手里同色牌不足时不要硬凑。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（田丰）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 刚谏**（田丰）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 刚谏**（田丰）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 瑰杰**（田丰）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 瑰杰**（田丰）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 瑰杰**（田丰）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=tianfeng
```
