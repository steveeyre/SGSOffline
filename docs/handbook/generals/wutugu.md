---
schema: 3
id: wutugu
name: 兀突骨
status: auto-draft
sourceHash: 3fa05f19783c23f08d8109cdc763a1be1ba6352a3cdfe1b5803791abf4f7a834
guideCovers: ["卖血安全线·燃殇","补牌分配·燃殇","补牌分配·悍勇"]
---

# 兀突骨（wutugu）

## 形态详情

- 技能组：兀突骨（wutugu）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`3fa05f19783c`

- 体力/性别/势力：15 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：燃殇（`wutugu_ranshang`）、悍勇（`wutugu_hanyong`）
- 审校状态：auto-draft

## 技能组与差异

### 燃殇（wutugu_ranshang）

- 兀突骨（wutugu） · `wutugu_ranshang`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，①当你受到1点火焰伤害后，你获得1个“燃”标记；②结束阶段，你失去X点体力（X为你的“燃”标记数），然后若X大于2，你减2点体力上限并摸两张牌。
  - 引用：实现 2 处（`src/engine/game-actions/skill-x-builtins.ts`×1、`src/engine/game-actions/wutugu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-sunluban-sp.ts`×2、`checks/engine/_checks-wutugu.ts`×1）；登记：否
- 文本一致性：一致

### 悍勇（wutugu_hanyong）

- 兀突骨（wutugu） · `wutugu_hanyong`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【南蛮入侵】【万箭齐发】或【杀】指定目标后，你可以选择一项：1.摸两张牌；2.令此牌造成的伤害+1。背水：获得一个“燃”。
  - 引用：实现 1 处（`src/engine/game-actions/wutugu-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defense-6.ts`×1、`checks/engine/_checks-wutugu.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀:大哥新号别搞!改版后的兀突骨强度到底如何?（站点：网易订阅）](https://www.163.com/dy/article/L54706VU0546I6UX.html)
- [2] [三国杀兀突骨怎么玩?兀突骨技能攻略介绍（站点：海峡网）](http://www.hxnews.com/news/dmyx/djyx/yxgl/202107/14/2004025.shtml)

### 燃殇

- 燃殇卖血安全线：受到1点火焰伤害后获得1个燃标记；结束阶段失去X点体力（X为燃标记数），标记越多回合末掉血越重；优先避开火攻、火杀与朱雀羽扇，前期先处理火属性威胁武将，别把血线攒到多个标记一起爆。（来源：[1]）
- 燃殇补牌分配：燃标记大于2时，除掉血外还减2点体力上限并摸两张牌；这是濒死阶段的绝地过牌机会，摸到的牌优先找桃、酒和防御牌保命，别再硬凑进攻。（来源：[1]）

### 悍勇

- 悍勇补牌分配：已受伤状态下使用南蛮入侵、万箭齐发或普通杀指定目标后，二选一：摸两张牌，或令此牌伤害+1；需要过牌补防御时选摸牌，收割残血目标时选伤害+1，背水发动会额外获得一个燃标记，慎开。（来源：[1]）

### 其他要点

- 兀突骨血厚但怕火属性技能与火属性武将（如火攻、火杀、神周瑜、神陆逊等）；囤南蛮入侵、万箭齐发留到后期群压，开局不要主动卖血攒燃标记。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（兀突骨）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **机制 · 燃殇**（兀突骨）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 悍勇**（兀突骨）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wutugu
```
