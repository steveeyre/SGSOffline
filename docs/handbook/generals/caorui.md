---
schema: 3
id: caorui
name: 界曹叡
status: auto-draft
sourceHash: 175074a11a49d068bf21cc05250a1a590028f2e578512fe417ba26cfa60e9299
guideCovers: ["卖血安全线","补牌分配·恢拓","给牌目标·明鉴","发动时机·明鉴","卖血安全线·兴衰","使用时机·兴衰"]
---

# 界曹叡（caorui）

## 形态详情

- 技能组：界曹叡（caorui）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：19（变体（界）；主公技模式差异）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`175074a11a49`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：卖血、辅助/受伤补牌、防御/肉盾
- 技能：恢拓（`caorui_huituo`）、明鉴（`caorui_mingjian`）、兴衰（`caorui_xingshuai`）
- 审校状态：auto-draft

## 技能组与差异

### 恢拓（caorui_huituo）

- 界曹叡（caorui） · `caorui_huituo`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可以令一名角色进行一次判定，若结果为：红色，其回复1点体力；黑色，其摸X张牌（X为此伤害的伤害值）。
  - 引用：实现 10 处（`src/engine/game-actions/caorui-skills.ts`×4、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 4 处（`src/engine/ai-respond-targets.ts`×2、`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-4b.ts`×3、`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-spec-optional-7.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

### 明鉴（caorui_mingjian）

- 界曹叡（caorui） · `caorui_mingjian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将所有手牌交给一名其他角色，该角色于其下个回合内：手牌上限+1、出牌阶段内使用【杀】的次数上限+1、第一次造成伤害后你可以发动一次“恢拓”。
  - 引用：实现 8 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/general-meta.ts`×3、`src/modes/FightTheLandlord/landlord-draft.ts`×1）；AI 7 处（`src/engine/ai-play-skill-offers.ts`×4、`src/engine/ai-respond-targets.ts`×1、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 5 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-brawl-offense-44.ts`×1、`checks/engine/_checks-skills-4b.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 兴衰（caorui_xingshuai）

- 界曹叡（caorui） · `caorui_xingshuai`（限定技（limited）；濒死时（on_dying）；主公技）
  - 权威描述：主公技，限定技，当你进入濒死状态时，你可以令其他魏势力角色选择是否令你回复1点体力，选择是的角色于此次濒死结算结束后受到1点无伤害来源的伤害。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/lord-more-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-brawl-state.ts`×6、`checks/engine/_checks-brawl-offense-61.ts`×4）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [一将突破收官之作 - 曹叡（三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mobile=no&mod=viewthread&tid=1443548)
- [2] [曹叡技能解析与玩法（特玩网）](http://m.te5.com/yxtj/wytj/681704.html)

### 恢拓

- 受伤后令一名角色判定，红色回复1点体力（无论本次受几点伤害都只回1），黑色摸X张（X为本次伤害值）。自己残血优先给自己，核心队友濒危可给队友；带加伤武将克制此技能，装白银狮子可减少多点伤害压力。（来源：[1]）
- **卖血安全线**：3血但有恢拓防御，可适度卖血给团队补牌/回复，但怕加伤一刀打残；明鉴后自己空手牌，回合外不要站进多人集火位。（来源：[1]）

### 明鉴

- 出牌阶段限一次，把全部手牌交给一名队友，其下回合手牌上限+1、出杀次数+1，界曹叡还能在其首次造成伤害后发动一次恢拓。尽量在队友出牌前给，优先交给多刀、加伤或用牌效率高的核心；给牌辅助可以先把自己能用的锦囊装备用掉，但别把队友能开的关键锦囊先浪费掉。（来源：[1]）
- 明鉴目标要避开负面牌：手里有古锭刀等会坑队友的牌时，先自己处理掉再考虑明鉴；状态极差、手牌上限高的队友也可给，但优先把牌交给能立刻转化为输出的核心。（来源：[1]）
- 明鉴配多刀/加伤/刷牌/过牌类队友收益最高；被明鉴者下回合手牌上限+1，不要给手牌溢出仍弃牌的队友。（来源：[2]）
- 知道被明鉴者下回合会爆发时，可提前留桃/防御给曹叡自己。（来源：[2]）

### 兴衰

- 主公技、限定技，濒死时可令其他魏势力角色依次选择是否令你回复1点体力，选择者在此次濒死结算后受到1点无来源伤害；可配合郭嘉、荀彧等卖血魏将，但司马懿、夏侯惇因无来源/无目标难以触发；无主公位模式不生效。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界曹叡）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **风险**（界曹叡）：卖血标签：确认这一下不会直接进入对手斩杀线；有桃/救兵时再考虑吃伤害换收益。
- **时机 · 恢拓**（界曹叡）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **结算 · 恢拓**（界曹叡）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 恢拓**（界曹叡）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 恢拓**（界曹叡）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 明鉴**（界曹叡）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 明鉴**（界曹叡）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 明鉴**（界曹叡）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 兴衰**（界曹叡）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 兴衰**（界曹叡）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 兴衰**（界曹叡）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **回复 · 兴衰**（界曹叡）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **模式 · 兴衰**（界曹叡）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caorui
```
