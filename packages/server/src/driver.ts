import type { AccessMode, CatalogColumn, QueryId, QueryPage, Reply, RpcError } from "@uidex-kit/protocol";
import type { ResultAsync } from "neverthrow";

export interface DriverConnection {
    capabilities: Reply<"connection.open">["capabilities"];
    routines?(): ResultAsync<Reply<"catalog.routines">, RpcError>;
    catalog(builtIn?: boolean): ResultAsync<CatalogColumn[], RpcError>;
    checkSyntax?(statements: string[]): ResultAsync<Reply<"query.checkSyntax">, RpcError>;
    execute(sql: string, script?: boolean): ResultAsync<Reply<"query.execute">, RpcError>;
    scriptResult?(id: QueryId): ResultAsync<Reply<"query.scriptResult">, RpcError>;
    fetch(id: QueryId, limit: number): ResultAsync<QueryPage, RpcError>;
    closeQuery(id: QueryId, cancel: boolean): ResultAsync<null, RpcError>;
    close(): Promise<void>;
}

export interface DatabaseDriver {
    connect(mode: AccessMode): ResultAsync<DriverConnection, RpcError>;
}

/** The host supplies only the profiles and credentials authorized for this peer. */
export interface AccessProfile {
    readOnly: DatabaseDriver;
    readWrite?: DatabaseDriver;
    /** Opt in only with a driver that supports user-managed transactions and session state. */
    fullSql?: DatabaseDriver;
}
