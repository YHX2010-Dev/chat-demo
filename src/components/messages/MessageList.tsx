import clsx from 'clsx'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useIsMobile } from '../../app/viewport.js'
import { useTranslate } from '../../i18n/index.js'
import { IconChevronDownOutline14 } from '../base/icons.js'
import {
  buildMessageVersions,
  getVisibleMessages,
  type MessageVersions,
} from '../../services/chat/branches.js'
import { selectMessageVersion } from '../../services/chat/store.js'
import type { Session } from '../../services/chat/types.js'
import { closeSearchPanel } from '../search/searchPanelState.js'
import { AssistantMessage } from './AssistantMessage.js'
import { ScrollToBottomContext } from './scrollContext.js'
import { UserMessage } from './UserMessage.js'
import type { Message } from '../../services/chat/types.js'

/**
 * 会话共用可重试的附件上传失败入口，覆盖当前提问与历史消息中的附件。
 * 点击后按失败的回答重新补传附件并请求。
 */
const getUploadRetryId = (messages: Message[], streaming: boolean) => {
  const last = messages.at(-1)
  return !streaming &&
    last?.role === 'assistant' &&
    last.status === 'error' &&
    last.error?.kind === 'upload' &&
    last.error.retryable
    ? last.id
    : null
}
import styles from './MessageList.module.css'

/** 距底部小于该值时视为在底部，流式内容增长时跟随 */
const STICKY_THRESHOLD = 40
/** 一次程序化写入 scrollTop 后，scroll 事件的到达延迟上限 */
const SCROLL_EVENT_DELAY = 120
/** 平滑滚动的抑制窗口，需覆盖动画时长（浏览器通常在 300~500ms） */
const SMOOTH_SCROLL_MS = 700
const EMPTY_VERSIONS: MessageVersions = { ids: [], index: -1 }

