/**
 * P7 蒸馏闭环的两条硬约束（不跑对局，纯读数据 / 纯函数）。
 *
 * 闭环的价值全在「同一批对局既复盘又训练」和「历史行可比」这两点上，
 * 而这两点坏掉时都不会报错：
 *  - 轨迹里少了 prior 列 → 训练样本悄悄变 0，权重全零，看起来只是「训练没效果」；
 *  - 轨迹里少了 result 行 → 所有样本被当成「无标签」丢掉，同样不报错；
 *  - 记账行少了权重指纹 → 换过权重的两次结果被并成一条曲线，读出来的强弱是假的。
 *
 * 所以这里对「解析」与「记账行」都做断言：改坏任何一个字段都会红。
 */
import { check, finishChecks } from '../harness'
import { ACTION_FEATURES, ACTION_WEIGHTS, NON_NEGATIVE_VALUE_DIMS, VALUE_FEATURES, VALUE_WEIGHTS } from '../../src/engine/ai-value'
import { samplesFromTraceText } from './value-trace-samples'
import { fitLogistic, logLoss } from './value-fit'
import { denseLabels, materialIndex } from './value-dense-label'
import { buildArenaRecord, decideOf, weightsFingerprint } from './arena-record'

console.log('[P7 蒸馏闭环]')

