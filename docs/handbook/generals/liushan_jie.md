---
schema: 3
id: liushan_jie
name: 界刘禅
status: auto-draft
sourceHash: f2062e4b4bfc8f82fece4a0e04c785d57a206b7c076c2116545c513b15f6ed0e
guideCovers: ["定位与运行逻辑","代价取舍·享乐","代价取舍·放权"]
---

# 界刘禅（liushan_jie）

## 形态详情

- 技能组：界刘禅（liushan_jie）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：15（变体（界）；主公技模式差异）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`f2062e4b4bfc`

- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：防御/肉盾
- 技能：享乐（`liushan_jie_xiangle`）、放权（`liushan_jie_fangquan`）、若愚（`liushan_jie_ruoyu`）
- 审校状态：auto-draft

## 技能组与差异

### 享乐（liushan_xiangle）

- 界刘禅（liushan_jie） · `liushan_jie_xiangle`（锁定技（locked）；on_used_as_target）
  - 权威描述：锁定技，当你成为一名角色使用【杀】的目标后，该角色选择一项：1.弃置一张基本牌；2.令此【杀】对你无效。
  - 引用：实现 1 处（`src/engine/game-actions/card-play.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 放权（liushan_fangquan）

- 界刘禅（liushan_jie） · `liushan_jie_fangquan`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：出牌阶段开始前，你可以跳过出牌阶段，令你本回合的手牌上限等于体力上限。若如此做，本回合结束时，你可以弃置一张手牌，令一名其他角色执行一个额外的回合。
  - 引用：实现 6 处（`src/engine/game-actions/respond-target-pick.ts`×3、`src/engine/turn-end-phase.ts`×2、`src/engine/turn-action-phase.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-offense-25.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 若愚（liushan_ruoyu）

- 界刘禅（liushan_jie） · `liushan_jie_ruoyu`（awakened；回合开始时（on_turn_start）；主公技）
  - 权威描述：主公技，觉醒技，准备阶段，若你是体力值最小的角色，你加1点体力上限并回复1点体力，然后获得技能“激将”。
  - 引用：实现 2 处（`src/engine/game-actions/lord-more-skills.ts`×1、`src/engine/turn-start-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀:刘禅 武将词条（界刘禅·享乐/放权/若愚）（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E5%88%98%E7%A6%85)
- [2] [界刘禅武将解析（站点：三国杀移动版官网攻略中心）](https://www.sanguosha.cn/pc/guide-info-114.html)
- [3] [三国杀界·刘禅-技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.com/index.php/hero-detail-297.html)

### 享乐

- **核心循环**：跳过出牌阶段屯牌，回合结束弃一张手牌让核心队友执行额外回合；享乐逼杀你的人弃基本牌或让杀无效，若愚觉醒后获得激将，有蜀势力队友兜底出杀。（来源：[1]）
- 享乐代价取舍：成为【杀】目标后，使用者选择弃一张基本牌或此杀对你无效；基本牌少的菜刀武将很难强推你，享乐本身不耗你的手牌，回合外防御压力小，正常留闪桃即可。（来源：[1]）

### 放权

- 放权代价取舍：跳过出牌阶段后本回合手牌上限等于体力上限，残血时屯牌空间更大；回合结束弃的一张手牌优先弃冗余牌，放权目标选能打爆发的队友，别把额外回合给不动白。（来源：[1]）
- 放权跳过出牌阶段换来手牌上限等于体力上限：残血时手牌空间反而更大，适合先屯牌保核，再在回合结束把额外回合交给状态最好的队友。（来源：[2]）

### 若愚

- 若愚为主公技觉醒技：准备阶段若你是体力值最小的角色，加1点体力上限并回复1点体力，然后获得激将；非主公位不生效。（来源：[1]）
- 界刘禅定位为让队友获得额外行动的辅助将：想攻击你的敌人要付出弃基本牌的代价，做主公劣势回合可通过若愚回复状态并保证出杀能力。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界刘禅）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 享乐**（界刘禅）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 享乐**（界刘禅）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **边界 · 享乐**（界刘禅）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 放权**（界刘禅）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 放权**（界刘禅）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 放权**（界刘禅）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 若愚**（界刘禅）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 若愚**（界刘禅）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **模式 · 若愚**（界刘禅）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liushan_jie
```
