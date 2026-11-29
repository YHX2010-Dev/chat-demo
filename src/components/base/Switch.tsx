import clsx from 'clsx'
import styles from './Switch.module.css'

/** 开关：iOS 风格轨道 + 滑块，开启时用强调色填充 */
export const Switch = ({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  /** 无障碍名称；视觉上不显示 */
  label: string
  disabled?: boolean
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    className={clsx(styles.switch, checked && styles.on)}
    onClick={() => onChange(!checked)}
  >
    <span className={styles.thumb} />
  </button>
)
