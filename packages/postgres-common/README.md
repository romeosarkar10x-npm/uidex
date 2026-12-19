# @uidex-kit/postgres-common

Shared PostgreSQL dialect support for `@uidex-kit/driver-postgres` and `@uidex-kit/driver-pglite`. Both drivers import the same catalog and routine SQL, parser and access-mode checks, syntax diagnostics, PostgreSQL text-to-cell conversions and SQLSTATE error mapping.

The parser validates top-level statement kinds before execution. Each driver must also enforce read-only transactions because SELECT can contain a data-modifying common table expression. Drivers own execution, transaction lifecycle, storage and cancellation.