// ── 轨迹解析 ──────────────────────────────────────────────
{
    const play = (faction: string, prior: number[], extra = '') =>
        `{"step":1,"round":1,"faction":"${faction}","prior":${JSON.stringify(prior)},"play":{"plan":"attack"}${extra}}`
    const text = [
        play('warm', [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
        `${'{"step":2,"faction":"cool","respond":{"pendingType":"dodge"}}'}`,
        play('cool', [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
        `${'{"kind":"result","seed":1,"winner":"warm","ok":true}'}`,
    ].join('\n')
    const parsed = samplesFromTraceText(text)
    check('轨迹解析：出牌决策都变成样本', parsed.samples.length === 2, `samples=${parsed.samples.length}`)
    check('轨迹解析：响应决策不算缺 prior', parsed.nonPlay === 1 && parsed.withoutPrior === 0,
        `nonPlay=${parsed.nonPlay} withoutPrior=${parsed.withoutPrior}`)
    check('轨迹解析：y 按 result 行的 winner 打标',
        parsed.samples[0].y === 1 && parsed.samples[1].y === 0,
        JSON.stringify(parsed.samples.map((sample) => sample.y)))
    check('轨迹解析：特征向量原样带入', parsed.samples[1].x.length === 12 && parsed.samples[1].x[1] === 1)
}

{
    // 缺 result 行 / 该局未打完：必须整份文件贡献 0 样本，并且被单独计数
    const text = [
        '{"step":1,"faction":"warm","prior":[1,0,0,0,0,0,0,0,0,0,0,0],"play":{"plan":"attack"}}',
        '{"step":2,"faction":"cool","prior":[1,0,0,0,0,0,0,0,0,0,0,0],"discard":{"chosen":"attack"}}',
    ].join('\n')
    const parsed = samplesFromTraceText(text)
    check('轨迹解析：没有 result 行时不出样本', parsed.samples.length === 0 && parsed.withoutResult === 1,
        `samples=${parsed.samples.length} withoutResult=${parsed.withoutResult}`)
    check('轨迹解析：出牌/弃牌决策缺 prior 会被单独计数',
        samplesFromTraceText('{"step":3,"faction":"warm","play":{"plan":"attack"}}').withoutPrior === 1)
    check('轨迹解析：坏 JSON 行跳过而不抛错',
        samplesFromTraceText('{oops\n{"kind":"result","winner":"warm","ok":true}').samples.length === 0)
}

// ── 记账行 ────────────────────────────────────────────────
{
    const verdict = { kind: 'candidate' as const, text: '显著更强（+8.0 个百分点）' }
    const keep = buildArenaRecord({
        at: '2026-12-10T00:00:00.000Z', label: 'l', patchId: 'p', fast: true,
        seeds: [1, 2], games: 4, wins: 3, losses: 1, draws: 0,
        winRate: 0.75, ci: [0.55, 0.95], elo: 130, pValue: 0.04, verdict,
    })
    check('记账行：带 8 位权重指纹', typeof keep.weights === 'string' && /^[0-9a-f]{8}$/.test(String(keep.weights)),
        String(keep.weights))
    check('记账行：显著更强判 keep', keep.decision === 'keep', String(keep.decision))
    check('记账行：保留原有阶梯字段',
        keep.kind === 'candidate' && keep.elo === 130 && Array.isArray(keep.seeds) && keep.games === 4)

    const weak = buildArenaRecord({
        at: '2026-12-10T00:00:00.000Z', label: 'l', patchId: 'p', fast: true,
        seeds: [1, 2], games: 4, wins: 1, losses: 3, draws: 0,
        winRate: 0.25, ci: [0.05, 0.45], elo: -130, pValue: 0.04, verdict,
    })
    check('记账行：显著更弱判 drop', weak.decision === 'drop', String(weak.decision))

    const blur = buildArenaRecord({
        at: '2026-12-10T00:00:00.000Z', label: 'l', patchId: 'p', fast: true,
        seeds: [1, 2], games: 4, wins: 2, losses: 2, draws: 0,
        winRate: 0.5, ci: [0.15, 0.85], elo: 0, pValue: 0.999, verdict,
    })
    check('记账行：不显著一律 inconclusive', blur.decision === 'inconclusive', String(blur.decision))

    check('记账行：对称性校验记 calibrate',
        decideOf({ kind: 'baseline', text: '' }, 0.5, 0.9) === 'calibrate')
    check('记账行：没测到记 no-hits',
        decideOf({ kind: 'no-hits', text: '' }, 0.5, 0.9) === 'no-hits')

    // 指纹要真的随权重变化，否则「同一把尺子」的判定等于没做
    const base = weightsFingerprint()
    const tweaked = weightsFingerprint([0.1, 0.2, 0.3])
    check('权重指纹：换权重就换指纹', base !== tweaked, `${base} vs ${tweaked}`)
    check('权重指纹：同一权重稳定', weightsFingerprint() === base)
}

// ── 动作条件样本（18 维）────────────────────────────────
{
    const row = (faction: string, prior: number[], action?: number[]) =>
        JSON.stringify({ step: 1, faction, prior, ...(action ? { actionPrior: action } : {}), play: { plan: 'attack' } })
    const result = '{"kind":"result","seed":1,"winner":"warm","ok":true}'
    const prior = new Array(12).fill(0)
    const action = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6]

    const full = samplesFromTraceText([row('warm', prior, action), result].join('\n'))
    check('动作样本：带 actionPrior 的行进 18 维样本',
        full.actionSamples.length === 1 && full.actionSamples[0].x.length === 18,
        `actionSamples=${full.actionSamples.length} dim=${full.actionSamples[0]?.x.length}`)
    check('动作样本：12 维样本同时保留（基线要同一批行）',
        full.samples.length === 1 && full.samples[0].x.length === 12, `samples=${full.samples.length}`)
    check('动作样本：动作维拼在局面维之后',
        full.actionSamples[0].x.slice(12).join(',') === action.join(','),
        full.actionSamples[0].x.slice(12).join(','))
    check('动作样本：有动作特征时不算缺口', full.withoutAction === 0, `withoutAction=${full.withoutAction}`)

    const legacy = samplesFromTraceText([row('warm', prior), result].join('\n'))
    check('动作样本：旧轨迹（无 actionPrior）计入缺口且不出 18 维样本',
        legacy.actionSamples.length === 0 && legacy.withoutAction === 1 && legacy.samples.length === 1,
        `actionSamples=${legacy.actionSamples.length} withoutAction=${legacy.withoutAction}`)

    const short = samplesFromTraceText([row('warm', prior, [0, 0, 0]), result].join('\n'))
    check('动作样本：维数不符按缺口处理，不污染 18 维样本',
        short.actionSamples.length === 0 && short.withoutAction === 1,
        `actionSamples=${short.actionSamples.length} withoutAction=${short.withoutAction}`)
}

// ── 拟合器与约束清单 ──────────────────────────────────────
{
    // 12-08 的裸 GD 会发散：从现权重出发拟合，训练损失反而翻倍，于是「拟合不如现值」
    // 只是优化器故障。这里锁住「拟合不可能劣于初值」，那条判断链才立得住。
    const samples = []
    let seed = 7
    const rand = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        return seed / 4294967296
    }
    // 样本维度跟着现权重走（价值特征扩到 34 维后写死 12 维会直接把拟合器判成维度不符）
    const dim = VALUE_WEIGHTS.length
    for (let i = 0; i < 240; i++) {
        const x = [1, ...new Array(Math.max(0, dim - 1)).fill(0).map(() => rand() * 2 - 1)]
        const z = 0.4 + 1.6 * x[1] + 0.9 * x[2] - 1.1 * x[3]
        samples.push({ x, y: rand() < 1 / (1 + Math.exp(-z)) ? 1 : 0 })
    }
    const init = [...VALUE_WEIGHTS]
    const before = logLoss(samples, init)
    const fitted = fitLogistic(samples, { init, nonNegative: NON_NEGATIVE_VALUE_DIMS })
    const after = logLoss(samples, fitted)
    check('拟合器：训练损失不劣于初值（原裸 GD 会发散）', after <= before + 1e-6,
        `初值 ${before.toFixed(4)} → 拟合 ${after.toFixed(4)}`)
    check('拟合器：确实在下降（不是原地不动）', after < before - 1e-4,
        `${before.toFixed(4)} → ${after.toFixed(4)}`)
    check('拟合器：非负约束维度不回负',
        NON_NEGATIVE_VALUE_DIMS.every((index) => fitted[index] >= 0),
        JSON.stringify(NON_NEGATIVE_VALUE_DIMS.map((index) => Number(fitted[index].toFixed(3)))))
    check('拟合器：维度不符直接报错（不静默截断）', (() => {
        try {
            fitLogistic(samples, { init: [1, 2] })
            return false
        } catch {
            return true
        }
    })())

    // 约束清单只有一份：名字改了、下标挪了都要在这里红
    // （9 是 12-08 那版公开信息特征的基线，之后只增不减，所以卡下限而不是卡等值）
    check('约束清单：与 VALUE_FEATURES 的名字一致',
        NON_NEGATIVE_VALUE_DIMS.length >= 9
        && NON_NEGATIVE_VALUE_DIMS.every((index) => typeof VALUE_FEATURES[index] === 'string'),
        `dims=${NON_NEGATIVE_VALUE_DIMS.join(',')}`)
    check('约束清单：bias 不在其中', !NON_NEGATIVE_VALUE_DIMS.includes(0), String(NON_NEGATIVE_VALUE_DIMS[0]))
    check('动作特征权重默认全 0（推理行为不变）', ACTION_WEIGHTS.every((w) => w === 0), JSON.stringify(ACTION_WEIGHTS))
}

// ── 稠密标签（换标签：整局胜负 → 局部牌面走势）──────────
{
    const names: readonly string[] = [...VALUE_FEATURES]
    const idx = (name: string) => names.indexOf(name)
    const row = (hand: number) => {
        const x = new Array(VALUE_FEATURES.length).fill(0)
        x[idx('hand_diff')] = hand
        return x
    }

    check('稠密标签：牌面指数按「我方−敌方」口径随手牌差单调',
        materialIndex(row(0.5), names) > materialIndex(row(0.1), names)
        && materialIndex(row(-0.3), names) < 0)

    // 前视是「同局第 i+horizon 条」，不是「下一条」：中间行故意做反向着写
    const rows = [
        row(0.0), row(0.9), row(0.9), row(0.9), row(0.9),
        row(0.5),
    ]
    const labeled = denseLabels(rows, names, 4)
    check('稠密标签：比的是前视第 horizon 条，不是相邻条',
        labeled.labels[0] === 1 && labeled.labels[1] === 0,
        JSON.stringify(labeled.labels))
    check('稠密标签：末尾不足窗口的行为 null 并单独计数',
        labeled.labels[4] === null && labeled.labels[5] === null && labeled.dropped === 4,
        `labels=${JSON.stringify(labeled.labels)} dropped=${labeled.dropped}`)

    // 持平记 0（不猜方向），并单独计数，便于判断标签是不是被大量平局稀释
    const flat = denseLabels([row(0), row(0), row(0)], names, 1)
    check('稠密标签：牌面没变化记 0 且计入 ties', flat.labels[0] === 0 && flat.ties === 2,
        `labels=${JSON.stringify(flat.labels)} ties=${flat.ties}`)

    // 短局不能借用别局的行：只喂 2 行时必须全是 null
    const short = denseLabels([row(0), row(1)], names)
    check('稠密标签：短局不跨局借行',
        short.labels.every((label) => label === null) && short.dropped === 2,
        JSON.stringify(short.labels))
}

finishChecks('p7-closure')
