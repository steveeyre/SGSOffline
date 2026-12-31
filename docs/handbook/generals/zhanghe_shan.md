---
schema: 3
id: zhanghe_shan
name: 闪张郃
status: auto-draft
sourceHash: ed1da346360fb8b018803d0f729b5bdfbfb4ee66726d911215b90f94440d134f
guideCovers: ["使用时机·穷途","转化优先级·穷途","转化优先级·先著","发动时机·先著"]
---

# 闪张郃（zhanghe_shan）

## 形态详情

- 技能组：闪张郃（zhanghe_shan）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：11（变体（闪））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`ed1da346360f`
- 同族其他技能组（技能组不同，不合并）：[SP张郃（zhanghe_sp）](../generals/zhanghe_sp.md)、[界张郃（zhanghe_jie）](../generals/zhanghe_jie.md)

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：闪（未找到同名基武将，按独立卡处理）
- 技能：穷途（`zhanghe_shan_qiongtu`）、先著（`zhanghe_shan_xianzhu`）
- 审校状态：auto-draft

## 技能组与差异

### 穷途（zhanghe_shan_qiongtu）

- 闪张郃（zhanghe_shan） · `zhanghe_shan_qiongtu`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：群势力技，每回合限一次，你可视为使用一张【无懈可击】并摸一张牌。若此【无懈可击】生效，你将被响应牌置于你的武将牌上，否则，你将势力变更至魏，并获得武将牌上的所有牌。
  - 引用：实现 4 处（`src/engine/card-utils.ts`×2、`src/engine/game-actions/respond-batch.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 4 处（`src/engine/local-ai.ts`×4）；检查 4 处（`checks/engine/_checks-skills-3b.ts`×3、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 先著（zhanghe_shan_xianzhu）

- 闪张郃（zhanghe_shan） · `zhanghe_shan_xianzhu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：魏势力技，出牌阶段每个类型限一次，你可以弃置一张非伤害牌，视为使用一张不计入次数限制的【杀】。若此【杀】造成伤害，你可使用本次弃置的牌。
  - 引用：实现 3 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-skills-3b.ts`×5、`checks/repo/_skill-buttons-check.ts`×2、`checks/engine/_checks-core.ts`×1 等 4 个文件）；登记：是
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 2 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [闪张郃武将体验分析（第二版）：穷途/先著（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mobile=no&mod=viewthread&tid=2446609)
- [2] [闪张郃浅析：前期印无懈龟缩防守，后期三连杀一波带走（站点：高手游）](https://m.gaoshouyou.com/zhuanqu/942951.html)

### 穷途

- **使用时机**：每回合一次，留给最关键的那张锦囊（解兵乐、反无懈关键输出）；不想转势力时不要贸然打无懈冒险，回合内可用来解自己身上的兵乐。（来源：[1]）
- **转化优先级**：无懈生效后被响应牌留在武将牌上储备；无懈被反无邪则转魏并拿回储备牌形成小爆发，储备牌优先留非伤害牌供先著转化。（来源：[1]）
- 穷途先摸一张再放牌，摸牌要等无懈全部结算后才到手；有非基本牌必须放武将牌上，不能主动转势力。（来源：[2]）

### 先著

- **发动时机**：出牌阶段空闲时间点发动，锦囊、装备各限一次，相当于回合内额外两刀；优先把冗余锦囊/装备转化成杀，命中后再用回本次弃置的牌续收益。（来源：[1]）
- **转化优先级**：弃置的非伤害牌优先选低价值锦囊和闲置装备；顺手、兵粮等带距离限制的牌转化成杀后仍受距离限制，无合法目标时命中也会跳过。（来源：[1]）
- 先著杀命中后可以使用本次弃置的牌，白银狮子回血前提是杀要命中；多刀前先确认攻击范围与目标手牌量。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪张郃）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 穷途**（闪张郃）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 穷途**（闪张郃）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 穷途**（闪张郃）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 先著**（闪张郃）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 先著**（闪张郃）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 先著**（闪张郃）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 先著**（闪张郃）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhanghe_shan
```
