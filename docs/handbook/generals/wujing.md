---
schema: 3
id: wujing
name: 吴景
status: auto-draft
sourceHash: ae849417a866553a11eb5ed6a7cea36119e04bbbda6a5335aa0e5c124f8434fd
guideCovers: ["转化优先级·流兵"]
---

# 吴景（wujing）

## 形态详情

- 技能组：吴景（wujing）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：9（无检查引用：流兵）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`ae849417a866`

- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：合击（`wujing_heji`）、流兵（`wujing_liubing`）
- 审校状态：auto-draft

## 技能组与差异

### 合击（wujing_heji）

- 吴景（wujing） · `wujing_heji`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当一名角色对其他角色使用仅指定一个目标的【决斗】或红色【杀】结算结束后，你可以对该目标角色使用一张无距离与次数限制的【杀】或【决斗】，然后若你使用的牌不为转化牌，你随机获得一张红色牌。
  - 引用：实现 10 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/game-actions/skill-hooks.ts`×2 等 7 个文件）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-offense-10.ts`×3、`checks/engine/_checks-skills-2.ts`×2）；登记：否
- 文本一致性：一致

### 流兵（wujing_liubing）

- 吴景（wujing） · `wujing_liubing`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，①当你于出牌阶段内使用第一张非虚拟【杀】时，此牌的花色视为♦；②当其他角色于其出牌阶段内使用非转化的黑色【杀】结算结束后，若此牌未造成过伤害，你获得之。
  - 引用：实现 3 处（`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/game-actions/card-play.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 2 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [吴景合击流兵实战攻略（站点：网易新闻）](https://www.163.com/dy/article/KIRVJIE70546I6UX.html)
- [2] [吴景技能条目与流兵回收（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?filter=reply&mobile=no&mod=viewthread&orderby=views&tid=1614923)
- [3] [吴景合击与流兵条目（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E5%90%B4%E6%99%AF)

### 合击

- 合击追刀不限距离、不限次数，队友单目标压血后接刀；用实体牌触发合击还能随机摸红牌，红牌流兵开局可借 ♦ 花色配合防具与技能。（来源：[1]）
- 出牌阶段第一张非虚拟杀视 ♦，可借花色满足防具、技能判定；实体红牌合击的摸牌收益优先留给手牌劣势回合。（来源：[2]）
- 合击接刀对象是同一名被单目标决斗/红杀指定的角色；多人目标的杀不在合击范围内，追刀前先看目标人数。（来源：[3]）

### 流兵

- **转化优先级**：流兵②只收非转化的黑色实体杀；转化、虚拟杀（如他人技能结算出的黑杀）不进入流兵回收，别把收益预期压在技能转化杀上。（来源：[1]）
- 流兵②回收的是被闪掉、未造成伤害的实体黑杀；决斗、红杀和虚拟转化杀不回收，等队友黑杀打空后再接刀或留牌过牌。（来源：[2]）
- 流兵②回收黑杀发生在出牌阶段结算结束后，属于他人回合内收益；拿到的黑杀可留到自己回合配合第一张 ♦ 杀打出。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（吴景）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 合击**（吴景）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 合击**（吴景）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 合击**（吴景）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 流兵**（吴景）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 流兵**（吴景）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 流兵**（吴景）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wujing
```
