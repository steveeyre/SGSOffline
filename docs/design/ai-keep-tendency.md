# 武将留牌倾向：按类型与技能拆

对手手牌模型里的 `HandTendency` 有 16 个维度（见 `hand-tendency.ts`）：

- 基础 7 维：`slash / dodge / peach / negate / other / red / black`
- 成对集中度 5 维：`suitPair / valuePair / namePair / colorPair / nameLen`
- 单花色 4 维：`spade / heart / club / diamond`

含义是「同样抽到这张牌，他更可能留在手里（>1）还是更早打出去（<1）」。它只作用于**未知手牌**的分布，不改动明牌。

留牌结构由两件事决定，代码里分两层：

1. **类型基线**（`ROLE_TENDENCY`，按 `general-archetypes.ts` 的主分类）—— 这个流派靠什么赢，就默认留什么。全池武将都有流派登记（覆盖由 `_archetypes-check.ts` 守护），自动生效。
2. **技能规则**（`TENDENCY_RULES`，按技能 id）—— 只有「技能让留牌结构明显偏离同类型常识」时才写一条，用来拧个案（郭嘉留桃不留闪、甄姬留黑牌）。

两层相乘、最后钳制到 `TENDENCY_CLAMP`（0.75–1.6）。基线刻意做得比技能规则弱一档：基线管大盘，规则管反直觉。规则条数与逐将判据会随批次增长，不在本文写死；逐批记录见文末「分池记录」。

## 一、类型基线

| 类型 | 默认向量 | 依据 | 典型反例（靠技能规则拧回） |
|---|---|---|---|
| 辅助 | 桃 1.08、散牌 1.05 | 活着才谈得上给牌，手里也得有可给的牌 | 郭嘉（卖血）→ 桃↑闪↓；诸葛瑾（明哲）→ 红↓ |
| 牌差 | 散牌 1.05 | 手牌数量本身就是收益，什么牌都能换 | 甄姬（倾国）→ 黑↑红↓ |
| 菜刀 | 杀 1.12、闪 0.95 | 没有【杀】就没有回合，宁可少留闪 | 马超/吕布/张飞 → 杀再抬一档 |
| 直伤 | 杀 0.95、桃 1.05 | 伤害靠技能，杀不是必需品，但要活到发动 | 贾诩（乱武）→ 杀仍要留 |
| 控制 | 散牌 1.08 | 散牌指装备、普通锦囊、酒等非核心牌（`hand-tendency` 的 `other` 维度），是控制燃料 | 甘宁/徐晃/大乔 → 黑白分叉 |
| 防御 | 闪 1.1、桃 1.08 | 活下来就是收益 | 孙坚（英魂）→ 受伤后更怕死 |
| 回复 | 桃 1.15 | 桃与回复是本职，边际价值最高 | 华佗（急救）→ 红牌也是桃 |
| 特殊 | 不给基线 | 许劭借技能、张裕随机换技能，机制各异 | 全部交给技能规则 |

副标签（`卖血`、`需【杀】`、`3血无防`、`条件视为【闪】`…）按 `ROLE_TAG_SHARE = 0.4` 折价计入：它只说明「还有第二、三条特性」，不该和主分类等价。

本文中的「散牌」统一指 `hand-tendency.ts` 的 `other` 维度：装备、普通锦囊、酒等除【杀】【闪】【桃】【无懈可击】以外的非核心手牌。

**档案缺口守卫**（`checks/engine/_checks-core.ts` 的「武将档案：四张表的覆盖一致性」）：有四张按 `generalId` 索引的表
—— `GENERAL_ROLES`、`POSITION_ROLE_BY_ID`、`GENERAL_ARCHETYPE_LIST`（流派行）、`GENERAL_TAGS`（`tags:gen` 生成）。
漏配不会 tsc 报错，只会让 AI 评分静默取兜底值，所以守卫分两层：① 每张表的键必须都是 `generals.ts` 里真实存在的武将
（标签表放开池外标记如 `landlord`）；② 已在 `GENERAL_ROLES` 或 `BRAWL_POOL_IDS` 里的武将，流派行必须有条目 ——
缺口基线写在代码里（`ARCHETYPE_GAP_BASELINE`），只许减少，名单以代码为准、不抄进文档。

