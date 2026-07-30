import { createApp, watchEffect } from 'vue'
import App from './App.vue'
import { vAutospace } from './directives/vAutospace'
import { vCodeCopy } from './directives/vCodeCopy'
import { vReferences } from './directives/vReferences'
import { probeJudge, restoreJudgeMode } from './state/useJudge'
import { MEASURE_CH, prefs } from './state/usePrefs'

import 'markstream-vue/index.css'
import './styles/theme.css'
import './styles/base.css'
import './styles/typography.css'
import './styles/markstream-overrides.css'
import './styles/app.css'

/** Project preferences onto the root element; stylesheets consume them via
 * attribute selectors and custom properties */
function bindPrefsToRoot(): void {
  const root = document.documentElement
  const media = window.matchMedia('(prefers-color-scheme: dark)')

  const resolveTheme = () => (prefs.theme === 'auto' ? (media.matches ? 'dark' : 'paper') : prefs.theme)

  watchEffect(() => {
    root.dataset.theme = resolveTheme()
    root.dataset.codeWrap = prefs.codeWrap ? 'on' : 'off'
    root.dataset.autospace = prefs.autospace ? 'on' : 'off'
    root.dataset.linebreaks = prefs.preserveLineBreaks ? 'preserve' : 'collapse'
    root.style.setProperty('--font-scale', String(prefs.fontScale))
    root.style.setProperty('--measure', `${MEASURE_CH[prefs.measure]}em`)
  })

  media.addEventListener('change', () => {
    if (prefs.theme === 'auto') root.dataset.theme = resolveTheme()
  })
}

bindPrefsToRoot()
// Before mount, so the first document load already knows whether to ask the judge
restoreJudgeMode()
void probeJudge()

createApp(App)
  .directive('autospace', vAutospace)
  .directive('refs', vReferences)
  .directive('code-copy', vCodeCopy)
  .mount('#app')
