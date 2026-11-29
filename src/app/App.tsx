import clsx from 'clsx'
import { useEffect } from 'react'
import { useTranslate } from '../i18n/index.js'
import { useSettings } from '../services/settings.js'
import { useIsMobile, useMobileViewport, usePreventPageScroll } from './viewport.js'
import { useComposerTransition } from './useComposerTransition.js'
import {
  bindChatPersistence,
  initChat,
  retrySaveSessions,
  selectSession,
  useChatStore,
} from '../services/chat/store.js'
import { SearchPanel } from '../components/search/SearchPanel.js'
import { closeSearchPanel } from '../components/search/searchPanelState.js'
import { SessionView } from '../components/session/SessionView.js'
import { MobileHeader } from '../components/session/MobileHeader.js'
import { Welcome } from '../components/session/Welcome.js'
import { ensureApiKey } from '../components/settings/settingsDialogState.js'
import { SettingsDialog } from '../components/settings/SettingsDialog.js'
import { Toast } from '../components/base/Toast.js'
import { showToast } from '../components/base/toastState.js'
import { onUploadNotice } from '../services/attachments.js'
import { Button } from '../components/base/Button.js'
import { stopReadAloud } from '../services/speech/readAloud.js'
import { CollapsedSider } from '../components/sider/CollapsedSider.js'
import { closeMobileSider, useMobileSider } from '../components/sider/mobileSiderState.js'
import { useSettingsDialog } from '../components/settings/settingsDialogState.js'
import { MobileSider, Sider } from '../components/sider/Sider.js'
import styles from './App.module.css'

export const App = () => {
  const t = useTranslate()
  const isMobile = useIsMobile()
  const locale = useSettings((state) => state.locale)
  // 移动端侧边栏以独立抽屉管理开合状态
  const siderCollapsed = useSettings((state) => state.siderCollapsed) && !isMobile
  const mobileSiderOpen = useMobileSider((state) => state.open)
  const settingsOpen = useSettingsDialog((state) => state.open)
  const ready = useChatStore((state) => state.ready)
  const initError = useChatStore((state) => state.initError)
  const saveError = useChatStore((state) => Object.values(state.sessionSaveErrors).some(Boolean))
  const importingHistory = useChatStore((state) => state.importingHistory)
  const session = useChatStore((state) =>
    state.activeId !== null && Object.hasOwn(state.sessionCache, state.activeId)
      ? state.sessionCache[state.activeId]
      : undefined
  )
  const sessionLoadError = useChatStore((state) =>
    state.activeId === null ? false : state.sessionLoadErrors[state.activeId] === true
  )
  const frameRef = useMobileViewport(isMobile)
  const streaming = useChatStore((state) =>
    state.activeId === null ? false : Object.hasOwn(state.streaming, state.activeId)
  )
  const activeId = useChatStore((state) => state.activeId)

  usePreventPageScroll(isMobile)
  // 首页输入框滑到会话底部输入框位置的过渡
  useComposerTransition(activeId)

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  // 文件数、存储空间达到上限时，附件上只显示「上传失败」，原因用 toast 说明
  useEffect(() => onUploadNotice(showToast), [])
  useEffect(bindChatPersistence, [])

  // 搜索结果面板只属于当前会话
  useEffect(closeSearchPanel, [activeId])
  // 切换会话时停止朗读
  useEffect(stopReadAloud, [activeId])
  // 移动端选中会话、切换布局后收起抽屉
  useEffect(closeMobileSider, [activeId, isMobile])

  /*
   * 移动端弹层（抽屉 / 设置面板）打开时，把底层内容标记为"被遮挡"：
   * 由 CSS 让聊天区整体后退一点并压暗背景，弹层才像是浮在上面而不是贴在同一层。
   * 设置面板优先——从抽屉里打开设置时，抽屉正在收起，层次应以面板为准。
   */
  useEffect(() => {
    const occluded = !isMobile ? null : settingsOpen ? 'dialog' : mobileSiderOpen ? 'sider' : null
    if (occluded) {
      document.body.setAttribute('data-ds-occluded', occluded)
    } else {
      document.body.removeAttribute('data-ds-occluded')
    }
    return () => document.body.removeAttribute('data-ds-occluded')
  }, [isMobile, mobileSiderOpen, settingsOpen])

  useEffect(() => {
    void initChat()
    // 首次打开先在设置里输入 API Key
    ensureApiKey()
  }, [])

  return (
    <>
      <div ref={frameRef} className={styles.frame}>
        {/*
         * 弹层打开时压暗背景的底层。
         * 放在 main 之前、且不设 z-index，靠文档顺序落在聊天区之下，
         * 这样后退后的聊天区是浮在暗底上的，圆角与阴影才看得出层次。
         */}
        <div className={styles.scrim} aria-hidden />
        {/* 侧栏保持挂载，用类名驱动宽度动画；直接卸载会瞬间消失，没有过渡过程 */}
        {isMobile ? (
          <MobileSider />
        ) : (
          <div
            className={clsx(styles.siderSlot, siderCollapsed && styles.siderSlotCollapsed)}
            // 收起后不可聚焦、不可点击，避免键盘 Tab 进入被裁切的侧栏
            {...{ inert: siderCollapsed ? '' : undefined }}
            aria-hidden={siderCollapsed || undefined}
          >
            <Sider />
          </div>
        )}
        <main className={styles.main}>
          {saveError ? (
            <div className={styles.saveError} role="alert">
              <span>{t('sessionSaveFailed')}</span>
              <Button
                variant="outlined"
                size="s"
                disabled={importingHistory}
                onClick={retrySaveSessions}
              >
                {t('retry')}
              </Button>
            </div>
          ) : null}
          <div className={styles.content}>
            {siderCollapsed ? <CollapsedSider /> : null}
            {!ready ? (
              <div className={styles.loadingView}>
                {isMobile ? <MobileHeader /> : null}
                <div className={styles.loadingState} role="status" aria-live="polite">
                  <span>{initError ? t('sessionListLoadFailed') : t('sessionLoading')}</span>
                  {initError ? (
                    <Button variant="outlined" size="m" onClick={() => void initChat()}>
                      {t('retry')}
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : activeId !== null ? (
              /*
               * 打开会话后立刻挂载会话页，内容未就绪时由 SessionView 自己显示占位。
               * 这样输入框始终是同一个节点，从首页滑下来的动画不会被中途打断。
               */
              <SessionView
                sessionId={activeId}
                session={session ?? null}
                streaming={streaming}
                siderCollapsed={siderCollapsed}
                loadFailed={sessionLoadError}
                onRetry={() => selectSession(activeId)}
              />
            ) : (
              <Welcome />
            )}
          </div>
        </main>
        <SearchPanel />
      </div>
      <SettingsDialog />
      <Toast />
    </>
  )
}
