# 抓将决策审计（draft-audit）

## 1. 为什么需要

选将是「电脑水平差」里最晚才有尺子的一块。牌序那一层用 `test-decision-ab.md` 的决策 A/B 测，
应答期用 `respond:audit` 量，唯独抓将——`DraftTrace` 早就记了候选与选中，但只记总分，
看不出「这个选择是被武将强度、位置价值，还是抢人步决定的」。

没有拆解时，「电脑选将差」只能靠个例说，改评分常数也只能靠感觉。本工具补的就是这一层：
把抓将阶段跑完（不打完整局），输出三项可复算的指标。

## 2. 口径

### 2.1 三项指标

| 指标 | 定义 | 读法 |
|---|---|---|
| **区分度** | 第一名与第二名的分差 `gap`，按 `<1` / `1–5` / `5–15` / `≥15` 分桶 | `gap<1` 的比例高 = 评分在这些局面没有区分度，整局胜率 A/B 必然落在噪声里 |
| **翻转率** | 把某一项清零后重排，选择会变的决策占比 | 翻转率高的项就是「真正在决定选谁」的项，改它的常数才有意义 |
| **后悔值** | AI 实际三人阵容的标签分 vs「每抓按标签 `deployGain` 贪心」的阵容分 | 负值表示 AI 阵容在标签口径下更好；正值且大才是「选将差」的直接证据 |

`total` 的构成（与 `ai-draft.ts` 一致）：

```
total = base + synergy + denial + composition + counter + position × 0.5 + rivalStep
```

`rivalStep` 不在 `draftScore` 里，是 `ai-draft.ts` 在打完分之后另加的「预测对手下一抓的差额 × 权重」，
所以单独列一项。

### 2.2 数据从哪来

`DraftTrace.pickParts`：每次抓将决策对**每个候选**存 7 项拆解（只写入 trace，不参与决策）。
由 `_checks-ai.ts` 的「抓将 trace 记了评分拆解，且选中项必有拆解」守住——
拆解条数必须等于候选条数，且选中项一定在里面。

## 3. 命令

```bash
npm run draft:audit -- --from=2000 --count=20            # 文本报表
npm run draft:audit -- --from=2000 --count=20 --json     # 单行 JSON
```

只跑选将 + 布阵阶段，不进入对局，20 局约 40 秒。参数：`--from`（起始种子）、`--count`（局数）、
`--pool`（默认 `brawl`）。

首轮实测读数（20 局 / 300 个 pick 决策）与据此排的后续计划已迁到 [docs/log/2026-12-26-design-docs-trim.md](../log/2026-12-26-design-docs-trim.md)。

## 4. 读数陷阱

1. **`position` 要乘 0.5 再扣**。`total` 里它是 `position × 0.5`，清零重排时若按原值扣，
   `position` 的翻转率会虚高到接近 100%（量级 11.9 → 实际贡献 6）。
2. **别把 `rivalStep` 混进 `draftScore`**。它是在 `draftScore.total` 之外加的，
   重复计入会把「抢人」的价值算两遍。
3. **`gap` 要用未取整的拆解重算**。`candidates[].score` 已经 `Math.round`，
   直接读它会有 ±1 的差，`<1` 分桶会被系统性地算少。
4. **后悔值是下界，不是判决**。「每抓贪心」不等于全局最优三人（全局最优是组合枚举），
   所以真实最优只会更高；`gap` 为负时不要理解成「贪心错了」，而是「AI 用 `base` 抓到了标签没体现的强度」。
5. **标签口径本身也是近似**。后悔值只回答「与既有标签体系是否一致」，不回答「谁真的更强」。
   后者只能靠成对胜率，而它受第 4 条（区分度不足）限制，200 局分辨率约 ±8pp。

## 相关文档

- `../design/ai-strength-roadmap.md`——弱点分级与优先级
- `../design/ai-decision-chain.md`——AI 决策链路总览
- `../design/test-decision-ab.md`——出牌 / 应答期的决策 A/B 尺子
- `../design/data-general-calibration.md`——武将标签与实际产出的校准口径
- `../design/data-position-score.md`——位置分与十维标签
