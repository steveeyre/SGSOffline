---
schema: 3
id: chenqun
name: 界陈群
status: auto-draft
sourceHash: a2eefbc9bd164acbf2463a53de943cf419e7f6a40c9c38c9c01420bc0c7ab73a
guideCovers: ["使用时机·品第","发动时机·品第","补牌分配·法恩"]
---

# 界陈群（chenqun）

## 形态详情

- 技能组：界陈群（chenqun）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：13（变体（界）；长文本技能：品第）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`a2eefbc9bd16`
- 同族其他技能组（技能组不同，不合并）：[势陈群（chenqun_shi）](../generals/chenqun_shi.md)、[SP陈群（chenqun_sp）](../generals/chenqun_sp.md)、[族陈群（chenqun_zu）](../generals/chenqun_zu.md)

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：牌差/爆发式牌差
- 技能：品第（`chenqun_pindi`）、法恩（`chenqun_faen`）
- 审校状态：auto-draft

## 技能组与差异

### 品第（chenqun_pindi）

- 界陈群（chenqun） · `chenqun_pindi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以弃置一张牌并选择一名角色（每种类别的牌每回合限一次，每名角色每阶段限一次），令其摸X张牌或令其弃置X张牌（X为本回合此技能发动次数）。若其已受伤且你未横置/已横置，你横置/重置武将牌。
  - 引用：实现 3 处（`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/game-actions/skill-use.ts`×1、`src/engine/skill-max-uses.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-4b.ts`×4、`checks/engine/_checks-skills-4.ts`×1、`checks/repo/_selectors-check.ts`×1）；登记：否
- 文本一致性：一致

### 法恩（chenqun_faen）

- 界陈群（chenqun） · `chenqun_faen`（被动技（passive）；on_hp_changed）
  - 权威描述：当一名角色翻面或横置后，你可以令其摸一张牌
  - 引用：实现 9 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/game-actions/respond-tail.ts`×2 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-brawl-state.ts`×3、`checks/engine/_checks-ai-b.ts`×2、`checks/engine/_checks-brawl-defs.ts`×2 等 5 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界陈群技能解析与玩法（三国杀十周年）](https://www.sanguosha.com/news/20230221_8582_2313)
- [2] [新武将陈群评测（搜狐）](https://www.sohu.com/a/230342552_119742)

### 品第

- 品第类型规划：每种类别的牌每回合限一次、每名角色每阶段限一次，X为本回合发动次数（第1次1、第2次2、第3次3）。出牌前先保留基本/锦囊/装备三类各至少1张可弃牌，别先把某一类牌用光导致少发动一次；通常用多余装备/低价值牌先发动。（来源：[1]）
- 品第目标分配：因为每个目标只能被选一次，第一次X=1可拆敌方1牌或给次要队友摸1；第二次X=2给核心或拆关键目标；第三次X=3留给最需要补牌的核心队友摸3，或手牌多的关键敌人弃3（注意对方手牌溢出/被弃光时收益下降）。（来源：[1]）
- 品第可自选摸牌或弃牌：队友缺牌/残血优先令其摸X；敌方关键装备/手牌多时令其弃X；目标是已受伤角色时，自己横置（未横置）或重置（已横置），需要联动法恩/调整连环时利用这一点，但别在敌方属性伤害多时把自己横置送连带。（来源：[1]）
- **牌序**：先想好三次品第要弃的三类牌，再决定锦囊/装备的使用顺序；关键防御牌不要为了凑类型随便弃掉。（来源：[1]）
- 品第兼具补牌与拆牌：对队友用摸牌，对敌人用弃牌；不能对同一目标重复发动，按X从小到大规划目标。（来源：[2]）
- 首轮手牌尽量保证三种类型都有，第一轮最容易打满三次品第。（来源：[2]）

### 法恩

- 当一名角色翻面或横置后，可令其摸1；和品第横置自己、曹仁/曹丕/庞统等翻面横置队友有配合，能多补1张。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界陈群）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 品第**（界陈群）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 品第**（界陈群）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 品第**（界陈群）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **联动 · 品第**（界陈群）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **时机 · 法恩**（界陈群）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 法恩**（界陈群）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **联动 · 法恩**（界陈群）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chenqun
```
