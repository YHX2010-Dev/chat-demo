import clsx from 'clsx'
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslate } from '../../i18n/index.js'
import { useIsMobile } from '../../app/viewport.js'
import { IconCloseOutline16 } from './icons.js'
import { IconButton } from './IconButton.js'
import styles from './Modal.module.css'

/** 当前打开的弹窗，后打开的在末尾；叠放时 Esc 只关闭最上层 */
const openModals: object[] = []

/** 退场动画时长，需与 Modal.module.css 的 overlayLeave / dialogLeave / sheetLeave 一致 */
const EXIT_MS = 240

/** 遮罩 + 居中卡片，Esc / 点遮罩关闭 */
export const Modal = ({
  title,
  children,
  footer,
  closable = false,
  className,
  mainClassName,
  /** 移动端改为从底部弹出的面板；桌面端仍居中显示 */
  mobileSheet = false,
  onClose,
}: {
  title: ReactNode
  children?: ReactNode
  footer?: ReactNode
  /** 标题栏右侧显示关闭按钮 */
  closable?: boolean
  className?: string
  /** 内容区的 class */
  mainClassName?: string
  mobileSheet?: boolean
  onClose: () => void
}) => {
  const t = useTranslate()
  const isMobile = useIsMobile()
  const sheet = mobileSheet && isMobile
  const titleId = useId()
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  /*
   * 退场：先播放淡出/缩小，动画结束后再通知父组件卸载。
   * 父组件是条件渲染的，直接调用 onClose 会让弹窗"啪"地消失，没有收起的余地。
   *
   * 移动端底部面板没有位移动画，等满 240ms 只会让人觉得卡，直接卸载即可。
   */
  const [leaving, setLeaving] = useState(false)
  const leavingRef = useRef(false)
  const closeTimer = useRef(0)
  const exitMs = sheet ? 0 : EXIT_MS
  const requestClose = useCallback(() => {
    if (leavingRef.current) {
      return
    }
    leavingRef.current = true
    setLeaving(true)
    closeTimer.current = window.setTimeout(() => onCloseRef.current(), exitMs)
  }, [exitMs])
  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  useEffect(() => {
    const token = {}
    openModals.push(token)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && openModals.at(-1) === token) {
        requestClose()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      openModals.splice(openModals.indexOf(token), 1)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [requestClose])

  return createPortal(
    <div
      className={clsx(styles.overlay, sheet && styles.overlaySheet, leaving && styles.overlayLeaving)}
      onMouseDown={(event) => event.target === event.currentTarget && requestClose()}
    >
      <div
        className={clsx(
          styles.content,
          className,
          sheet && styles.sheet,
          leaving && (sheet ? styles.sheetLeaving : styles.contentLeaving)
        )}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className={styles.header}>
          <div id={titleId} className={styles.title}>
            {title}
          </div>
          {closable ? (
            <IconButton
              className={styles.close}
              tone="primary"
              icon={<IconCloseOutline16 />}
              aria-label={t('close')}
              onClick={requestClose}
            />
          ) : null}
        </div>
        {children ? <div className={clsx(styles.main, mainClassName)}>{children}</div> : null}
        {footer ? <div className={styles.footer}>{footer}</div> : null}
      </div>
    </div>,
    document.body
  )
}
