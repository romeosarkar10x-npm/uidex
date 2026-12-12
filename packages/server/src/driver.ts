import type { AccessMode, CatalogColumn, QueryId, QueryPage, Reply, RpcError } from "@uidex-kit/protocol";
import type { ResultAsync } from "neverthrow";

export interface DriverConnection {
    capabilities: Reply<"connection.open">["capabilities"];
    catalog(): ResultAsync<CatalogColumn[], RpcError>;
    execute(sql: string): ResultAsync<Reply<"query.execute">, RpcError>;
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
}
