/** 按钮里的键帽提示：与 GamePage 的键盘监听一一对应（Esc 取消、空格出牌/弃牌/结束、数字键选牌） */
export function KeyHint({ keys }: { keys: string }) {
    return <kbd className="key-hint">{keys}</kbd>
}