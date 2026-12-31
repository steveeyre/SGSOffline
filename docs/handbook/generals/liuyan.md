---
schema: 3
id: liuyan
name: 刘焉
status: auto-draft
sourceHash: 2a8f6ff66d3d51bc9c8f16c492459399030b707175dff65db2c913eaf51cc11c
guideCovers: ["补牌分配·图射","发动时机·立牧","给牌目标·通绝","发动时机·通绝"]
---

# 刘焉（liuyan）

## 形态详情

- 技能组：刘焉（liuyan）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：14（主公技模式差异）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：9 条操作逻辑
- 本文件源哈希：`2a8f6ff66d3d`

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：图射（`liuyan_tuyi`）、立牧（`liuyan_limu`）、通绝（`liuyan_tongjue`）
- 审校状态：auto-draft

## 技能组与差异

### 图射（liuyan_tuyi）

- 刘焉（liuyan） · `liuyan_tuyi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用非装备牌指定目标后，若你没有基本牌，你可以摸X张牌（X为此牌目标数）。
  - 引用：实现 5 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks.ts`×1 等 4 个文件）；AI 2 处（`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/repo/_media-check.ts`×2、`checks/engine/_checks-brawl-offense-6.ts`×1、`checks/engine/_checks-skills-2.ts`×1）；登记：否
- 文本一致性：一致

### 立牧（liuyan_limu）

- 刘焉（liuyan） · `liuyan_limu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：①出牌阶段，你可以将一张♦牌当【乐不思蜀】对自己使用，并回复1点体力；②若你的判定区里有牌，你对你攻击范围内的其他角色使用牌无距离和次数限制。
  - 引用：实现 5 处（`src/engine/game-actions/skill-resolve.ts`×3、`src/engine/game-actions/base.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_legal-check.ts`×2、`checks/repo/_selectors-check.ts`×1）；登记：是
- 文本一致性：一致

### 通绝（liuyan_tongjue）

- 刘焉（liuyan） · `liuyan_tongjue`（主动技（active）；出牌阶段（主动）（active）；主公技）
  - 权威描述：主公技，出牌阶段限一次，你可以将若干张手牌交给等量的其他群势力角色各一张，若如此做，于此回合内不能选择这些角色为你使用牌的目标。
  - 引用：实现 1 处（`src/engine/game-actions/zhugeguo-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-state.ts`×5、`checks/engine/_checks-ai-b.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【刘焉武将攻略】“焉”瘾犯了怎么办？（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1357935-1-1.html)
- [2] [刘焉攻略：别止息我带你玩（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/guide-info-154.html)
- [3] [三国杀：刘焉 图射、立牧、通绝规则集描述（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E5%88%98%E7%84%89)

### 图射

- 使用非装备牌指定目标后，若你没有基本牌，可以摸X张牌（X为此牌目标数）；闪、无懈不指定目标，使用装备牌都不触发图射。（来源：[1]）
- **补牌分配**：手牌里不留基本牌（杀、桃、酒、闪）才能稳定摸牌；摸到的牌先留防御再开AOE；回合外出桃等符合条件也能触发。（来源：[1]）
- 图射摸牌量等于牌的目标数：五谷丰登、万箭齐发、南蛮入侵等多目标锦囊摸牌最多；单体基本牌、单体锦囊只摸一张。（来源：[2]）

### 立牧

- 出牌阶段将一张方块牌当【乐不思蜀】对自己使用并回复1点体力；判定区有牌时，你对攻击范围内的其他角色使用牌无距离和次数限制。（来源：[1]）
- **发动时机**：出牌阶段先立牧贴自己乐，再开AOE、出杀；方块牌优先留作立牧素材；判定区有牌后出杀无次数限制，但顺手牵羊、兵粮寸断仍受距离限制。（来源：[1]）
- 立牧的方块牌可以是手牌也可以是装备；贴乐后判定区有牌是无距离、无次数限制的前提，乐被顺手拆掉后增益随之消失。（来源：[2]）

### 通绝

- **给牌目标**：只交给群势力队友，一名角色至多收一张；被给出的队友本回合不能成为你自己牌的目标，别把要输出的队友给出去。（来源：[1]）
- **发动时机**：出牌阶段先通绝分配牌，再安排自己的输出牌；分配后留足自己回合外手牌。（来源：[1]）
- 通绝为群势力主公技，交牌数量与获得牌的群角色数量相等；给牌后这些角色本回合被自己的牌锁定为不可选目标，输出前先核对名单。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘焉）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 图射**（刘焉）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 立牧**（刘焉）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 立牧**（刘焉）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **目标 · 立牧**（刘焉）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **回复 · 立牧**（刘焉）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 通绝**（刘焉）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 通绝**（刘焉）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **模式 · 通绝**（刘焉）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liuyan
```
