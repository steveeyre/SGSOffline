# 次数类条款断言的「可信度」审计（F-449）

判定方式：读 `skill-spec.tsv` 里 `kind=次数` 且 `state=asserted` 的断言，按 `console.log('[')` 分段切出断言所在的 block，只在这个 block 里看 setup。
- **预置已用（注水嫌疑）**：block 里最后一次真实调用之后仍然手塞「已用次数」（如 `faenShiUses = 2`）才有意义。只测「拦」、测不到「记次到底会不会发生」。
- **真实发动**：block 里调用了 `handleRespond` / `useSkill` 等真实入口，且手塞都发生在它之前（最终值由引擎写出）。
- 排除两类噪声：`cardLossCount` / `handCount` 等场景量，以及 `xxxBonus` 这类「上限加值」输入参数。
- 「换轮」类断言仍靠手设轮号，因为轮号自增本身由 `checks/engine/_checks-round-basis.ts` 覆盖。

当前：73 条（真实发动 68，预置已用 0，未判定 0）

## 预置已用（优先补一条「真实发动后字段 +1」的断言）

| 技能 id | 位置 | 断言 | 命中行 |
| --- | --- | --- | --- |

## 未判定（人工复核）

| 技能 id | 位置 | 断言 | R/A/P |
| --- | --- | --- | --- |

## 人工确认（真实路径，启发式没认出来）

| 技能 id | 位置 | 断言 | 依据 |
| --- | --- | --- | --- |
| `jiangwei_jie_tiaoxin` | checks/engine/_checks-ai.ts:826 | 挑衅：本回合已用过时不再报价 | AI 报价侧用例：`skillsUsedThisTurn = ['jiangwei_tiaoxin']` 是输入条件，断言的是「☆挑衅与姜维挑衅两个 id 同一口径」，不是记次本身；记次由 _checks-skills 侧的发动用例覆盖 |
| `zhoubuyi_shiji` | checks/engine/_checks-skills-22.ts:137 | 十计：换回合不重置轮号（牌名限制按轮累计） | 同一 block 前面 `maybeShijiEnd` 已真实触发并把 shijiRound 写成 9（122 行有断言），本条只把 turnSerial 推一格再验 9 不变 |
| `zhujun_shan_jujiang` | checks/engine/_checks-skills-25.ts:172 | 拒降：摸牌阶段外获得牌后询问，询问阶段还没记次数 | 入口 `maybeZhujunShanJujiang` 是 maybe* 前缀（脚本故意不认，防掩盖注水）；断言点故意停在确认前，测的就是「询问时不写 jujiangTurn」，同 block 后面 191 行真实 confirm 后已断言 jujiangTurn === 21 |
| `zhouchu_yilie` | checks/engine/_checks-skills-32.ts:46 | 义烈：换一轮后【杀】恢复可用（旧实现取 roundNumber —— 那是行动单元大回合，粒度不对） | 37 行先 `markYilieUsed` 真实写入 yilieRound/yilieNames 并有断言，46 行只是把 roundSerial 推一格后用纯查询 `yilieNameFree` 验恢复 |
