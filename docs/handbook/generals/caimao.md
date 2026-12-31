---
schema: 3
id: caimao
name: 蔡瑁
status: auto-draft
sourceHash: be2e0cf18195334c1f6d3174c205bc073f27493495633658d191673345e229b2
guideCovers: ["发动时机·佐练","卖血安全线·精舟"]
---

# 蔡瑁（caimao）

## 形态详情

- 技能组：蔡瑁（caimao）
- 定位：直伤 / 属性传导
- 合并形态数：1
- 审校优先级：8
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`be2e0cf18195`

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：佐练（`caimao_zuolian`）、精舟（`caimao_jingzhou`）
- 审校状态：auto-draft

## 技能组与差异

### 佐练（caimao_zuolian）

- 蔡瑁（caimao） · `caimao_zuolian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令至多体力值数名有手牌的角色各随机展示一张手牌，然后你可以用牌堆或弃牌堆中的火【杀】随机交换这些牌（若牌堆或弃牌堆中没有火【杀】，则改为用雷【杀】随机交换）。
  - 引用：实现 3 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/skill-state.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1）；登记：否
- 文本一致性：一致

### 精舟（caimao_jingzhou）

- 蔡瑁（caimao） · `caimao_jingzhou`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害时，你可以选择至多体力值数名角色，若这些角色已横置，则其重置，否则其横置。
  - 引用：实现 4 处（`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-offense-87.ts`×4、`checks/engine/_checks-spec-optional-10.ts`×2、`checks/engine/_checks-otherwise.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【蔡瑁武将攻略】新型自爆卡车（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?filter=reply&mod=viewthread&orderby=views&tid=1342806)
- [2] [三国杀OL互通版：蔡瑁自爆卡车玩法解析（站点：新浪财经）](https://finance.sina.com.cn/tech/roll/2025-09-08/doc-infpuftn6230449.shtml)

### 佐练

- 佐练出牌阶段限一次：选择至多体力值数名有手牌的角色（可选自己），各随机展示一张手牌，再用牌堆或弃牌堆中的火【杀】交换这些牌；检索优先火【杀】、其次雷【杀】，优先弃牌堆、其次牌堆；两边都没有属性杀时只展示手牌、目标不失去牌。（来源：[1]）
- 对自己发动佐练前先把关键牌用掉，避免被随机换走；优先给队友递属性杀，配合有火/雷属性伤害的队友集火同一目标。（来源：[1]）
- 佐练是交换而非弃置展示牌，不触发他人受伤、弃牌类技能；交换会改变牌堆/弃牌堆的牌型分布，配合控顶型武将时留意牌堆顶被替换。（来源：[1]）
- 精舟需要血量支持，回合外留好【杀】【闪】无懈可击等防御牌；不要为了连人主动卖血到残血，被压血线后佐练目标数和精舟目标数都会下降。（来源：[1]）
- 佐练只能换取牌堆或弃牌堆中的火【杀】/雷【杀】，应变牌堆中的冰【杀】不在检索范围内；展示的手牌全场可见，选目标时兼顾队友拿属性杀与干扰敌方手牌。（来源：[2]）

### 精舟

- 精舟在受到伤害时触发（区别于造成伤害时、受伤后）：选择至多体力值数名角色，未横置者横置、已横置者重置；目标数按受伤前体力值算，保持高血线才能连更多人。（来源：[1]）

### 其他要点

- 配合属性杀队友把自己与多名敌人连上铁索传导伤害；伤害传导开始后再连上的角色不会被传导，不要在传导中途补连。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（蔡瑁）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 佐练**（蔡瑁）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 佐练**（蔡瑁）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 精舟**（蔡瑁）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **联动 · 精舟**（蔡瑁）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caimao
```
