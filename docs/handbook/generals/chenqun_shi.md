---
schema: 3
id: chenqun_shi
name: 势陈群
status: auto-draft
sourceHash: be4adb289d572cc1202198e3e48bb06833f19f9b41ab5127e71181319e27bf7b
guideCovers: ["补牌分配·定品","代价取舍·法恩","补牌分配·法恩"]
---

# 势陈群（chenqun_shi）

## 形态详情

- 技能组：势陈群（chenqun_shi）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：11（变体（势））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：9 条操作逻辑
- 本文件源哈希：`be4adb289d57`
- 同族其他技能组（技能组不同，不合并）：[界陈群（chenqun）](../generals/chenqun.md)、[SP陈群（chenqun_sp）](../generals/chenqun_sp.md)、[族陈群（chenqun_zu）](../generals/chenqun_zu.md)

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：势（未找到同名基武将，按独立卡处理）
- 技能：定品（`chenqun_shi_dingpin`）、法恩（`chenqun_shi_faen`）
- 审校状态：auto-draft

## 技能组与差异

### 定品（chenqun_shi_dingpin）

- 势陈群（chenqun_shi） · `chenqun_shi_dingpin`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每轮限一次，每回合结束时，你可以令本回合失去牌最多的一名角色摸两张牌。
  - 引用：实现 4 处（`src/engine/game-actions/sunquan-zhi-skills.ts`×3、`src/engine/game-actions/skill-core.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-23.ts`×4、`checks/engine/_checks-brawl-offense-32.ts`×2）；登记：否
- 文本一致性：一致

### 法恩（chenqun_shi_faen）

- 势陈群（chenqun_shi） · `chenqun_shi_faen`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合限两次，一名角色使用牌时，若上一张牌的使用者为你，你可以执行一项：【1】令其摸一张牌；【2】令其弃置一张牌。若如此做，本回合下一张牌被使用时，你令使用者额外执行另一项。
  - 引用：实现 4 处（`src/engine/game-actions/sunquan-zhi-skills.ts`×4）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-18.ts`×4、`checks/engine/_checks-spec-optional-29.ts`×2、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [自带原始味的武将——势陈群定品与法恩实测心得（站点：三国杀咸话）](https://xhgame.sanguosha.cn/newclub/detail.html?id=12953821)
- [2] [谁是最适合面杀的武将？势陈群法恩连锁解析（站点：网易订阅）](https://www.163.com/dy/article/L951TKV10546I6UX.html)

### 定品

- 定品每轮限一次：每回合结束时令本回合失去牌最多的一名角色摸两张；一般就是当前回合角色，自己回合出牌最多时也可给自己闭月补牌。（来源：[1]）
- 补牌优先给手牌最少、需要回合外防御的队友；人少局面（排位、单挑）下定品收益更明显，人多轮次长时一次补牌价值有限。（来源：[1]）
- 定品补的两张牌尽量转化为回合外能用的闪、无懈，既能提高生存，又能在回合外使用时再触发法恩连锁。（来源：[2]）

### 法恩

- 法恩每回合限两次：上一张牌的使用者是你时，下一名用牌角色可执行一项——摸一张或弃一张；本回合下一张牌被使用时，使用者额外执行另一项（摸与弃交替）。（来源：[1]）
- 回合外保留闪、无懈、桃：这些牌使用后仍能联动法恩；回合外打出的牌同样计入“上一张使用者”的连锁。（来源：[1]）
- 法恩的弃牌选项优先指向敌人冗余手牌；自己被选为弃牌方时，留下防御牌，先丢用不上的攻击牌或多余装备。（来源：[1]）
- 法恩连锁涉及三张牌：第一张使用者必须是你本人；第二张你自己用时可自己摸牌，第三张使用者（自己或他人）就要弃一张，反之亦然。（来源：[2]）

### 其他要点

- 把收益端给队友、损失端给敌人：下家是队友时可先触发自己弃牌，队友用牌时摸牌；下家是敌人时先让自己摸牌，敌人用牌时弃牌。（来源：[1]）
- 自己一人运作时约等于小制衡：控制得好净赚一张牌；队友接牌时把摸牌项留给队友，敌人接牌时把弃牌项压给敌人。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（势陈群）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 定品**（势陈群）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 定品**（势陈群）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 法恩**（势陈群）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 法恩**（势陈群）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 法恩**（势陈群）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chenqun_shi
```
