import { useNavigate } from 'react-router-dom'
import { exitLocalMatch, isLocalMatchActive } from '../engine/local-dispatch'
import './ExitHomeButton.css'

/**
 * 选将 / 部署阶段的退出口。
 *
 * 这一层没有别的出口：卡在等对手选将、等对手部署，或者选将流程本身出岔子时，
 * 之前只能刷新页面。调用方按自己的头部布局传 className 调整位置。
 */
export default function ExitHomeButton({ className = '' }: { className?: string }) {
    const navigate = useNavigate()
    return (
        <button
            className={`btn btn-secondary exit-home-btn ${className}`.trim()}
            onClick={() => {
                if (!window.confirm('回到首页？（本局选将进度不会保留）')) return
                if (isLocalMatchActive()) exitLocalMatch()
                navigate('/')
            }}
        >回到首页</button>
    )
}
