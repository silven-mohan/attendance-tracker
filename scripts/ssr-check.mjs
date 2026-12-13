// SPDX-License-Identifier: MIT

import { createServer } from 'vite'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { runNotificationJob } from './send-notifications.mjs'

if (typeof runNotificationJob !== 'function') {
  throw new Error('send-notifications.mjs failed native Node ESM import check')
}

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const { default: App } = await server.ssrLoadModule('/src/App.jsx')
  const appHtml = renderToString(React.createElement(App))
  if (!appHtml.includes('class="app"')) throw new Error('App failed to render .app')

  const { default: Season } = await server.ssrLoadModule('/src/scene/core/Season.jsx')
  const { default: WF } = await server.ssrLoadModule('/src/scene/core/WeatherFooter.jsx')
  for (const s of ['summer', 'monsoon', 'autumn', 'winter']) {
    const sh = renderToString(React.createElement(Season, { name: s, tod: 'day', todayMd: '08-15' }))
    if (!sh.includes('class="sky"')) throw new Error('Season failed for ' + s)
    const wh = renderToString(React.createElement(WF, { season: s, todayMd: '12-25' }))
    if (!wh.includes('site-footer')) throw new Error('WeatherFooter failed for ' + s)
  }
  console.log('SSR smoke check passed for App, Season, and WeatherFooter.')
} finally {
  await server.close()
}
