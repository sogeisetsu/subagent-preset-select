/**
 * Host half of the subagent preset label unit.
 *
 * A bundle package serves its browser artifact from a Loader row named after the
 * package itself (`dsh.client` + `exports["./client"]`), so this row exists to
 * mount that half; all rendering lives in `client.js`. Keeping the host face an
 * empty plugin means the row adds no Host behavior beyond the client module.
 */
export function apply() {}
