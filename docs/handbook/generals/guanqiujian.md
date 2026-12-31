---
schema: 3
id: guanqiujian
name: 毌丘俭
status: auto-draft
sourceHash: 233913bcdb26bd8bf020ce8d78bbc00f0d2ce545478243addae85b4c01756d17
---

# 毌丘俭（guanqiujian）

## 形态详情

- 技能组：毌丘俭（guanqiujian）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`233913bcdb26`

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：征荣（`guanqiujian_zhengrong`）、鸿举（`guanqiujian_hongju`）
- 审校状态：auto-draft

## 技能组与差异

### 征荣（guanqiujian_zhengrong）

- 毌丘俭（guanqiujian） · `guanqiujian_zhengrong`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用伤害牌指定目标后，你可以将其中一名手牌数不小于你的目标角色的一张牌置于你的武将牌上，称为“荣”。
  - 引用：实现 7 处（`src/engine/game-actions/guanqiujian-skills.ts`×3、`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×2）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-4b.ts`×3）；登记：否
- 文本一致性：一致

### 鸿举（guanqiujian_hongju）

- 毌丘俭（guanqiujian） · `guanqiujian_hongju`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若“荣”数不小于3且有角色已死亡，你摸等同于“荣”数张牌，且可以用若干张手牌替换等量的“荣”，然后你减少1点体力上限并获得技能“清侧”。
  - 引用：实现 7 处（`src/engine/game-actions/respond-target-pick.ts`×2、`src/engine/turn-start-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 5 个文件）；AI 3 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-taunt.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-4b.ts`×6、`checks/repo/_skill-polarity-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [毌丘俭攻略（征荣/鸿举/清侧）（站点：三国杀移动版官网攻略中心）](https://www.sanguosha.cn/pc/guide-info-120.html)
- [2] [三国杀:毌丘俭 武将词条（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E6%AF%8C%E4%B8%98%E4%BF%AD)

### 征荣

- 使用伤害牌指定目标后，可将其中一名手牌数不小于你的目标角色的一张牌置于武将牌上称为“荣”；优先拿手牌多的敌方核心，攒“荣”为觉醒做准备。（来源：[1]）
- 觉醒前靠征荣边输出边拆迁，平稳攒满3个“荣”；觉醒后清侧拆牌配合征荣迅速拉大牌差，注意自身容易被集火。（来源：[2]）

### 鸿举

- 觉醒技，准备阶段若“荣”≥3且场上有角色已死亡，摸等同“荣”数张牌，可用若干张手牌替换等量“荣”，减1点体力上限并获得清侧。（来源：[1]）

### 其他要点

- 清侧：出牌阶段移去一张“荣”，然后弃置场上一张牌；优先拆敌方装备区牌与判定区延时锦囊，觉醒前注意不要拉太多仇恨被集火。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（毌丘俭）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 征荣**（毌丘俭）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 鸿举**（毌丘俭）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guanqiujian
```
