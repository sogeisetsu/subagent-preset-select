/**
 * Subpath plugin for the `lead` Agent preset.
 *
 * The Plugins page derives a row's title and description from the row's module
 * specifier alone (`pluginPackages.metaOf(row.name)`), so each preset is declared
 * through its own subpath with its own `locale/` directory. Re-exporting the
 * shipped declaration plugin keeps its exact semantics: the class-level
 * `cordis.group` marker preserves the child `!!js` expressions until they are
 * evaluated in the preset scope.
 */
export { default } from '@deepseek-ai/dsh-agent-preset'
