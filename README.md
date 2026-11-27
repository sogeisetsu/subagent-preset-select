[<kbd>中文</kbd>](docs/README-ZH.md)

# subagent-preset-select

Workspace bundle that lets the **lead** agent choose a different Agent preset for
each spawned subagent in DSH 0.2.2-rc.5 Desktop.

- `subagent-preset-select/` — the installable bundle (`@local/dsh-subagent-preset-select`):
  three Agent preset declarations (`lead`, `worker`, `reader`).
- `scripts/validate-patch.cjs` — offline structural check of the bundle patch
  (parses the YAML with the profile's `js-yaml`, compiles every `!!js`
  expression, asserts the declarations this bundle claims).

Install with the Plugin Manager (`install_bundle`, target = the absolute path of
`subagent-preset-select/`), then pick **Lead** as the new-session default in
**Settings → General → Agent preset**. See the bundle README for behavior and
rollback.
