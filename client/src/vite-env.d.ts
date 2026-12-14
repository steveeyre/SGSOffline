// Vite 的 `?worker&inline` 只是一层构建期语法：这里只声明它导出的构造函数，
// 不引 `vite/client` 整包类型——那会把全局类型环境换掉，牵出与本次无关的既有报错。
declare module '*?worker&inline' {
    const WorkerFactory: new () => Worker
    export default WorkerFactory
}
