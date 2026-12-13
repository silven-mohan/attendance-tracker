// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useRef, useState } from 'react'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { mergeUserData } from '../domain/calc'
import { requiresEmailVerification } from '../services/authHelpers'
import { auth } from '../services/firebase'
import { load, save, subscribeUser } from '../services/persistence'

const EMPTY_DOC = { years: [], activeId: null, prefs: { season: 'auto', tone: 'auto' }, rev: 0 }

export function useUserSync() {
  const [user, setUser] = useState(undefined)
  const [emailVerified, setEmailVerified] = useState(false)
  const [data, setData] = useState(null)
  const [loadState, setLoadState] = useState('loading')
  const [loadError, setLoadError] = useState('')
  const [syncState, setSyncState] = useState(() =>
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'saved'
  )
  const [syncError, setSyncError] = useState('')

  const dataRef = useRef(data)
  const userRef = useRef(user)
  useEffect(() => {
    dataRef.current = data
    userRef.current = user
  }, [data, user])

  const baseRef = useRef(null)
  const dirtyRef = useRef(false)
  const saveGenRef = useRef(0)
  const timerRef = useRef(null)
  const inFlightRef = useRef(null)

  const loadUserDoc = useCallback(async (uidToLoad) => {
    setLoadState('loading')
    setLoadError('')
    try {
      const docData = await load(uidToLoad)
      if (userRef.current?.uid !== uidToLoad) return
      const initial = docData || structuredClone(EMPTY_DOC)
      baseRef.current = structuredClone(initial)
      dirtyRef.current = false
      setData(initial)
      setLoadState('ready')
      setSyncState(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'saved')
      setSyncError('')
    } catch (err) {
      if (userRef.current?.uid !== uidToLoad) return
      setLoadError(err?.message || 'Could not load your attendance data.')
      setLoadState('error')
    }
  }, [])

  const commitSave = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    const activeUser = userRef.current
    const localSnap = dataRef.current ? structuredClone(dataRef.current) : null
    if (!activeUser || !localSnap || !dirtyRef.current) return
    if (inFlightRef.current) {
      await inFlightRef.current
      if (!dirtyRef.current) return
    }
    const genAtStart = saveGenRef.current
    const baseSnap = baseRef.current ? structuredClone(baseRef.current) : null
    setSyncState(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'saving')
    setSyncError('')

    const p = (async () => {
      try {
        const res = await save(activeUser.uid, localSnap, baseSnap)
        if (userRef.current?.uid !== activeUser.uid) return
        if (res.queuedOffline) {
          if (saveGenRef.current === genAtStart) {
            dirtyRef.current = false
            setSyncState('offline')
          }
          res.pending
            ?.then(() => {
              if (userRef.current?.uid !== activeUser.uid) return
              baseRef.current = structuredClone(res.data)
              if (!dirtyRef.current) setSyncState(navigator.onLine === false ? 'offline' : 'saved')
            })
            .catch((err) => {
              if (userRef.current?.uid !== activeUser.uid) return
              setSyncState('error')
              setSyncError(err?.message || 'Could not sync offline changes.')
            })
          return
        }
        baseRef.current = structuredClone(res.data)
        if (saveGenRef.current === genAtStart) {
          dirtyRef.current = false
          if (JSON.stringify(res.data) !== JSON.stringify(localSnap)) {
            setData(res.data)
          }
          setSyncState(navigator.onLine === false ? 'offline' : 'saved')
        } else {
          setData((cur) => (cur ? mergeUserData(localSnap, cur, res.data) : cur))
        }
      } catch (err) {
        if (userRef.current?.uid !== activeUser.uid) return
        setSyncState('error')
        setSyncError(err?.message || 'Could not save changes.')
      }
    })()
    inFlightRef.current = p
    try {
      await p
    } finally {
      if (inFlightRef.current === p) inFlightRef.current = null
    }
  }, [])

  const flushSave = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (dirtyRef.current) return commitSave()
    return inFlightRef.current || Promise.resolve()
  }, [commitSave])

  useEffect(
    () =>
      onAuthStateChanged(auth, async (u) => {
        if (timerRef.current) {
          clearTimeout(timerRef.current)
          timerRef.current = null
        }
        dirtyRef.current = false
        setUser(u)
        setEmailVerified(Boolean(u?.emailVerified))
        if (!u) {
          baseRef.current = null
          setData(null)
          setLoadState('ready')
          setLoadError('')
          setSyncError('')
          return
        }
        if (requiresEmailVerification(u)) {
          baseRef.current = null
          setData(null)
          setLoadState('unverified')
          setLoadError('')
          setSyncError('')
          return
        }
        await loadUserDoc(u.uid)
      }),
    [loadUserDoc]
  )

  const uid = user?.uid
  useEffect(() => {
    if (!uid || loadState !== 'ready') return undefined
    return subscribeUser(
      uid,
      ({ data: remote, hasPendingWrites }) => {
        if (!remote) return
        const remoteStr = JSON.stringify(remote)
        const baseStr = JSON.stringify(baseRef.current)
        if (remoteStr !== baseStr) {
          if (!dirtyRef.current) {
            baseRef.current = structuredClone(remote)
            setData(remote)
          } else if (dataRef.current) {
            const merged = mergeUserData(baseRef.current, dataRef.current, remote)
            baseRef.current = structuredClone(remote)
            setData(merged)
          }
        }
        if (!dirtyRef.current) {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) setSyncState('offline')
          else if (hasPendingWrites) setSyncState('saving')
          else setSyncState('saved')
        }
      },
      () => {
        // Ignore transient listener errors while offline; explicit load/save handles user feedback
      }
    )
  }, [uid, loadState])

  useEffect(() => {
    if (!user || !data || !dirtyRef.current) return undefined
    timerRef.current = setTimeout(() => {
      void commitSave()
    }, 600)
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [data, user, commitSave])

  useEffect(() => {
    const onOffline = () => setSyncState('offline')
    const onOnline = () => {
      if (dirtyRef.current) void commitSave()
      else setSyncState((s) => (s === 'offline' ? 'saved' : s))
    }
    const onPageHide = () => {
      void flushSave()
    }
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [commitSave, flushSave])

  const patch = useCallback((f) => {
    dirtyRef.current = true
    saveGenRef.current += 1
    setSyncState(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'saving')
    setSyncError('')
    setData((d) => (d ? f(structuredClone(d)) : d))
  }, [])

  const handleSignOut = useCallback(async () => {
    try {
      await Promise.race([flushSave(), new Promise((r) => setTimeout(r, 1500))])
    } catch {
      // Proceed with sign-out even if remote flush fails offline
    }
    await signOut(auth)
  }, [flushSave])

  const prepareDeleteAccount = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    dirtyRef.current = false
    saveGenRef.current += 1
    if (inFlightRef.current) {
      try {
        await inFlightRef.current
      } catch {}
    }
  }, [])

  const refreshAuthUser = useCallback(async () => {
    const current = auth.currentUser
    if (!current) return false
    await current.reload()
    const verified = Boolean(current.emailVerified)
    setEmailVerified(verified)
    setUser(current)
    if (verified && !requiresEmailVerification(current) && dataRef.current === null) {
      await loadUserDoc(current.uid)
    }
    return verified
  }, [loadUserDoc])

  return {
    user,
    emailVerified,
    data,
    dataRef,
    loadState,
    loadError,
    syncState,
    syncError,
    loadUserDoc,
    refreshAuthUser,
    commitSave,
    patch,
    handleSignOut,
    prepareDeleteAccount,
  }
}
