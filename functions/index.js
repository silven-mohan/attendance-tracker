import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { onSchedule } from 'firebase-functions/v2/scheduler'

initializeApp()
const db = getFirestore()
const messaging = getMessaging()

function todayInIst() {
  const now = new Date()
  const ist = new Date(now.getTime() + 330 * 60 * 1000)
  return {
    iso: ist.toISOString().slice(0, 10),
    hour: ist.getUTCHours(),
    dow: ist.getUTCDay(),
  }
}

export const sendEveningAttendanceReminders = onSchedule(
  { schedule: '0 * * * *', timeZone: 'Asia/Kolkata' },
  async () => {
    const { iso: today, hour, dow } = todayInIst()
    const snap = await db.collection('users').where('prefs.pushRemindersEnabled', '==', true).get()
    const sends = []

    for (const docSnap of snap.docs) {
      const data = docSnap.data()
      const prefs = data?.prefs || {}
      const targetHour = Number.isFinite(Number(prefs.reminderHour)) ? Number(prefs.reminderHour) : 18
      if (hour !== targetHour) continue
      const tokens = Array.isArray(prefs.fcmTokens) ? prefs.fcmTokens.filter(Boolean) : []
      if (tokens.length === 0) continue

      const year = (data.years || []).find((y) => y.id === data.activeId) || data.years?.[0]
      if (!year || year.archived || today < year.start || today > year.end) continue
      const rec = year.records?.[today]
      if (rec && (rec.status === 'holiday' || rec.att)) continue
      const isHoliday = (year.holidays || []).some((h) => h.date === today)
      if (isHoliday && rec?.status !== 'working') continue

      const scheduled = year.schedule?.[dow] || year.schedule?.[String(dow)] || []
      if (scheduled.length === 0) continue

      sends.push(
        messaging.sendEachForMulticast({
          tokens,
          notification: {
            title: 'How was today?',
            body: `You had ${scheduled.length} scheduled sessions in ${year.name}. Tap to log attendance.`,
          },
        })
      )
    }

    await Promise.allSettled(sends)
  }
)
