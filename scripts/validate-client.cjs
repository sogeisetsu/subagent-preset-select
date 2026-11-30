#!/usr/bin/env node
/**
 * Offline smoke check for the bundle's browser artifact.
 *
 * `package.json` `dsh.client` + `exports["./client"]` make this package a
 * dual-face bundle: the package-root Loader row mounts the host half, and the
 * browser loads `preset-label/client.js` as a `window.__ModuleLoader__` factory.
 * A mistake there is only visible in a running Desktop page, and a page reload
 * needs a full app restart, so this script runs the artifact the way the module
 * loader does — stub `window.__ModuleLoader__`, stub `react`, call the factory,
 * mount the plugin against a fake client context, and render the component with
 * fake Session projections.
 *
 * It asserts:
 *   - the factory registers under the package name and returns a plugin with
 *     `apply` and the `slots` injection;
 *   - `apply` registers exactly one entry on the subagent catalog footer slot;
 *   - the component groups children by preset (`<preset id> ×<count>` then their
 *     labels joined by `、`), skips children that do not record a preset, and
 *     renders nothing for an empty catalog (so the popup stays exactly as
 *     shipped).
 *
 *   node scripts/validate-client.cjs
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const problems = []
const notes = []
const fail = (message) => problems.push(message)

const clientExport = manifest.exports?.['./client']
if (typeof clientExport !== 'string') {
  fail(`exports["./client"] is ${JSON.stringify(clientExport)}, expected a string path`)
}

/** Slot the artifact must fill: the only extension point inside the catalog popup. */
const FOOTER_SLOT = 'conversation.session.header.actions.subagent.footer'

if (typeof clientExport === 'string') {
  const artifactPath = path.resolve(root, clientExport)
  if (!fs.existsSync(artifactPath)) {
    fail(`${clientExport} does not exist`)
  } else {
    const source = fs.readFileSync(artifactPath, 'utf8')
    const react = {
      createElement(type, props, ...children) {
        return { type, props: props === null || props === undefined ? {} : props, children }
      },
    }
    const requireStub = (specifier) => {
      if (specifier === 'react') return react
      throw new Error(`the browser artifact requested an unsupported module: ${specifier}`)
    }
    const loaded = []
    const windowStub = { __ModuleLoader__: { load: (entry) => loaded.push(entry) } }
    try {
      // eslint-disable-next-line no-new-func
      new Function('window', 'require', source)(windowStub, requireStub)
    } catch (error) {
      fail(`${clientExport} throws while loading: ${error.message}`)
    }

    if (loaded.length !== 1) {
      fail(`${clientExport} registered ${loaded.length} module-loader entries, expected 1`)
    } else {
      const entry = loaded[0]
      if (entry.id !== manifest.name) fail(`artifact id is ${JSON.stringify(entry.id)}, expected ${JSON.stringify(manifest.name)}`)
      if (typeof entry.factory !== 'function') fail('artifact entry has no factory')
      else {
        let plugin
        try {
          plugin = entry.factory(requireStub)
        } catch (error) {
          fail(`artifact factory throws: ${error.message}`)
        }
        if (plugin !== undefined) {
          if (typeof plugin.apply !== 'function') fail('artifact plugin has no apply()')
          const injected = Array.isArray(plugin.inject) ? plugin.inject : []
          if (!injected.includes('slots')) fail(`artifact plugin does not inject slots (got ${JSON.stringify(injected)})`)
          const registrations = []
          const disposers = []
          const ctx = {
            effect(effect) {
              const dispose = effect()
              if (typeof dispose === 'function') disposers.push(dispose)
            },
            slots: {
              inject(name, callback) {
                if (name !== FOOTER_SLOT) fail(`artifact injects ${JSON.stringify(name)}, expected ${JSON.stringify(FOOTER_SLOT)}`)
                callback()
                return () => {}
              },
              register(options, component) {
                registrations.push({ options, component })
                return () => {}
              },
            },
          }
          if (typeof plugin.apply === 'function') {
            try {
              plugin.apply(ctx)
            } catch (error) {
              fail(`artifact apply() throws: ${error.message}`)
            }
            if (registrations.length !== 1) {
              fail(`artifact registered ${registrations.length} slot entries, expected 1`)
            } else {
              const { options, component } = registrations[0]
              if (options.name !== FOOTER_SLOT) fail(`artifact registered slot ${JSON.stringify(options.name)}`)
              if (typeof options.id !== 'string' || options.id === '') fail('artifact slot entry has no id')
              if (typeof component !== 'function') fail('artifact slot entry has no component')

              const render = (state) => component({
                sessionId: 'root',
                useSessions: (selector) => selector(state),
              })
              const catalogState = (entries, presets) => ({
                projectionsBySession: { root: { values: { subagentCatalog: entries } } },
                byId: Object.fromEntries(Object.entries(presets).map(([id, preset]) => [id, { projectionValues: { agentPreset: preset } }])),
              })

              const rendered = render(catalogState(
                [
                  { id: 'c1', mode: 'continuable', label: 'probe-worker' },
                  { id: 'c2', mode: 'continuable', label: 'probe-reader' },
                  { id: 'c3', mode: 'continuable', label: 'probe-inherit' },
                  { id: 'c4', mode: 'continuable', label: 'probe-worker-2' },
                ],
                { c1: 'worker', c2: 'reader', c4: 'worker' },
              ))
              const text = JSON.stringify(rendered)
              if (rendered === null || rendered === undefined) {
                fail('artifact footer rendered nothing for a catalog whose children carry presets')
              } else {
                for (const expected of ['worker \u00d72', 'reader \u00d71', 'probe-worker', 'probe-reader', 'probe-worker-2']) {
                  if (!text.includes(expected)) fail(`artifact footer is missing ${JSON.stringify(expected)}`)
                }
                if (!text.includes('probe-worker\u3001probe-worker-2')) {
                  fail('artifact footer does not join one preset group\u2019s labels with \u3001')
                }
                if (text.includes('probe-inherit')) {
                  fail('artifact footer lists a child that records no preset')
                }
              }
              if (render(catalogState([], {})) !== null) {
                fail('artifact footer does not render nothing for an empty catalog')
              }
              if (render(catalogState([{ id: 'c9', mode: 'continuable', label: 'no-preset' }], {})) !== null) {
                fail('artifact footer does not render nothing when no child records a preset')
              }
              notes.push(`artifact ${manifest.name}: 1 slot entry on ${FOOTER_SLOT}`)
              notes.push(`artifact ${manifest.name}: ${registrations[0].options.id} renders preset groups with child labels`)
            }
          }
        }
      }
    }
  }
}

if (problems.length > 0) {
  console.error('FAIL')
  for (const problem of problems) console.error(` - ${problem}`)
  process.exit(1)
}
console.log(`OK ${manifest.exports?.['./client']} (browser artifact)`)
for (const note of notes) console.log(` - ${note}`)
