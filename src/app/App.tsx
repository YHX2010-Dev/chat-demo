import clsx from 'clsx'
import { useEffect, useLayoutEffect } from 'react'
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
import { MobileSider, Sider } from '../components/sider/Sider.js'
import { addOverlayLayer, removeOverlayLayer } from './overlayLayers.js'
import styles from './App.module.css'

export const App = () => {
  const t = useTranslate()
  const isMobile = useIsMobile()
  const locale = useSettings((state) => state.locale)
  // 移动端侧边栏以独立抽屉管理开合状态
  const siderCollapsed = useSettings((state) => state.siderCollapsed) && !isMobile
  const mobileSiderOpen = useMobileSider((state) => state.open)
  const mobileSiderClosing = useMobileSider((state) => state.closing)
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
   * 移动端抽屉打开时让聊天区后退（缩小 + 压暗），抽屉才像是浮在上面。
   *
   * 用 useLayoutEffect 而不是 useEffect：后者在绘制之后才执行，
   * 后退动画会比抽屉晚一帧起步。
   *
   * 抽屉进入退场阶段（closing）就立刻撤销标记，
   * 让放大与滑出同时开始，而不是等抽屉彻底消失才放大。
   *
   * 设置面板的那一份由 Modal 自己维护（它的生命周期只有它知道），
   * 两者用不同属性名，互不覆盖。
   */
  /*
   * 移动端抽屉打开时让聊天区后退（缩小 + 压暗），抽屉才像是浮在上面。
   * 抽屉进入退场阶段（closing）就立刻撤销，让放大与滑出同时开始。
   * 与设置面板共用一层计数，两者交接时背景不会闪回原大小。
   */
  useLayoutEffect(() => {
    const occluded = isMobile && mobileSiderOpen && !mobileSiderClosing
    if (!occluded) {
      removeOverlayLayer('sider')
      return
    }
    addOverlayLayer('sider')
    return () => removeOverlayLayer('sider')
  }, [isMobile, mobileSiderOpen, mobileSiderClosing])

  useEffect(() => {
    void initChat()
    // 首次打开先在设置里输入 API Key
    ensureApiKey()
  }, [])

  return (
    <>
      {/*
       * 设置面板把整个应用（含边栏）一起缩小后退，
       * 缩小后的 frame 外面需要一层暗底才看得出层次；
       * 这层必须放在 frame 之外，否则会跟着一起缩小。
       */}
      <div className={styles.backdrop} aria-hidden />
      {/*
       * 移动端抽屉放在 frame 之外：主界面打开抽屉时会缩小后退，
       * 抽屉若在 frame 内会跟着一起缩放位移，就贴不住屏幕左边缘了。
       */}
      {isMobile ? <MobileSider /> : null}
      <div ref={frameRef} className={styles.frame}>
        {/*
         * 弹层打开时压暗背景的底层。
         * 放在 main 之前、且不设 z-index，靠文档顺序落在聊天区之下，
         * 这样后退后的聊天区是浮在暗底上的，圆角与阴影才看得出层次。
         */}
        <div className={styles.scrim} aria-hidden />
        {/* 侧栏保持挂载，用类名驱动宽度动画；直接卸载会瞬间消失，没有过渡过程 */}
        {isMobile ? null : (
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
