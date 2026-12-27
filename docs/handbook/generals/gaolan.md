---
schema: 3
id: gaolan
name: 高览
status: auto-draft
sourceHash: 001a61174f1143b45b2ecdce47dffd28eeb1599445c1b2b253c6394ead350172
---

# 高览（gaolan）

## 形态详情

- 技能组：高览（gaolan）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`001a61174f11`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 高览（gaolan） | 4 / male / wei | `brawl` | 菜刀 / 多刀 | 峻攻、等力 | auto-draft |

### 高览（gaolan）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：峻攻（`gaolan_jungong`）、等力（`gaolan_dengli`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/gaolan.json`。

## 技能组与差异

### 峻攻（gaolan_jungong）

- 高览（gaolan） · `gaolan_jungong`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以弃置X张牌或者失去X点体力，视为使用一张无距离次数限制的【杀】（X为你本阶段此前发动过此技能的次数+1），然后当此【杀】造成伤害后，此技能失效直至本回合结束。
  - 引用：实现 8 处（`src/engine/game-actions/skill-resolve.ts`×3、`src/engine/general-meta.ts`×2、`src/engine/game-actions/responses/slash.ts`×1 等 5 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-skills-2b.ts`×6、`checks/engine/_checks-spec-optional-50.ts`×1、`checks/engine/_legal-check.ts`×1 等 4 个文件）；登记：是
- 文本一致性：一致

### 等力（gaolan_dengli）

- 高览（gaolan） · `gaolan_dengli`（被动技（passive）；on_used_as_target）
  - 权威描述：当你使用【杀】指定一名角色为目标时，或当你成为其他角色使用【杀】的目标时，若你与其体力值相等，你可以摸一张牌。
  - 引用：实现 7 处（`src/engine/game-actions/card-play.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/slash.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-2b.ts`×3）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [高览峻攻与等力武将攻略（站点：TapTap）](https://m.taptap.cn/moment/298835853453557903)
- [2] [高览技能介绍与玩法（站点：三国杀移动版官网）](https://www.sanguosha.cn/index.php/pc/hero-detail-426.html)

### 峻攻代价随次数递增

- 第一次代价 1 张牌或 1 点体力，之后每次+1；一般优先弃牌，流失体力超过一点太伤，血线低时不选失血。（来源：[1]）

### 峻攻

- 峻攻出的是无距离、无次数限制的虚拟杀，不怕+1马与仁王盾；虚拟杀实体牌不在弃牌堆，曹操等技能拿不到这张牌。（来源：[1]）
- 峻攻按局势调整自身与目标血量，便于自己进攻并触发等力；关键时刻再打爆发奠定局势，不要前期把牌和血线都耗空。（来源：[2]）

### 卖血安全线

- 峻攻一旦造成伤害，本回合此技能失效，不要再堆代价追刀；低血线统一走弃牌选项，不要连续失血把自己崩残。（来源：[1]）

### 转化优先级

- 弃牌优先用无用小点牌与废装备，保留杀、闪、桃、酒；可借峻攻调整体力，凑到与目标体力相等触发等力过牌。（来源：[1]）

### 等力

- 等力摸到的牌优先补杀与防御；对面是赵云、邓艾等能偷牌的将时，满足条件也可放弃发动，清空手牌避免被偷。（来源：[1]）
- 等力在自己出杀指定目标、或成为杀目标时双方体力相等均可摸牌，进可攻退可守，残局残血时一次等力补牌常有奇效。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（高览）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 峻攻**（高览）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 峻攻**（高览）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 峻攻**（高览）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 峻攻**（高览）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 等力**（高览）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=gaolan
```
