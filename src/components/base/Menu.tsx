import clsx from 'clsx'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useAnchoredPosition, useDismiss } from './anchored.js'
import styles from './Menu.module.css'

export type MenuOption = {
  key: string
  label: string
  icon: ReactNode
  danger?: boolean
  onSelect: () => void
}

/** 点击触发，向下展开；点外部或 Esc 关闭 */
export const Menu = ({
  options,
  children,
}: {
  options: MenuOption[]
  children: (props: { open: boolean; toggle: () => void }) => ReactNode
}) => {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  // 左侧对齐并再左移 5px，让菜单文字与触发元素图标对齐
  const { anchorRef, floatingRef, position } = useAnchoredPosition<HTMLSpanElement, HTMLDivElement>(
    open,
    { align: 'start', alignOffset: -5, offset: 4 }
  )
  useDismiss(open, [anchorRef, floatingRef], close)

  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])

  /*
   * 打开后把焦点交给第一项：
   * 菜单项是可聚焦的按钮，键盘用户才能用 Tab / 方向键进入并选择，
   * 否则 role="menuitem" 对键盘只是"看得见、够不着"。
   */
  useEffect(() => {
    if (open) {
      itemRefs.current[0]?.focus()
      return
    }
    itemRefs.current = []
    /*
     * 关闭后焦点会随菜单项一起消失、落到 body。若此时焦点已经丢了，
     * 就还给触发按钮；点外部关闭时焦点通常在别的元素上，不去抢。
     */
    if (document.activeElement === document.body) {
      anchorRef.current?.querySelector('button')?.focus()
    }
  }, [open, anchorRef])

  /** 上下方向键在菜单项之间循环移动焦点，Esc 由 useDismiss 处理 */
  const onMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return
    }
    const items = itemRefs.current.filter((item): item is HTMLButtonElement => item !== null)
    if (items.length === 0) {
      return
    }
    event.preventDefault()
    // 从触发元素进入菜单时焦点还不在菜单项上，按下键直接落到首项/尾项
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    const next =
      current === -1
        ? event.key === 'ArrowDown'
          ? 0
          : items.length - 1
        : (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
    items[next]?.focus()
  }

  return (
    <>
      <span ref={anchorRef} className={styles.anchor}>
        {children({ open, toggle: () => setOpen((value) => !value) })}
      </span>
      {open
        ? createPortal(
            <div
              ref={floatingRef}
              className={styles.menu}
              style={position ?? undefined}
              role="menu"
              onKeyDown={onMenuKeyDown}
            >
              {options.map((option, index) => (
                <button
                  key={option.key}
                  ref={(node) => {
                    itemRefs.current[index] = node
                  }}
                  type="button"
                  role="menuitem"
                  className={clsx(styles.option, option.danger && styles.danger)}
                  onClick={() => {
                    setOpen(false)
                    option.onSelect()
                  }}
                >
                  <span className={styles.icon}>{option.icon}</span>
                  {option.label}
                </button>
              ))}
            </div>,
            document.body
          )
        : null}
    </>
  )
}
