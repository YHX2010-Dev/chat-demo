import clsx from 'clsx'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslate } from '../../i18n/index.js'
import { addOverlayLayer, removeOverlayLayer } from '../../app/overlayLayers.js'
import { useIsMobile } from '../../app/viewport.js'
import { IconCloseOutline16 } from './icons.js'
import { IconButton } from './IconButton.js'
import styles from './Modal.module.css'

/** 当前打开的弹窗，后打开的在末尾；叠放时 Esc 只关闭最上层 */
const openModals: object[] = []

/** 桌面弹窗退场时长，需与 overlayLeave / dialogLeave 一致（--ds-duration-panel） */
const EXIT_MS = 300
/** 移动端底部面板退场时长，需与 --ds-duration-sheet 一致（与抽屉同档） */
const SHEET_EXIT_MS = 330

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
  /**
   * 是否可见。默认 true（挂载即显示）。
   * 传 false 时组件保持挂载但 display:none ——
   * 供需要预挂载、消除首次打开渲染开销的场景使用。
   */
  open = true,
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
  open?: boolean
  onClose: () => void
}) => {
  const t = useTranslate()
  const isMobile = useIsMobile()
  const sheet = mobileSheet && isMobile
  const titleId = useId()
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  /*
   * 面板的进出用「过渡」而不是 keyframes 动画：
   * 过渡是可重定向的——滑到一半反向时从当前位置继续，而不是跳回起点重来；
   * keyframes 会从头播，看起来就是硬切。
   *
   * 过渡需要有「起点」才会插值。这里先强制读一次布局，把「收起」状态
   * 落定到样式系统，再同帧翻成展开——不用 rAF 排队，
   * 省掉一帧的启动延迟，实际时长才能贴近设计值。
   */
  const [entered, setEntered] = useState(false)
  const sheetRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!sheet || !open) {
      return
    }
    void sheetRef.current?.getBoundingClientRect()
    setEntered(true)
  }, [sheet, open])

  /*
   * 底部面板打开期间，让背后的内容同步后退（缩小 + 压暗）。
   *
   * 标记由 Modal 自己维护而不是由父组件的 open 状态驱动：
   * 父组件要等退场动画结束才认为弹窗关闭，若由它驱动，
   * 背景要等面板滑完了才开始放大，看起来就是"晚一步"。
   */
  useLayoutEffect(() => {
    if (!sheet || !open) {
      return
    }
    addOverlayLayer('sheet')
    return () => removeOverlayLayer('sheet')
  }, [sheet, open])

  /*
   * 退场：先播放淡出/缩小，动画结束后再通知父组件卸载。
   * 父组件是条件渲染的，直接调用 onClose 会让弹窗"啪"地消失，没有收起的余地。
   */
  const [leaving, setLeaving] = useState(false)
  const leavingRef = useRef(false)
  const closeTimer = useRef(0)
  const exitMs = sheet ? SHEET_EXIT_MS : EXIT_MS
  const requestClose = useCallback(() => {
    if (leavingRef.current) {
      return
    }
    /*
     * 退场一开始就撤掉遮挡标记：背景放大与面板滑出同时进行。
     * 等面板滑完再撤会让页面停顿一下才回弹。
     */
    removeOverlayLayer('sheet')
    // 面板只是把「展开」翻回「收起」，过渡会从当前位置反向播放
    setEntered(false)
    leavingRef.current = true
    setLeaving(true)
    closeTimer.current = window.setTimeout(() => onCloseRef.current(), exitMs)
  }, [exitMs])
  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  /*
   * 预挂载场景：不可见时复位成收起状态并清掉退场标记，
   * 否则下一次打开会以「正在退场」的样子出现。
   */
  useLayoutEffect(() => {
    if (!open) {
      setEntered(false)
      return
    }
    leavingRef.current = false
    setLeaving(false)
  }, [open])

  /*
   * Esc 只关闭当前可见的最上层弹窗。
   * 预挂载的弹窗不可见时不能参与排队——否则它会被当成"最上层"，
   * 在没有其它弹窗时按 Esc 会去关闭一个看不见的弹窗。
   */
  useEffect(() => {
    if (!open) {
      return
    }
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
  }, [requestClose, open])

  return createPortal(
    <div
      className={clsx(
        styles.overlay,
        sheet && styles.overlaySheet,
        leaving && styles.overlayLeaving,
        // 预挂载时不可见：保留挂载、不占位、不拦截点击
        !open && styles.hidden
      )}
      onMouseDown={(event) => event.target === event.currentTarget && requestClose()}
    >
      <div
        ref={sheetRef}
        className={clsx(
          styles.content,
          className,
          sheet && styles.sheet,
          sheet && entered && styles.sheetEntered,
          !sheet && leaving && styles.contentLeaving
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
