---
schema: 3
id: zhangxuan
name: 张璇
status: auto-draft
sourceHash: d018b1215b592d671308190d8717e42db22995b164d075c5833830e540773b17
guideCovers: ["定位与运行逻辑"]
---

# 张璇（zhangxuan）

## 形态详情

- 技能组：张璇（zhangxuan）
- 定位：控制 / 特殊控制
- 合并形态数：1
- 审校优先级：8
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`d018b1215b59`

- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：无
- 技能：同礼（`zhangxuan_tongli`）、奢葬（`zhangxuan_shezang`）
- 审校状态：auto-draft

## 技能组与差异

### 同礼（zhangxuan_tongli）

- 张璇（zhangxuan） · `zhangxuan_tongli`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：出牌阶段，当你使用牌指定目标后，若你本阶段使用过X张牌（X为你手牌中的花色数），你可以令此牌效果额外执行X次。
  - 引用：实现 4 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/brawl-passive-new-skills.ts`×2）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 奢葬（zhangxuan_shezang）

- 张璇（zhangxuan） · `zhangxuan_shezang`（被动技（passive）；濒死时（on_dying））
  - 权威描述：每轮限一次，当你进入濒死状态时，或当其他角色于你的回合内进入濒死状态时，你可以从牌堆底开始依次获得每种花色的牌各一张。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀十周年 武将强度投票 张嫙 同礼/奢葬（站点：虎扑社区）](https://m.hupu.com/bbs/62543547.html)
- [2] [[十周年]8.26-9.01 开学季福利 新将张嫙&秦宜禄 上线公告（站点：三国杀OL官网）](https://www.sanguosha.com/news/20220825_7609_3919)
- [3] [《三国杀:一将成名》张嫙武将展示（同礼/奢葬）（站点：三国杀:一将成名官网）](https://x.sanguosha.com/hero/1017.html)

### 同礼

- **定位与运行逻辑**：张嫙是手牌花色驱动的回合内爆发辅助，同礼靠“本阶段已用牌数=手牌花色数”触发，让本牌效果额外执行X次（X为手牌花色数）；奢葬每轮限一次，自己或回合内有角色濒死时从牌堆底依次获得每种花色各一张牌兜底。（来源：[1]）
- 同礼触发前先数清手牌花色数与本阶段已用牌张数，凑齐等式再出关键牌，才能让锦囊或杀重复结算；奢葬是濒死兜底技，每轮只能用一次，别在平时浪费。（来源：[1]）
- 同礼在使用牌指定目标后判断，手牌花色数等于本阶段已使用牌数即额外执行X次；无懈可击抵消其中一次后剩余重复结算仍在，伤害牌导致目标死亡时后续重复伤害不继续结算。（来源：[2]）
- 奢葬每轮限一次，触发范围是自己进入濒死，或其他角色于你的回合内进入濒死；两种花色兜底牌帮自己或队友回血续命，配合同礼的花色攒牌规划。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张璇）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 同礼**（张璇）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 同礼**（张璇）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 奢葬**（张璇）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 奢葬**（张璇）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 奢葬**（张璇）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangxuan
```
