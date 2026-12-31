---
schema: 3
id: caochong_jie
name: 界曹冲
status: auto-draft
sourceHash: f4263c766e7c33c59aea03d91fb119ba5d55018a2edf57c18e232ddfc6d037ad
guideCovers: ["卖血安全线·称象","代价取舍·仁心"]
---

# 界曹冲（caochong_jie）

## 形态详情

- 技能组：界曹冲（caochong_jie）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：10 条操作逻辑
- 本文件源哈希：`f4263c766e7c`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：称象（`caochong_chengxiang`）、仁心（`caochong_renxin`）
- 审校状态：auto-draft

## 技能组与差异

### 称象（caochong_chengxiang）

- 界曹冲（caochong_jie） · `caochong_chengxiang`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到1点伤害后，你可以亮出牌堆顶的四张牌，获得其中任意张点数之和不大于13的牌。若你以此法获得的牌点数之和为13，你下一次发动此技能亮出的牌数+1。
  - 引用：实现 6 处（`src/engine/game-actions/caochong-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/options.ts`×1 等 5 个文件）；AI 3 处（`src/engine/ai-damage.ts`×2、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-spec-optional-34.ts`×2、`checks/engine/_checks-brawl-defense-2.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 仁心（caochong_renxin）

- 界曹冲（caochong_jie） · `caochong_renxin`（被动技（passive）；濒死时（on_dying））
  - 权威描述：当其他角色进入濒死状态时，你可以翻面并弃置一张装备牌，令其将体力回复至1点。
  - 引用：实现 8 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/caochong-skills.ts`×2、`src/engine/game-actions/brawl-passive-new-skills.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-defense-2.ts`×2、`checks/engine/_checks-core.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【界曹冲武将攻略】算术神童（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1377813-1-1.html)
- [2] [【武将攻略】算术神童：界曹冲（站点：TapTap）](https://www.taptap.cn/moment/589631951812431704)

### 称象

- 当你受到1点伤害后，亮出牌堆顶4张牌，获得其中任意张点数之和不超过13的牌；若获得的牌点数和恰好为13，下一次发动称象多亮1张（不可叠加，最多5张，标记不会因铁骑、义绝等失效）。（来源：[1]）
- 称象按伤害点数结算：被酒杀或多点伤害可以发动两次；优先拿【桃】【酒】【防具】等保命牌，同时尽量凑到13点刷新下次多亮1张的标记。（来源：[1]）
- **卖血安全线**：3点体力且无防御技能，至少留一张【桃】或防具再考虑吃伤害；被酒杀集火时先保命，不要为了称象强行卖血；自己已1血时尽量不主动接伤害。（来源：[1]）
- 称象拿牌是明置牌堆顶并选牌，信息公开；如果4张牌里没有想要的牌，可以不拿或只拿低点数牌，不必强行凑13。（来源：[2]）

### 仁心

- 当一名其他角色进入濒死状态时，可以弃置一张装备牌（手牌或装备区均可）并翻面，令其回复至1点体力；无次数限制，但不能对自己发动。（来源：[1]）
- 仁心结算在求桃之前，可救酒杀或多点伤害导致的濒死；优先救核心输出或能立即行动翻盘的队友，敌人濒死绝不发动。（来源：[1]）
- 仁心的代价是翻面跳过下个回合并消耗装备：自己下回合有关键行动、或队友有桃能自救时不要盲目发动；手牌里的装备牌要留作仁心储备，别全部拿去输出。（来源：[1]）
- 仁心弃置的装备牌可以来自手牌或装备区；装备区只有关键防具时，优先弃手牌里多余的装备，保留防具撑回合外防御。（来源：[2]）
- 仁心发动在进入濒死状态时：先结算【仁心】等进入濒死技能，再进入求桃；与队友的保命技能冲突时按座次顺序结算，救关键队友要尽早决定。（来源：[2]）
- 若1血队友被酒杀，仁心直接将其回复至1点体力即可抵消这次致命伤害，比等求桃更稳；但自己翻面后会被集火，发动前确认队友能接住后续。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界曹冲）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 称象**（界曹冲）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **留牌 · 称象**（界曹冲）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 仁心**（界曹冲）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 仁心**（界曹冲）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 仁心**（界曹冲）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **回复 · 仁心**（界曹冲）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caochong_jie
```
