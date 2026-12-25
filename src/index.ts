// IMPORTANT: must be the first import so window.SolidLogic / window.$rdf are
// defined before solid-ui / solid-panes prebuilt bundles are evaluated
// (they declare `solid-logic` and `rdflib` as UMD externals with
// root: "SolidLogic" / "$rdf").
import './globals'

import * as $rdf from 'rdflib'
import * as SolidLogic from 'solid-logic'
import type { RenderEnvironment } from 'pane-registry'
import * as panes from 'solid-panes'
import { layout } from './layout'
import { theme } from './theme'
import versionInfo from './versionInfo'
import './styles/mash.css'
import 'solid-ui/components/provider'

const global: any = window
global.panes = panes
global.mashlib = { versionInfo }

layout.init()
theme.init()

// Build a snapshot of the current render environment
const buildRenderEnvironment = (): RenderEnvironment => ({
  layout: layout.get(),
  layoutPreference: layout.getPreference(),
  inputMode: layout.getInputMode(),
  theme: theme.get(),
  viewport: layout.getViewport()
})

// Only the main page shows what the URL is. Pages that load mashlib and render a subject
// themselves (browse.html) must not have an environment change replace it with the page URL.
let mainPageStarted = false

// Inject or update the environment on the pane context
const syncEnvironmentToContext = async (_trigger?: Event | string) => {
  const outliner = panes.getOutliner(document) as any

  if (!outliner) {
    return
  }

  if (!outliner.context) {
    outliner.context = {}
  }

  panes.updateEnvironment(outliner, buildRenderEnvironment())
  if (mainPageStarted) {
    await panes.refreshUI(outliner)
  }
}

// Keep environment in sync on layout/theme changes
window.addEventListener('mashlib:layoutchange', syncEnvironmentToContext)
window.addEventListener('mashlib:themechange', syncEnvironmentToContext)

global.panes.runDataBrowser = function (uri?:string|$rdf.NamedNode|null) {
  // Set up cross-site proxy
  const fetcher: any = $rdf.Fetcher
  fetcher.crossSiteProxyTemplate = window.origin + '/xss/?uri={uri}'

  // Add web monetization tag to page header
  try {
    const webMonetizationTag: HTMLElement = document.createElement('meta')
    webMonetizationTag.setAttribute('name', 'monetization')
    webMonetizationTag.setAttribute('content', `$${window.location.host}`)
    document.head.appendChild(webMonetizationTag)
  } catch {}

  window.addEventListener('load', syncEnvironmentToContext)

  // Authenticate the user
  SolidLogic.authn.checkUser()
    .then(() => {
      const store = SolidLogic.solidLogicSingleton.store
      return panes.initMainPage(store, uri, buildRenderEnvironment())
    })
    .then(() => {
      mainPageStarted = true
      // Re-sync in case layout/theme changed between snapshot and outliner init
      return syncEnvironmentToContext('initMainPage')
    })
    .catch((error: unknown) => {
      console.error('Failed to initialize the data browser.', error)
    })

}

// This uses `popstate`, the mechanism browsers without the Navigation API fall back to (see
// NAVIGATION API FALLBACK in solid-panes' navigation/browserEvents.ts). It is kept for pages
// that load mashlib without running the main page, which have nothing else that reacts to back
// and forward. When the main page runs, it shows what the URL is on back and forward itself,
// so this handler must not render a second time. The check is made when the event fires: this
// handler is registered at load, before the main page starts.
window.onpopstate = function (_event: any) {
  if (panes.isHandlingBrowserNavigation()) return

  global.document.outline.GotoSubject(
    $rdf.sym(window.document.location.href),
    true,
    undefined,
    true,
    undefined
  )
}

export {
  versionInfo,
}
