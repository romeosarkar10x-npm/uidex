import type { AccessMode, CatalogColumn, Reply, RpcError } from "@uidex-kit/protocol";
import type { ResultAsync } from "neverthrow";

export interface DriverConnection {
    capabilities: Reply<"connection.open">["capabilities"];
    catalog(): ResultAsync<CatalogColumn[], RpcError>;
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
