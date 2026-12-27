---
schema: 3
id: zhoubuyi
name: 周不疑
status: auto-draft
sourceHash: 113b5fab8cf22ddc02deed8551ea1d8782a3d7a3cbfef4214ce9190c89f1d7c1
---

# 周不疑（zhoubuyi）

## 形态详情

- 技能组：周不疑（zhoubuyi）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`113b5fab8cf2`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 周不疑（zhoubuyi） | 3 / male / wei | `brawl` | 防御 / 肉盾 | 十计、四论 | auto-draft |

### 周不疑（zhoubuyi）

- 定位：防御 / 肉盾
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：十计（`zhoubuyi_shiji`）、四论（`zhoubuyi_silun`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhoubuyi.json`。

## 技能组与差异

### 十计（zhoubuyi_shiji）

- 周不疑（zhoubuyi） · `zhoubuyi_shiji`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：一名角色的结束阶段，若其本回合未造成过伤害，你可以声明一种普通锦囊牌的牌名（没有目标角色与默认目标为自己的牌除外，每种牌名每轮限一次），然后其可以将一张牌当你声明的牌使用（其不能指定自己为目标）。
  - 引用：实现 7 处（`src/engine/game-actions/skill-asks-branches.ts`×4、`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/activation-preselect.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-skills-22.ts`×4、`checks/engine/_checks-skills-4.ts`×3、`checks/engine/_checks-spec-optional-25.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

### 四论（zhoubuyi_silun）

- 周不疑（zhoubuyi） · `zhoubuyi_silun`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，或当你受到伤害后，你可以摸四张牌，然后依次重复以下操作四次：将一张牌置于场上、牌堆顶或牌堆底（装备区里牌数因此变化的角色复原其武将牌）。
  - 引用：实现 9 处（`src/engine/game-actions/damage-triggers.ts`×3、`src/engine/game-actions/skill-asks-branches.ts`×2、`src/engine/game-actions/skill-hooks.ts`×2 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_legal-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [周不疑攻略：抽签第一操作将——文论四首 攻城十计（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&ordertype=1&tid=1359215)
- [2] [三国杀军八梯度表武将评析：周不疑（站点：哔哩哔哩）](https://www.bilibili.com/opus/905487876078174208)
- [3] [新三国杀单挑专栏：幼有异才 周不疑（站点：哔哩哔哩）](https://www.bilibili.com/opus/846258602029088848)

### 四论

- **卖血安全线**：四论以卖血为核心但准备阶段可主动发动，不怕兵乐；3血将，不要为摸四张牌硬吃无必要的伤害，回合外残血时优先留防御牌而非主动卖血。（来源：[1]）
- **补牌分配**：摸四张后可控顶控底，留装备牌反复上下装备滚装备差；摸到的牌优先补自己防御，关键装备藏手里不急于挂出，降低被拆牌概率。（来源：[1]）
- 四论准备阶段时机在判定前，基本免疫兵乐闪电，可稳定控下家判定；白银狮子是神牌，受伤→装备狮子→控顶狮子→控顶两张牌循环，附带纯牌差与控顶收益。（来源：[3]）

### 十计配合队友或自己使用

- 被乐、被卡距离打不出伤害的回合收益最大；对方回合也可发动，骗其操作失误打出负收益；无懈可击、无中生有、五谷丰登、桃园结义不能作为声明牌。（来源：[1]）

### 四论弹性好、能滚装备差

- 一次四论可滚起1-2张装备差；被乐后队友也能通过十计补救，卡距离时可转化出拆桥下对方+1马。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（周不疑）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 十计**（周不疑）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 十计**（周不疑）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 四论**（周不疑）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhoubuyi
```
