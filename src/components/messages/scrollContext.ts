import { createContext, useContext } from 'react'

/** 渲染更新后请求滚到底部；用户上滑离开底部时由列表忽略。`smooth` 用于整段位移的场景 */
export type ScrollToBottom = (options?: { smooth?: boolean }) => void

export const ScrollToBottomContext = createContext<ScrollToBottom>(() => {})

export const useScrollToBottom = () => useContext(ScrollToBottomContext)
