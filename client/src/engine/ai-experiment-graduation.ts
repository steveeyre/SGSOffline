/**
 * 实验开关的毕业清单。
 *
 * 背景：`ExperimentName` 曾经涨到 34 个，其中一半默认关闭、也从来没有任何检查或批跑打开过，
 * 既没有 A/B 证据，也不再影响产品行为，只剩永不执行的代码和维护成本。
 *
 * 判定口径（全部可机械复核，见 `checks/engine/_ai-experiments-check.ts`）：
 * 一个实验算「空开关」= 默认关闭 + `checks/` 与 `scripts/` 里 0 次引用。
 * 空开关只有两条出路：删掉，或者进这张表（进表就等于承认「还没有证据，待删」）。
 *
 * 删除一项时：删掉调用点的 `experimentOn(...)` 守卫与它守护的分支、删掉本表条目、
 * 从 `ExperimentName` 里去掉名字，然后跑 `npm run check` 与 `npm run check:selfplay:fast`
 * ——两次 `hashAgg` 必须完全相同（默认关闭的分支删掉，行为本来就不该变）。
 *
 * 现状：本表列出仍未毕业的实验（只剩未验证的开关与已判 REJECT 但暂留的开关）；
 * 此前删掉的空开关不再在本文件逐条记录，删除历史看提交记录。
 * 若检查再次报出空开关，说明有新加的开关没登记证据 —— 按上面的口径补进本表。
 */
export const UNEXERCISED_EXPERIMENTS: Readonly<Record<string, string>> = {
    pay_intent: '2026-12-09 合并时由并行流程带入：无 A/B 证据，checks/scripts 里也没有打开过',
    junk_line_70: '同上，随 pay_intent 一带引入',
    play_rollout_deep: '2026-12-20 由并行流程带入：无 A/B 证据，checks/scripts 里也没有打开过',
    focus_finish_first: '2026-12-20 由并行流程带入：无 A/B 证据，checks/scripts 里也没有打开过',
    value_guard: '2026-12-11 已测（F-376）：完整档成对 A/B 111 局 51.35%，p=0.78，判 REJECT；'
        + '默认关，代码留着给「搜索低置信时复核」这一思路复用，下一轮不做就删',
    // negate_posterior 不进这张表：它不是空开关——`_negate-margin.ts` 会用
    // `--experiments=negate_posterior` 真的把它打开，F-395 记了余量与分叉率（3.6%，按 F-383 判 REJECT）。
}
