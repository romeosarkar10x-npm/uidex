# Isolate Full SQL transactions across PGlite tabs

The PGlite explorer shares one PostgreSQL session through its worker. A transaction belongs to that session, so another browser tab can see uncommitted rows, commit them or roll them back. Even a managed read/write run can end a transaction opened elsewhere. Closing a Full SQL connection sends a rollback to the same session. Prepared statements and session settings are shared too.

## Reproduce

1. Open the PGlite explorer in two browser tabs and choose **Full SQL** in each.
2. In the first tab, run `BEGIN; CREATE TABLE transaction_example(id int);`.
3. In the second tab, run `ROLLBACK;`.
4. In the first tab, run `SELECT * FROM transaction_example;`. The table is gone.

## Follow-up

Decide how to reserve or isolate the backend while a tab owns a transaction. Cover explicit commit and rollback, managed runs, switching modes, abrupt tab closure and worker leadership changes in browser tests. Until then, use one browser tab at a time for transaction exercises.
