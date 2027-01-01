# 2026-12-23 技能规则审计（检测器 A 首批：限次 / 限定技）

设计口径见 [test-skill-audit.md](../../design/test-skill-audit.md)。本篇记录检测器 A 首批落地与 400 局试跑的口径收敛过程。

## 1. 落地内容

- `src/engine/combat-stats.ts`：`noteSkillUsed` 新增 `origin`（`active` / `confirm` / `pick` / `other`）与 `addSkillUseListener` 观察者（`undo` 时同步撤销）。
- `src/engine/rule-reconciler.ts`：对账器改为订阅 `noteSkillUsed` 计数，作用域取实时状态（`turnSerial` / `roundSerial` / `turnPhase` + `actionPhaseSerial`），并导出 `noteSkillUsesReset(state, general, skillId | skillName | '*')`。
- `src/engine/invariant-monitor.ts`：`assertStateInvariants` 合并对账违例（`SGS_INVARIANT_MONITOR=1` 时以 `InvariantViolation` 抛出）。
- 复原点接线（共 10 处，均为原本清掉「已发动」标记的同一位置）：惶汗→保族（`skill-resolve.ts`）、献馘→摧锋/登难（`huangzhong-shan-skills.ts`）、解烦回合结束复原（`turn-end-phase.ts`）、再砺→击虚（`menghuo-mou-skills.ts`）、中流→全部技能（`expansion-cards.ts`、`wangchen-zu-skills.ts`）、探乱→蛮后（`liujinliupei-skills.ts` ×2）、啸咏→观骨（`zhongyan-zu-skills.ts`）、狩虎→自身（`brawl-passive-new-skills.ts`）。
- `checks/engine/_rule-audit.ts` + `npm run audit:rules`（client 与根目录转发）；检查 `checks/engine/_rule-reconcile-check.ts` 34 条断言，登记在 `client/checks-manifest.json`。
- 曾短暂把 `turnSerial / turnPhase / actionPhaseSerial` 写进日志 `LogMeta`（`addLog` 写入边界），改为观察者口径后已撤回，日志不增加字段。

## 2. 400 局试跑与误报收敛（种子 2400–2599 与 2600–2799，快档，池 brawl）

| 轮次 | 违例 | 来源 | 结论 |
|---|---|---|---|
| 第 1 轮（2400–2599） | 28 条 | 伪溃 ×6、奇策 ×12、奇谋 ×1、博图 ×5、保族 ×1 | 全是误报：前三条是一次发动写多条「发动【X】」日志；博图是「每轮」错用了大回合 `roundNumber`（技能自身用 `roundSerial`）；保族是被【惶汗】复原 |
| 第 2 轮（改观察者 + `roundSerial` 后） | 51 条 | 摧锋 ×8、登难 ×4、谄谀 ×38、击虚 ×4、晖云 ×1 | 4 类误报：摧锋/谄谀 是主动技 `active` 打点 + 同 id 确认 `confirm` 打点重复计数；晖云 文本是「每个选项每轮限一次」未进按项计数排除；摧锋/登难 被【献馘】重置、击虚 被【再砺】重置，复原点未告知 |
| 第 3 轮（加 origin 合账 + 排除「每个选项」） | 4 条 | 击虚 ×4（seed=2474，每回合都被【再砺】复位后再发动） | 全是「被别的技能复原」的误报 → 加 `noteSkillUsesReset` 并接到全部复原点 |
| 第 4 轮（加 `noteSkillUsesReset` 后） | **0 条** | 2400–2599：通过 197 / 卡死 3 / 报错 0，平均 351 步/局；2600–2799：通过 199 / 卡死 1 / 报错 0，平均 266 步/局 | 两批 400 局无违例；3+1 局卡死是自对弈既有卡死，与本对账器无关 |

试跑输出还见到既有的 `[local-ai] 首个负载被拒绝，改发放弃`（如 `jiangwei_sp_youfu_tiaoxin`「目标没有牌可弃置」）告警，以及种子 2600 段一局 `义襄` 日志刷屏（同一文案 7990+ 条，对局步数上限截断）。后者已定位并修复：seed=2797 卡死，根因是陶谦【义襄】② 把目标全部滤掉时提前 return、牌没离手且阶段用牌数不涨，同一张黑牌被无限重打；修复与断言见 `CHANGELOG.md` 同日条目。

## 3. 验证命令

```bash
npx tsc -b
npm run check -- rule-reconcile invariants
npm run audit:rules -- --from=2400 --count=200
npm run audit:rules -- --from=2600 --count=200
```

本轮未改动技能实现逻辑（只在复原点加了对账器通知），没有需要写进 `CHANGELOG.md` 问题修复台账的条。