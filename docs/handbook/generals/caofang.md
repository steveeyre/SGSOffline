---
schema: 3
id: caofang
name: 曹芳
status: auto-draft
sourceHash: f0182952ab9a50c6449217a077454076b56c3252e00c2638e7212343c5452512
guideCovers: ["定位与运行逻辑","发动时机·诏图","转化优先级·惊惧","发动时机·惊惧","发动时机·危坠"]
---

# 曹芳（caofang）

## 形态详情

- 技能组：曹芳（caofang）
- 定位：控制 / 特殊控制
- 合并形态数：1
- 审校优先级：14（主公技模式差异）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`f0182952ab9a`

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：诏图（`caofang_zhaotu`）、惊惧（`caofang_jingju`）、危坠（`caofang_weizhui`）
- 审校状态：auto-draft

## 技能组与差异

### 诏图（caofang_zhaotu）

- 曹芳（caofang） · `caofang_zhaotu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每轮限一次，你可以将一张红色非锦囊牌当【乐不思蜀】使用，此回合结束后，目标执行一个手牌上限-2的额外回合。
  - 引用：实现 1 处（`src/engine/game-actions/zhangren-caofang-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-47.ts`×2、`checks/engine/_checks-zhangfei-sp.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 惊惧（caofang_jingju）

- 曹芳（caofang） · `caofang_jingju`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将其他角色判定区里的一张牌移至你的判定区里，视为你使用一张基本牌。
  - 引用：实现 9 处（`src/engine/ai-respond/dodge-or-aoe.ts`×4、`src/engine/game-actions/caofang-jingju-response.ts`×1、`src/engine/game-actions/dodge-response.ts`×1 等 6 个文件）；AI 8 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/ai-respond-helpers.ts`×3、`src/engine/local-ai.ts`×1）；检查 13 处（`checks/engine/_checks-brawl-offense-60.ts`×9、`checks/engine/_checks-brawl-offense-47.ts`×2、`checks/engine/_checks-zhangfei-sp.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 危坠（caofang_weizhui）

- 曹芳（caofang） · `caofang_weizhui`（主动技（active）；出牌阶段（主动）（active）；主公技）
  - 权威描述：主公技，其他魏势力角色结束阶段，其可以将一张黑色手牌当【过河拆桥】对你使用。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/zhangren-caofang-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-offense-61.ts`×4、`checks/engine/_checks-zhangfei-sp.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【江山如故—合】合曹芳：蓄谋武将的克星（站点：哔哩哔哩）](https://www.bilibili.com/read/cv32077125/?opus_fallback=1)
- [2] [0127江山如故合包新武将制图速递·曹芳（站点：哔哩哔哩）](https://www.bilibili.com/read/cv30194824/?opus_fallback=1)

### 诏图

- **核心循环**：诏图贴乐压低目标手牌上限，惊惧把判定区牌移到自己身上转化为基本牌续上回合输出与回合外防御，危坠让魏势力角色帮自己拆延时锦囊；曹芳自身无强爆发，靠控制与过牌拉扯节奏。（来源：[1]）
- 诏图每轮限一次：将一张红色非锦囊牌当【乐不思蜀】使用，此回合结束后目标执行一个手牌上限-2的额外回合；优先贴给高手牌量、蓄爆中的敌人。（来源：[1]）
- 对能跳过弃牌阶段或自身高手牌上限的武将，诏图偏正面，不要乱贴；若回合内已对目标造成过伤害，其额外回合弃牌会更多。（来源：[1]）
- 诏图进可贴乐压人，退可配合惊惧转化基本牌；惊惧既能移队友的延时锦囊，也能抢对方判定区的蓄谋牌。（来源：[2]）

### 惊惧

- 可先给队友贴乐，再用惊惧把这张乐移到自己判定区，让队友吃到额外回合（手牌上限-2的负面仍在），适用于需要保队友爆发的局面。（来源：[1]）
- 需要使用基本牌（杀/闪/桃/酒）时，把其他角色判定区里的一张牌移至你的判定区，视为使用该基本牌；回合内找杀、酒，回合外找闪，也可把队友身上的兵乐挪到自己身上承接。（来源：[1]）
- 惊惧转化的素材是判定区的延时锦囊/蓄谋牌，不消耗自己手牌；敌方蓄谋牌多的阵容优先用惊惧拆掉其蓄谋牌。（来源：[1]）

### 危坠

- 危坠为主公技，无主公位模式不生效：其他魏势力角色结束阶段可将一张黑色手牌当【过河拆桥】对你使用——队友用来拆你身上的延时锦囊，敌方魏势力也可借此拆你手牌，残局注意防被反拆。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（曹芳）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 诏图**（曹芳）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 诏图**（曹芳）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 诏图**（曹芳）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **留牌 · 诏图**（曹芳）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 惊惧**（曹芳）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 惊惧**（曹芳）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **结算 · 惊惧**（曹芳）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 危坠**（曹芳）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **留牌 · 危坠**（曹芳）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **模式 · 危坠**（曹芳）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caofang
```
