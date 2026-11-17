import { Component, type ErrorInfo, type ReactNode } from 'react'
import { hasResumeSave, resumeLocalMatch } from '../engine/local-dispatch'

interface Props {
    children: ReactNode
}

interface State {
    error: Error | null
}

/** 崩溃记录只留最近一条，供用户反馈时复制；不使用 storage-keys 的迁移逻辑 */
const CRASH_KEY = 'sgsoffline.crash'

/**
 * 顶层错误边界。
 *
 * 之前任一渲染异常都会让整个界面白屏，玩家既不知道发生了什么，也回不到对局。
 * 续局能力（存档 + hasResumeSave/resumeLocalMatch）本来就是完整的，缺的只是
 * 崩溃后把用户领回去的入口。
 */
export default class ErrorBoundary extends Component<Props, State> {
    state: State = { error: null }

    static getDerivedStateFromError(error: Error): State {
        return { error }
    }

    componentDidCatch(error: Error, info: ErrorInfo): void {
        console.error('[ErrorBoundary] 界面渲染异常', error, info.componentStack)
        try {
            localStorage.setItem(CRASH_KEY, JSON.stringify({
                at: new Date().toISOString(),
                message: String(error),
                stack: info.componentStack ?? '',
            }))
        } catch {
            // 隐私模式等场景忽略存储异常
        }
    }

    private resume = (): void => {
        try {
            resumeLocalMatch()
        } catch (e) {
            console.error('[ErrorBoundary] 恢复对局失败', e)
        }
        window.location.reload()
    }

    private backToLobby = (): void => {
        if (window.location.protocol === 'file:') window.location.hash = '#/'
        else window.location.href = '/'
    }

    render(): ReactNode {
        const { error } = this.state
        if (!error) return this.props.children
        const canResume = hasResumeSave()
        return (
            <div style={{
                minHeight: '100vh', display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center', gap: '16px',
                padding: '32px', fontFamily: "var(--font-ui, system-ui)", color: '#2b2519',
                background: 'linear-gradient(180deg, #f5ecd8 0%, #e8dcc0 100%)',
            }}>
                <div style={{ fontSize: '20px', letterSpacing: '2px' }}>界面出错了</div>
                <div style={{ fontSize: '13px', color: '#6b5f49', maxWidth: '560px', textAlign: 'center', lineHeight: 1.7 }}>
                    这一局的数据还在本地存档里，可以先继续对局；反复出现时请把控制台报错发给开发者。
                    <br />
                    <span style={{ fontSize: '12px', color: '#8a7d63' }}>{String(error.message ?? error)}</span>
                </div>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    {canResume && (
                        <button onClick={this.resume} style={buttonStyle}>
                            继续上次对局
                        </button>
                    )}
                    <button onClick={() => window.location.reload()} style={buttonStyle}>重新加载</button>
                    <button onClick={this.backToLobby} style={{ ...buttonStyle, background: '#e6d9bb' }}>返回大厅</button>
                </div>
            </div>
        )
    }
}

const buttonStyle: React.CSSProperties = {
    padding: '8px 18px',
    fontSize: '13px',
    color: '#3a2c10',
    background: 'linear-gradient(180deg, #fbf0d4 0%, #efd9ac 100%)',
    border: '1px solid #b8903f',
    borderRadius: '6px',
    cursor: 'pointer',
}
