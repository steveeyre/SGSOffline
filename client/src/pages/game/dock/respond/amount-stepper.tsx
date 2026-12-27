import { useState } from 'react'

export type AmountStepperOption = {
    action: string
    label: string
    amount: number
}

/**
 * 数值型选项（失去/摸/调整 N 张/个/点…）统一用“- 数值 +”步进器选择，
 * 不再把 1..N 摊成一排按钮。由调用方用稳定 key 区分不同询问。
 */
export function AmountStepper({ options, onConfirm, summary }: {
    options: AmountStepperOption[]
    onConfirm: (opt: AmountStepperOption) => void
    summary?: (opt: AmountStepperOption) => string
}) {
    const sorted = [...options].sort((a, b) => a.amount - b.amount)
    const firstPositive = sorted.findIndex(o => o.amount > 0)
    const [index, setIndex] = useState(firstPositive >= 0 ? firstPositive : 0)
    const safeIndex = Math.max(0, Math.min(index, sorted.length - 1))
    const current = sorted[safeIndex]
    if (!current) return null
    return (
        <span className="amount-stepper">
            <button type="button" className="btn amount-stepper-btn" disabled={safeIndex <= 0}
                onClick={() => setIndex(i => Math.max(0, Math.min(i, sorted.length - 1) - 1))}>-</button>
            <span className="amount-stepper-value">{summary ? summary(current) : current.label}</span>
            <button type="button" className="btn amount-stepper-btn" disabled={safeIndex >= sorted.length - 1}
                onClick={() => setIndex(i => Math.min(sorted.length - 1, Math.max(0, i) + 1))}>+</button>
            <button type="button" className="btn btn-skill" onClick={() => onConfirm(current)}>确定</button>
        </span>
    )
}