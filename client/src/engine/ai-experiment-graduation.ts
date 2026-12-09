/**
 * 实验开关的毕业清单。
 *
 * 背景（2026-12-08 审计 §5.5）：`ExperimentName` 一路涨到 34 个，其中一半**默认关闭、
 * 也从来没有任何检查或批跑打开过**——它们既没有 A/B 证据，也不再影响产品行为，
 * 只剩一段永远不执行的代码和一条需要维护的类型名。
 *
 * 判定口径（全部可机械复核，见 `checks/engine/_ai-experiments-check.ts`）：
 * 一个实验算「空开关」= 默认关闭 + `checks/` 与 `scripts/` 里 0 次引用。
 * 空开关只有两条出路：删掉，或者进这张表（进表就等于承认「还没有证据，待删」）。
 *
 * 删除一项时：删掉调用点的 `experimentOn(...)` 守卫与它守护的分支、删掉本表条目、
 * 从 `ExperimentName` 里去掉名字，然后跑 `npm run check` 与 `npm run check:selfplay:fast`
 * ——两次 `hashAgg` 必须完全相同（默认关闭的分支删掉，行为本来就不该变）。
 *
 * 下表是 2026-12-09 的快照，`file:line` 指当时的读取点，删除前请按名字重新定位。
 */
export const UNEXERCISED_EXPERIMENTS: Readonly<Record<string, string>> = {
    steal_slot_by_value: 'ai-mcts.ts:192（守 stealSlotOf 的取牌估值）',
    hand_pressure_slack: 'local-ai-play-tail.ts:829（守手牌压力阈值）',
    belief_determinize: 'ai-determinize.ts:77（守信念定牌的额外分支）',
    known_top_determinize: 'ai-determinize.ts:45（守已知顶牌定牌）',
    rejection_determinize: 'ai-determinize.ts:46（守被拒绝响应的定牌）',
    opponent_worst: 'local-ai-play.ts:331（对手模型 worst）',
    opponent_conservative: 'local-ai-play.ts:333（对手模型 conservative）',
    damage_appetite: 'local-ai-play.ts:321（守伤害胃口评分）',
    aoe_team_value: 'local-ai-play.ts:328（守群体锦囊的队友价值）',
    huanggai_kurou_safety: 'local-ai-play.ts:504（苦肉：主帅安全线）',
    huanggai_kurou_more: 'local-ai-play.ts:505（苦肉：前锋放宽线）',
    value_net: 'ai-mcts.ts:384（叶评估接神经网络）',
}
