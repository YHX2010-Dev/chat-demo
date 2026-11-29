import clsx from 'clsx'
import { useIsMobile } from '../../app/viewport.js'
import { useTranslate } from '../../i18n/index.js'
import type { Session } from '../../services/chat/types.js'
import { Button } from '../base/Button.js'
import { ChatInput } from '../chatInput/ChatInput.js'
import { MessageList } from '../messages/MessageList.js'
import { MobileHeader } from './MobileHeader.js'
import styles from './SessionView.module.css'

/**
 * 会话页：标题栏（移动端为顶栏）+ 消息列表 + 吸底输入框。
 *
 * `session` 为 null 表示内容仍在加载：此时只把消息区换成占位，输入框照常渲染。
 * 关键是"加载中"和"加载完成"共用同一个组件、同一处输入框，
 * 这样 React 不会重建 ChatInput，首页落位动画可以在加载完成后继续跑完，
 * 不会出现"动画没过完就被强行按下"。
 */
export const SessionView = ({
  sessionId,
  session,
  streaming,
  siderCollapsed,
  loadFailed = false,
  onRetry,
}: {
  sessionId: string
  session: Session | null
  streaming: boolean
  siderCollapsed: boolean
  /** 加载失败：显示错误与重试，而不是一直转圈 */
  loadFailed?: boolean
  onRetry?: () => void
}) => {
  const t = useTranslate()
  const isMobile = useIsMobile()
  const title = session ? session.title || t('untitledChat') : ''

  return (
    <div className={styles.view}>
      {isMobile ? (
        <MobileHeader title={title} />
      ) : (
        <div className={styles.header}>
          <div className={clsx(styles.title, siderCollapsed && styles.withCollapsedSider)}>
            {title}
          </div>
        </div>
      )}
      <div className={styles.body}>
        {session ? (
          <MessageList session={session} streaming={streaming} />
        ) : (
          <div className={styles.loadingArea} role="status" aria-live="polite">
            <span className={styles.loadingText}>
              {loadFailed ? t('sessionLoadFailed') : t('sessionLoading')}
            </span>
          </div>
        )}
        {loadFailed && !session && onRetry ? (
          <div className={styles.loadingAction}>
            <Button variant="outlined" size="m" onClick={onRetry}>
              {t('retry')}
            </Button>
          </div>
        ) : null}
      </div>
      <div className={styles.inputContainer}>
        <ChatInput sessionId={sessionId} />
        <div className={styles.caveat}>{t('contentCaveat')}</div>
      </div>
    </div>
  )
}
