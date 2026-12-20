// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useRef, useState } from 'react'
import { conducted, iso, logged, tally, uid } from '../domain/calc'
import { evaluateDailyChecks } from '../domain/events'
import { monthName } from '../constants'
import {
  ensurePushSubscription,
  getActivePushEndpoint,
  getBrowserTimezone,
  getVapidPublicKey,
  isPushSupported,
  removePushSubscription,
  unsubscribeCurrentPush,
  upsertPushSubscription,
} from '../services/push'

async function showSystemNotification(title, body) {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration()
      if (reg?.showNotification) {
        await reg.showNotification(title, { body })
        return
      }
    }
  } catch {
    // Fall back to Notification constructor when ServiceWorkerRegistration.showNotification is unavailable
  }
  try {
    new Notification(title, { body })
  } catch {
    // Android Chrome throws Illegal constructor on direct new Notification(); toast fallback remains active
  }
}

const BASE_TOAST_MS = 6200
const STAGGER_TOAST_MS = 2200
const EXIT_ANIM_MS = 200

export function useNotifications({ user, loadState, dataRef, patch, setDate, setTab }) {
  const [toasts, setToasts] = useState([])
  const [srAlert, setSrAlert] = useState('')
  const [confettiKey, setConfettiKey] = useState(0)
  const [pushSubscribed, setPushSubscribed] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  const recentPastSavesRef = useRef([])
  const toastTimersRef = useRef(new Map())
  const lastExpiryRef = useRef(0)

  useEffect(() => {
    const timers = toastTimersRef.current
    return () => {
      for (const timer of timers.values()) clearTimeout(timer)
      timers.clear()
    }
  }, [])

  const dismissToast = useCallback((id) => {
    const existing = toastTimersRef.current.get(id)
    if (existing) {
      clearTimeout(existing)
      toastTimersRef.current.delete(id)
    }
    if (toastTimersRef.current.has(`rm:${id}`)) return
    setToasts((t) => t.map((q) => (q.id === id ? { ...q, leaving: true } : q)))
    const rmTimer = setTimeout(() => {
      toastTimersRef.current.delete(`rm:${id}`)
      setToasts((t) => t.filter((q) => q.id !== id))
    }, EXIT_ANIM_MS)
    toastTimersRef.current.set(`rm:${id}`, rmTimer)
  }, [])

  const notify = useCallback(
    (title, body, go, opts = {}) => {
      const id = uid()
      const severity = opts.severity || 'info'
      const icon = opts.icon || (severity === 'bad' ? '✕' : severity === 'warn' ? '!' : severity === 'good' ? '✓' : 'ℹ')
      const nowMs = Date.now()
      const minNextExpiry = nowMs + BASE_TOAST_MS
      const targetExpiry =
        lastExpiryRef.current >= minNextExpiry - STAGGER_TOAST_MS
          ? lastExpiryRef.current + STAGGER_TOAST_MS
          : minNextExpiry
      lastExpiryRef.current = targetExpiry
      const durationMs = Math.max(BASE_TOAST_MS, targetExpiry - nowMs)

      setToasts((t) => [
        ...t,
        {
          id,
          title,
          body,
          go,
          severity,
          icon,
          durationMs,
          leaving: false,
          actionLabel: opts.actionLabel || null,
          actionFn: opts.actionFn || null,
        },
      ])
      const timer = setTimeout(() => dismissToast(id), durationMs)
      toastTimersRef.current.set(id, timer)
      if (severity === 'warn' || severity === 'bad') {
        setSrAlert(`${title}. ${body}`)
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('att:scene-pulse', { detail: { kind: 'toast', severity } }))
      }
      if (!opts.skipSystem) void showSystemNotification(title, body)
    },
    [dismissToast]
  )

  const recordEvents = useCallback(
    (events, actionDateFallback = null) => {
      if (!events || events.length === 0) return
      const muted = Boolean(dataRef.current?.prefs?.muteCelebrations)
      const nowTs = Date.now()
      const entries = events.map((ev) => ({
        id: uid(),
        type: ev.type,
        severity: ev.severity || 'info',
        icon: ev.icon || 'ℹ',
        title: ev.title,
        body: ev.body,
        actionDate: ev.actionDate || actionDateFallback || null,
        ts: nowTs,
        read: false,
      }))
      patch((n) => {
        const prefs = (n.prefs ||= {})
        prefs.notifications = [...entries, ...(prefs.notifications || [])].slice(0, 30)
        return n
      })
      for (const ev of events) {
        if (ev.celebrate && muted) continue
        const targetDate = ev.actionDate || actionDateFallback
        notify(
          ev.title,
          ev.body,
          targetDate
            ? () => {
                setDate(targetDate)
                setTab('log')
              }
            : undefined,
          { severity: ev.severity, icon: ev.icon }
        )
        if (ev.celebrate === 'confetti') {
          setConfettiKey((k) => k + 1)
        }
      }
    },
    [dataRef, notify, patch, setDate, setTab]
  )

  const syncPushSubscription = useCallback(async () => {
    if (!user || !isPushSupported() || !getVapidPublicKey()) return false
    if (Notification.permission !== 'granted') return false
    const serialized = await ensurePushSubscription()
    if (!serialized) return false
    const tz = getBrowserTimezone()
    const existing = dataRef.current?.prefs?.pushSubscriptions || []
    const alreadySaved = existing.some(
      (s) =>
        s?.endpoint === serialized.endpoint &&
        s?.keys?.p256dh === serialized.keys.p256dh &&
        s?.keys?.auth === serialized.keys.auth
    )
    const needsTzUpdate = dataRef.current?.prefs?.timezone !== tz
    if (!alreadySaved || needsTzUpdate || dataRef.current?.prefs?.pushEnabled === false) {
      patch((n) => {
        const prefs = (n.prefs ||= {})
        prefs.pushEnabled = true
        prefs.timezone = tz
        prefs.pushSubscriptions = upsertPushSubscription(prefs.pushSubscriptions, serialized)
        return n
      })
    }
    setPushSubscribed(true)
    return true
  }, [user, dataRef, patch])

  useEffect(() => {
    if (!user || loadState !== 'ready') {
      setPushSubscribed(false)
      return
    }
    const tz = getBrowserTimezone()
    if (dataRef.current?.prefs && dataRef.current.prefs.timezone !== tz) {
      patch((n) => {
        ;(n.prefs ||= {}).timezone = tz
        return n
      })
    }
    if (!isPushSupported() || !getVapidPublicKey()) return
    let cancelled = false
    void getActivePushEndpoint().then((ep) => {
      if (cancelled) return
      const saved = (dataRef.current?.prefs?.pushSubscriptions || []).some((s) => s?.endpoint === ep)
      setPushSubscribed(Boolean(ep && saved && Notification.permission === 'granted'))
      if (Notification.permission === 'granted' && dataRef.current?.prefs?.pushEnabled !== false && (!ep || !saved)) {
        void syncPushSubscription().catch(() => {})
      }
    })
    return () => {
      cancelled = true
    }
  }, [user, loadState, dataRef, patch, syncPushSubscription])

  const askPerm = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return
    setPushBusy(true)
    try {
      const perm = await Promise.resolve(Notification.requestPermission())
      if (perm === 'granted' && user && getVapidPublicKey() && isPushSupported()) {
        const ok = await syncPushSubscription()
        if (ok) {
          notify(
            'Push alerts enabled',
            'You will receive daily attendance reminders even when the app is closed.',
            undefined,
            {
              severity: 'good',
              icon: '✓',
              skipSystem: true,
            }
          )
        }
      } else if (perm === 'granted') {
        notify('Browser alerts enabled', 'Reminders will show while Attendance Tracker is open.', undefined, {
          severity: 'good',
          icon: '✓',
          skipSystem: true,
        })
      } else if (perm === 'denied') {
        notify(
          'Notifications blocked',
          'Enable notifications in your browser site settings to receive alerts.',
          undefined,
          {
            severity: 'warn',
            icon: '!',
            skipSystem: true,
          }
        )
      }
    } catch {
      notify('Could not enable alerts', 'Check your browser notification permissions and try again.', undefined, {
        severity: 'warn',
        icon: '!',
        skipSystem: true,
      })
    } finally {
      setPushBusy(false)
      setToasts((t) => [...t])
    }
  }, [user, syncPushSubscription, notify])

  const disablePush = useCallback(async () => {
    setPushBusy(true)
    try {
      const endpoint = await unsubscribeCurrentPush()
      patch((n) => {
        const prefs = (n.prefs ||= {})
        const nextList = removePushSubscription(prefs.pushSubscriptions, endpoint)
        prefs.pushSubscriptions = nextList
        if (nextList.length === 0) prefs.pushEnabled = false
        return n
      })
      setPushSubscribed(false)
      notify('Push alerts paused', 'This device will no longer receive background push reminders.', undefined, {
        severity: 'info',
        icon: 'ℹ',
        skipSystem: true,
      })
    } finally {
      setPushBusy(false)
    }
  }, [patch, notify])

  // Evening prompt, tomorrow tip, unmarked-days reminder, and monthly report (runs only while app is open).
  useEffect(() => {
    if (!user || loadState !== 'ready') return undefined
    const tick = () => {
      const d = dataRef.current
      const y = d?.years.find((q) => q.id === d.activeId) || d?.years.find((q) => !q.archived) || d?.years[0]
      if (!y || y.archived) return
      const now = new Date(),
        today = iso(now)
      const reminderHour = Number.isFinite(Number(d?.prefs?.reminderHour)) ? Number(d.prefs.reminderHour) : 18
      const held = y.subjects.reduce((a, s) => a + conducted(y, today, s.id), 0)
      if (
        now.getHours() >= reminderHour &&
        today >= y.start &&
        today <= y.end &&
        held > 0 &&
        !logged(y.records[today]) &&
        d.prefs?.lastPrompt !== today
      ) {
        patch((n) => {
          ;(n.prefs ||= {}).lastPrompt = today
          return n
        })
        notify(
          'How was today?',
          `You had ${held} classes. Log what you attended, or mark a holiday.`,
          () => {
            setDate(today)
            setTab('log')
          },
          { severity: 'info', icon: 'ℹ' }
        )
      }
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1),
        ym = iso(prev).slice(0, 7),
        key = y.id + ym
      if (
        iso(new Date(now.getFullYear(), now.getMonth(), 0)) >= y.start &&
        ym <= y.end.slice(0, 7) &&
        !d.prefs?.reported?.[key]
      ) {
        const rows = tally(y, (x) => x.startsWith(ym), today),
          c = rows.reduce((a, r) => a + r.cond, 0),
          a = rows.reduce((q, r) => q + r.att, 0)
        patch((n) => {
          ;((n.prefs ||= {}).reported ||= {})[key] = true
          return n
        })
        notify(
          `${monthName(ym)} report is ready`,
          c ? `You attended ${a} of ${c} classes (${((a / c) * 100).toFixed(1)}%).` : 'No classes were logged.',
          () => setTab('reports'),
          { severity: 'info', icon: '▤' }
        )
      }
      const shownMap = d.prefs?.shownEvents?.[y.id] || {}
      const daily = evaluateDailyChecks({ year: y, today, nowHour: now.getHours(), shownMap })
      if (daily.shownKeys.length > 0) {
        patch((n) => {
          const map = (((n.prefs ||= {}).shownEvents ||= {})[y.id] ||= {})
          daily.shownKeys.forEach((k) => {
            map[k] = true
          })
          return n
        })
        recordEvents(daily.events)
      }
    }
    tick()
    const id = setInterval(tick, 60000)
    return () => clearInterval(id)
  }, [user, loadState, dataRef, notify, patch, recordEvents, setDate, setTab])

  return {
    toasts,
    dismissToast,
    srAlert,
    confettiKey,
    recentPastSavesRef,
    notify,
    recordEvents,
    askPerm,
    disablePush,
    pushSubscribed,
    pushBusy,
    pushSupported: isPushSupported(),
    hasVapidKey: Boolean(getVapidPublicKey()),
  }
}
