---
schema: 3
id: caopi_jie
name: 界曹丕
status: auto-draft
sourceHash: b2ca7c82a2e928cf74c65765b5b51f7b37de9671fc0bbb82f17e999d616c7d5a
guideCovers: ["卖血安全线·放逐","代价取舍·放逐","补牌分配·举才"]
---

# 界曹丕（caopi_jie）

## 形态详情

- 技能组：界曹丕（caopi_jie）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：15（变体（界）；主公技模式差异）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：12 条操作逻辑
- 本文件源哈希：`b2ca7c82a2e9`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：行殇（`caopi_jie_xingshang`）、放逐（`caopi_jie_fangzhu`）、举才（`caopi_jie_jucai`）
- 审校状态：auto-draft

## 技能组与差异

### 行殇（caopi_xingshang）

- 界曹丕（caopi_jie） · `caopi_jie_xingshang`（被动技（passive）；on_killed）
  - 权威描述：当其他角色死亡时，你可以选择一项：1.获得其所有牌；2.回复1点体力。
  - 引用：实现 4 处（`src/engine/game-actions/caomao-sp-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-37.ts`×2、`checks/engine/_checks-caomao-sp.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 放逐（caopi_fangzhu）

- 界曹丕（caopi_jie） · `caopi_jie_fangzhu`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可以令一名其他角色选择一项：1.摸X张牌并翻面；2.弃置X张牌并失去1点体力。（X为你已损失的体力值）
  - 引用：实现 15 处（`src/engine/game-actions/caomao-sp-skills.ts`×12、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-caomao-sp.ts`×4、`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_checks-spec-optional-6.ts`×2 等 5 个文件）；登记：否
- 文本一致性：一致

### 举才（caopi_jucai）

- 界曹丕（caopi_jie） · `caopi_jie_jucai`（被动技（passive）；摸牌阶段（on_draw_cards）；主公技）
  - 权威描述：主公技，其他魏势力角色跳过阶段或回合时，可以令你摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/lord-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-offense-61.ts`×2、`checks/engine/_checks-brawl-state.ts`×2、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [曹丕全模式攻略：界曹丕放逐与行殇（站点：三国杀移动版官网）](https://www.sanguosha.cn/guide-info-126.html)
- [2] [【核心团攻略】魏文帝曹丕：放逐控场与翻面机制（站点：三国杀官方社区）](https://club.sanguosha.com/young/thread-1442170-1-1.html)

### 行殇

- 其他角色死亡时，你选择获得其所有牌或回复1点体力；其手牌、装备多（尤其连弩、防具）就优先拿牌，自己已受伤且缺牌时可回血；判定区的牌不属于其牌，拿不到。（来源：[1]）
- 行殇在队友阵亡时也可发动：若队友带着关键装备/手牌倒下，拿牌延续战力；若自己残血且场上局势紧张，优先回1点体力保命。（来源：[2]）

### 放逐

- 放逐（仓库界曹丕文本）：当你受到伤害后，令一名其他角色选择一项：1.摸X张牌并翻面；2.弃置X张牌并失去1点体力（X为你已损失的体力值）。（来源：[1]）
- 放逐尽量对敌人使用，核心是控制而不是给队友补牌：优先选即将行动、回合内爆发强的敌方核心，让其翻面跳过下回合，或弃牌掉血。（来源：[1]）
- 选择目标时看其怕哪一项：残血、手牌少的核心选放逐更可能逼其掉血/弃牌；手牌多、回合内强的核心翻面收益最高；不怕弃牌的武将（如界黄盖、界孙尚香、凌统）控制效果会打折。（来源：[1]）
- **卖血安全线**：3点体力，不要为了放逐主动硬吃酒杀或集火；受伤后X=已损失体力，卖到2血时收益更高，但先确保手里有【桃】【闪】不会被秒。（来源：[1]）
- 队友已经处于翻面状态时，可以用放逐对其发动，让其选择摸X张牌并翻回正面；否则不要随便翻队友，除非其跳过一回合不影响大局。（来源：[1]）
- 放逐的翻面会让目标在其下个回合跳过所有阶段；被翻面的人再被翻一次会翻回正面，因此不要把放逐当补牌技乱丢给队友。（来源：[2]）
- 对敌人放逐不用怕给他摸牌：他正常回合也要摸两张，翻面让其整回合无法行动，通常收益远大于给的几张牌；尤其克制回合内爆发高的武将。（来源：[2]）
- 放逐选择即将行动的下家敌人，能立即打乱其节奏；对残血敌人则可用选项2的失去1点体力直接压到濒死（其可不选，但会弃X张牌）。（来源：[2]）

### 举才

- 界曹丕主公技【举才】（仓库文本）：其他魏势力角色跳过阶段或回合时，可以令你摸一张牌；仅主公位生效，多选魏势力队友，利用翻面、乐不思蜀、兵粮寸断等让其跳过来给你补牌。（来源：[2]）
- 举才摸到的牌归自己，优先留【闪】【桃】撑回合外防御；不要为了触发摸一张而让魏队友跳掉关键回合，顺手触发即可。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界曹丕）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 行殇**（界曹丕）：触发时机 on_killed：确认触发条件与是否值得发动，别错过响应窗口。
- **回复 · 行殇**（界曹丕）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 放逐**（界曹丕）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 放逐**（界曹丕）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 放逐**（界曹丕）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **代价 · 放逐**（界曹丕）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **时机 · 举才**（界曹丕）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **模式 · 举才**（界曹丕）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caopi_jie
```