## 二、维度与接入

| 维度 | 含义 | 典型使用方 |
|---|---|---|
| `slash` / `dodge` / `peach` / `negate` / `other` | 五类牌的边际保留意愿 | 技能规则主体 |
| `red` / `black` | 按颜色类别保留 | 转化燃料、颜色成组 |
| `suitPair` | 与手牌里已有牌同花色时，这张牌更值钱 | 清正、坚白、渐营、匡弼 |
| `valuePair` | 同点数成组 | 渐营、糜竺资援 |
| `namePair` | 同名牌成组 | 兵略、离论、族荀彧定安、志张角众信 |
| `colorPair` | 同颜色成组 | 秉壹、智愚、恪守、双雄、设伏 |
| `nameLen` | 牌名字数越长越灵活 | 承启、族王浑沉雅 |
| `spade` | ♠ 牌本身是资源 | 红颜（♠ 视为♥）、鬼道 |
| `heart` | ♥ 牌本身是资源 | 天香、龙魂、谋大乔流离、秦宓天辩 |
| `club` | ♣ 牌本身是资源 | 龙魂（♣ 当【闪】） |
| `diamond` | ♦ 牌本身是资源 | 国色（♦ 当乐不思蜀）、龙魂 |

- 唯一入口 `cardTendencyWeight(card, tendency, siblings?)`，合成顺序是「牌型 × 红黑 × 单花色 × 成组 × 字数」，最后统一 clamp 到 `TENDENCY_CLAMP`。
- 成组权重由 `cardConcentrationWeight(card, tendency, siblings)` 计算：成对收益最多按 2 张封顶（边际递减），单条规则最多把权重推到 ×1.6；`siblings` 为空时恒为 1。成组是「这张牌与同手牌其它牌」的联合性质，所以发牌采样（`ai-determinize.drawByTendency`）逐张抽牌时传入**这一手已抽到的牌**；`guessHand` 仍是边际口径（超几何不放回），不接入成组，原因见 [ai-opponent-model.md](ai-opponent-model.md) §7。
- 单花色权重由 `cardSuitWeight(card, tendency)` 计算，四维全 1 时直接返回 1（不碰 `card.suit`）；它管「某一种花色本身算资源」，与 `red` / `black` 的颜色类别粒度、`suitPair` 的同花色成组是三件事。
- 牌型 / 红黑 / 单花色 / 成组的采样与估计两条路径都经 `cardTendencyWeight`，新增维度只需接进入口，不需要逐处改造。
- `DODGE_ALIAS_RULES` 统计「他有多少张牌能当【闪】」，未知牌池不公开花色分布，所以只登记按牌池可数的黑牌/杀等来源，不按单花色折算（理由见 `hand-tendency.ts` 的 `DodgeAliasRule` 注释）。
- 规则按 `skillMatches` 匹配，`_jie` / `_jing` 形态经 `skillBaseId` 自动归一到基 id；机制不同的同名技能（如界吕蒙克己与谋吕蒙克己）用限定 id 分开登记。改动方向与数值由 `_checks-ai.ts` 的「留牌倾向」段断言守护。

## 三、分池记录

逐池、逐将的判据表与实现改动已迁入 [docs/log/2026-12-06-ai-keep-tendency-pools.md](../log/2026-12-06-ai-keep-tendency-pools.md)；其中的人数、规则条数都是当时的快照，现状以代码与 `BRAWL_POOL_IDS` 为准。

---

## 相关文档

- 所属模型：[ai-opponent-model.md](ai-opponent-model.md)（第 7 节「留牌倾向」是总模型的入口）
- 消费方：[ai-decision-chain.md](ai-decision-chain.md)（留牌与弃牌）、[ai-play-scoring.md](ai-play-scoring.md)（保留惩罚）
- 分池记录：[docs/log/2026-12-06-ai-keep-tendency-pools.md](../log/2026-12-06-ai-keep-tendency-pools.md)
