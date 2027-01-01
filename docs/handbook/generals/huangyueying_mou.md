---
schema: 3
id: huangyueying_mou
name: 谋黄月英
status: auto-draft
sourceHash: d3c4d3f2d519cecb95803c6b7373195f0277f03c240e8d127ab290d75ca8d4cd
guideCovers: ["卖血安全线·理贤"]
---

# 谋黄月英（huangyueying_mou）

## 形态详情

- 技能组：谋黄月英（huangyueying_mou）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：11（变体（谋）；长文本技能：并才）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`d3c4d3f2d519`
- 同族其他技能组（技能组不同，不合并）：[黄月英 / 界黄月英（huangyueying）](../generals/huangyueying&huangyueying_jie.md)

- 体力/性别/势力：3 / female / shu
- 将池：`brawl`
- 变体关系：谋（基武将：黄月英（huangyueying））
- 技能：理贤（`huangyueying_mou_lixian`）、并才（`huangyueying_mou_bingcai`）
- 审校状态：auto-draft

## 技能组与差异

### 理贤（huangyueying_mou_lixian）

- 谋黄月英（huangyueying_mou） · `huangyueying_mou_lixian`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：①当你受到伤害后，你可将一张牌当【无中生有】使用；②当你以此法使用过三种不同牌名的锦囊牌后，你可以于结束阶段发动此技能。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/huangyueying-mou-skills.ts`×1、`src/engine/game-actions/lixian-prep.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-mou-mashu-huangyueying-20261226.ts`×5、`checks/engine/_checks-brawl-offense-78.ts`×1）；登记：否
- 文本一致性：一致

### 并才（huangyueying_mou_bingcai）

- 谋黄月英（huangyueying_mou） · `huangyueying_mou_bingcai`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当每回合的第一张基本牌被使用时，你可以重铸一张牌。若这两张牌均为伤害牌或非伤害牌，你令第一张基本牌对目标角色再结算一次。若你以此法重铸了锦囊牌，你为“理贤”添加一种牌名：【顺手牵羊】；【过河拆桥】；【铁索连环】。若以上牌名均已添加，你可以于准备阶段发动“理贤”。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/huangyueying-mou-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-mou-mashu-huangyueying-20261226.ts`×4、`checks/engine/_checks-brawl-offense-78.ts`×1、`checks/engine/_checks-preselect-five.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【观虚】谋黄月英技能评析：理贤与并才（站点：高手游）](https://www.gaoshouyou.com/zhuanqu/897839.html)
- [2] [谋黄月英技能评析：成长型三轮驱动过牌（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?filter=digest&mobile=2&mod=viewthread&orderby=replies&tid=1755751)

### 理贤

- 理贤卖血安全线：理贤靠受到伤害后把一张牌当【无中生有】使用，3血脆皮不主动卖血；血线安全、队友有桃救援时再吃伤过牌，濒死或无救援时不贪这张无中。（来源：[1]）
- 成长优先：并才重铸优先用锦囊牌，按顺序为理贤补顺手牵羊、过河拆桥、铁索连环；先拿即时收益的顺手、拆桥，铁索看场面再补。（来源：[1]）
- 节奏：发育武将，前期靠并才蹭额外结算、攒理贤牌名；成型后结束/准备阶段稳定印锦囊，优先配合菜刀队友打双刀。（来源：[1]）
- 理贤初始只能受伤后转化无中生有，集齐三种不同牌名锦囊后结束阶段也可发动；成型前回合外防御薄，不要为攒牌名连续吃伤害。（来源：[2]）
- 并才重铸锦囊牌是加速成长的核心手段；重铸选择无法使用的废牌，既触发额外结算又给理贤补牌名，不要牺牲关键防御牌。（来源：[2]）

### 并才

- **留牌**：手里保留锦囊和废牌供并才重铸；成型前别把防御牌重铸掉。（来源：[1]）

### 其他要点

- 双重结算：队友出杀时重铸伤害牌（杀、酒、火攻类）让该杀再结算；队友吃桃时重铸非伤害牌（闪、桃）让桃再结算；注意抢每回合第一张基本牌的时点。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋黄月英）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 理贤**（谋黄月英）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **时机 · 并才**（谋黄月英）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 并才**（谋黄月英）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **联动 · 并才**（谋黄月英）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangyueying_mou
```