export const MessageList = ({
  session,
  streaming,
}: {
  session: Session
  streaming: boolean
}) => {
  const t = useTranslate()
  const isMobile = useIsMobile()
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  /** 是否跟随底部：用户手动上滚立即置 false，滚回底部再置 true */
  const followingRef = useRef(true)
  const [showJumpToBottom, setShowJumpToBottom] = useState(false)
  const rafRef = useRef(0)
  /**
   * 程序化滚动的抑制截止时刻。
   * 在此之前的 scroll 事件不算用户意图——否则自动跟随会被自己触发的滚动事件判成"用户上滚"。
   */
  const suppressReleaseUntilRef = useRef(0)
  const restoreScrollRef = useRef<{ messageId: string; top: number } | null>(null)
  const messages = getVisibleMessages(session)
  const [previousVersions, setPreviousVersions] = useState(() =>
    buildMessageVersions(session, new Map())
  )
  const versions = useMemo(
    () => buildMessageVersions(session, previousVersions),
    [session, previousVersions]
  )
  if (versions !== previousVersions) {
    setPreviousVersions(versions)
  }
  const lastMessageId = messages.at(-1)?.id

  /**
   * 立即写到底部（同步，在绘制前）。
   * 会话切换、跨断点切换这类"首次定位"必须用它，否则会先按旧位置绘制一帧。
   */
  const pinToBottom = useCallback(() => {
    const el = scrollRef.current
    if (!el) {
      return
    }
    followingRef.current = true
    // 这次写入会异步触发 scroll 事件，先开抑制窗口，免得被当成用户上滚
    suppressReleaseUntilRef.current = performance.now() + SCROLL_EVENT_DELAY
    el.scrollTop = el.scrollHeight
  }, [])

  /**
   * 跟随底部：合并到下一帧执行。
   *
   * 流式输出时 ResizeObserver 与 Markdown 更新都会触发跟随，
   * 如果每次都同步写 scrollTop，一帧内会写很多次、并和浏览器自身的滚动冲突（"抢滚动"）。
   * 每帧最多写一次即可，视觉上完全连续。
   */
  const followToBottom = useCallback(() => {
    if (!followingRef.current || rafRef.current) {
      return
    }
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = 0
      if (!followingRef.current) {
        return
      }
      const el = scrollRef.current
      if (el) {
        suppressReleaseUntilRef.current = performance.now() + SCROLL_EVENT_DELAY
        el.scrollTop = el.scrollHeight
      }
    })
  }, [])

  useEffect(() => () => window.cancelAnimationFrame(rafRef.current), [])

  /**
   * 对外暴露的滚动入口。
   * `smooth` 只用于"用户主动要求回到底部"这一个场景——全站仅此一处做平滑滚动。
   */
  const scrollToBottom = useCallback(
    (options?: { smooth?: boolean }) => {
      if (options?.smooth) {
        const el = scrollRef.current
        if (!el) {
          return
        }
        followingRef.current = true
        // 平滑滚动会持续几百毫秒、不断触发 scroll，整段都要算作程序化滚动
        suppressReleaseUntilRef.current = performance.now() + SMOOTH_SCROLL_MS
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
        return
      }
      followToBottom()
    },
    [followToBottom]
  )

  // 内容、键盘和输入框高度变化时，继续遵循当前跟随状态。
  useLayoutEffect(() => {
    const content = contentRef.current
    const scroll = scrollRef.current
    if (!content || !scroll) {
      return
    }
    // ResizeObserver 会把 entries 作为首参传入，这里包一层避免被当成 options
    const observer = new ResizeObserver(() => followToBottom())
    observer.observe(content)
    observer.observe(scroll)
    return () => observer.disconnect()
  }, [isMobile, followToBottom])

  // 切换版本后将选择器留在原位置，避免回答长短变化导致操作区跳出视口。
  useLayoutEffect(() => {
    const anchor = restoreScrollRef.current
    const scroll = scrollRef.current
    if (anchor && scroll) {
      const switcher = scroll.querySelector<HTMLElement>(
        `[data-message-version="${CSS.escape(anchor.messageId)}"]`
      )
      if (switcher) {
        scroll.scrollTop += switcher.getBoundingClientRect().top - anchor.top
      }
      restoreScrollRef.current = null
      return
    }
    pinToBottom()
  }, [session.id, lastMessageId, pinToBottom])

  useEffect(closeSearchPanel, [session.id, lastMessageId])

  const selectVersion = useCallback(
    (messageId: string, anchorTop: number) => {
      if (streaming) {
        return
      }
      restoreScrollRef.current = { messageId, top: anchorTop }
      followingRef.current = false
      closeSearchPanel()
      selectMessageVersion(session.id, messageId)
    },
    [session.id, streaming]
  )

  // 跨移动端断点时切换滚动层，并保持输入框及当前阅读位置。
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) {
      return
    }
    if (followingRef.current) {
      pinToBottom()
    }

    /*
     * 判断"用户是否想离开底部"必须依据用户的输入事件，而不是比较 scrollTop。
     * 程序化滚动同样会触发 scroll 事件，用位置差判断会把自动跟随误判成用户上滚，
     * 造成跟随被莫名解除（也就是"滚动抢来抢去"）。
     *
     * 这里只在用户主动向上滚（滚轮向上 / 手指下滑 / 上方向键）时解除跟随，
     * 滚回底部时重新跟随。
     */
    const distanceToBottom = () => el.scrollHeight - el.scrollTop - el.clientHeight

    const releaseFollowing = () => {
      if (!followingRef.current) {
        return
      }
      followingRef.current = false
      setShowJumpToBottom(true)
    }

    /*
     * 判断"这次滚动是不是我们自己发起的"。
     *
     * 只看距离不够：拖动滚动条、中键自动滚动、触控板惯性都可能把内容滚离底部，
     * 它们既不是 wheel 向上、也不是 touch 下移，用事件类型逐一枚举总会漏。
     * 改成记录程序化滚动的抑制窗口——窗口内的滚动事件不算用户意图，
     * 窗口外的滚动一旦离开底部就说明用户确实想离开。
     */
    const onScroll = () => {
      if (distanceToBottom() <= STICKY_THRESHOLD) {
        followingRef.current = true
        setShowJumpToBottom(false)
        return
      }
      if (performance.now() < suppressReleaseUntilRef.current) {
        return
      }
      releaseFollowing()
    }

    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [isMobile, pinToBottom])

  const jumpToBottom = useCallback(() => {
    setShowJumpToBottom(false)
    scrollToBottom({ smooth: true })
  }, [scrollToBottom])

  const lastIndex = messages.length - 1
  const uploadRetryId = getUploadRetryId(messages, streaming)
  return (
    <ScrollToBottomContext.Provider value={scrollToBottom}>
      <div className={styles.root}>
        <div ref={isMobile ? undefined : scrollRef} className={styles.container}>
          <div ref={isMobile ? scrollRef : undefined} className={styles.scroll}>
            {/* 按会话 id 重挂载：切换会话时内容淡入，掩盖滚动定位与后续布局调整造成的位移 */}
            <div key={session.id} ref={contentRef} className={styles.column}>
              {messages.map((message, index) =>
                message.role === 'user' ? (
                  <UserMessage
                    key={message.id}
                    sessionId={session.id}
                    message={message}
                    retryUploadId={uploadRetryId}
                    isFirst={index === 0}
                    isLast={index === lastIndex || index === lastIndex - 1}
                    busy={streaming}
                    versions={versions.get(message.id) ?? EMPTY_VERSIONS}
                    onSelectVersion={selectVersion}
                  />
                ) : (
                  <AssistantMessage
                    key={message.id}
                    sessionId={session.id}
                    message={message}
                    isLast={index === lastIndex}
                    streaming={streaming && index === lastIndex}
                    busy={streaming}
                    versions={versions.get(message.id) ?? EMPTY_VERSIONS}
                    onSelectVersion={selectVersion}
                  />
                )
              )}
            </div>
          </div>
        </div>
        {/*
         * 浮按钮定位在消息区内部（不依赖输入框高度）：
         * 输入区由外层 SessionView 渲染，这样它在"加载中 → 加载完成"之间
         * 始终是同一个 DOM 节点，落位动画不会被打断。
         */}
        <button
          type="button"
          className={clsx(styles.jumpToBottom, showJumpToBottom && styles.jumpToBottomVisible)}
          aria-label={t('scrollToBottom')}
          // 未显示时不响应点击与键盘焦点
          tabIndex={showJumpToBottom ? 0 : -1}
          aria-hidden={!showJumpToBottom}
          onClick={jumpToBottom}
        >
          <IconChevronDownOutline14 />
        </button>
      </div>
    </ScrollToBottomContext.Provider>
  )
}
