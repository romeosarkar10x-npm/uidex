import { MAX_SCRIPT_STATEMENTS, sqlStateSchema, type AccessMode, type Cell, type RpcError } from "@uidex-kit/protocol";
import { hasSqlDetails, parse } from "libpg-query";
export { loadModule as loadParser } from "libpg-query";
export { catalogSql, routinesSql } from "./catalog.js";

export class QueryFailure extends Error {
    constructor(
        readonly kind: RpcError["kind"],
        message: string,
        readonly rolledBack?: true,
        readonly position?: number,
        readonly sqlState?: string,
    ) {
        super(message);
    }
}
export function isPostgresError(cause: unknown): cause is Error & { code: string; position?: string } {
    return (
        cause instanceof Error && "severity" in cause && "code" in cause && sqlStateSchema.safeParse(cause.code).success
    );
}

/** Keep a safe public message for connection and catalog failures. */
export function redactedDatabaseError(cause: unknown, message: string): RpcError {
    return { kind: "database", message, ...(isPostgresError(cause) && { sqlState: cause.code }) };
}

export function rpcError(cause: unknown): RpcError {
    if (cause instanceof QueryFailure)
        return {
            kind: cause.kind,
            message: cause.message,
            ...(cause.rolledBack && { rolledBack: true }),
            ...(cause.position && { position: cause.position }),
            ...(cause.sqlState && { sqlState: cause.sqlState }),
        };
    if (isPostgresError(cause)) {
        const kind =
            cause.code === "42501" || cause.code === "25006"
                ? "permission"
                : cause.code === "57014"
                  ? "cancellation"
                  : "database";
        const position = Number(cause.position);
        return {
            kind,
            message: cause.message,
            sqlState: cause.code,
            ...(Number.isSafeInteger(position) && position > 0 && { position }),
        };
    }
    return { kind: "database", message: "PostgreSQL query failed" };
}

export async function statements(sql: string, mode: AccessMode, script: boolean, allowSchemaChanges = false) {
    const { stmts = [] } = await parse(sql).catch((cause: unknown) => {
        const detail = hasSqlDetails(cause) ? cause.sqlDetails : undefined;
        throw new QueryFailure(
            "invalidParams",
            detail?.message ?? "Invalid PostgreSQL statement",
            undefined,
            detail && detail.cursorPosition + 1,
        );
    });
    if (!script && stmts.length !== 1) throw new QueryFailure("invalidParams", "Execute one SQL statement at a time");
    if (stmts.length > MAX_SCRIPT_STATEMENTS)
        throw new QueryFailure("invalidParams", `A run supports up to ${String(MAX_SCRIPT_STATEMENTS)} statements`);
    const bytes = new TextEncoder().encode(sql);
    const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
    let previousByte = 0;
    let offset = 0;
    return stmts.map(({ stmt, stmt_location = 0, stmt_len = 0 }) => {
        const allowed = ["SelectStmt", "InsertStmt", "UpdateStmt", "DeleteStmt", "MergeStmt"];
        const tableChange =
            allowSchemaChanges &&
            stmt &&
            ("CreateStmt" in stmt ||
                ("AlterTableStmt" in stmt && stmt.AlterTableStmt.objtype === "OBJECT_TABLE") ||
                ("DropStmt" in stmt && stmt.DropStmt.removeType === "OBJECT_TABLE") ||
                ("RenameStmt" in stmt &&
                    (stmt.RenameStmt.renameType === "OBJECT_TABLE" || stmt.RenameStmt.renameType === "OBJECT_COLUMN")));
        if (!stmt || (mode !== "fullSql" && !tableChange && !allowed.some((key) => Object.hasOwn(stmt, key))))
            throw new QueryFailure("permission", "Only queries and data changes are supported");
        if (mode === "readOnly" && !Object.hasOwn(stmt, "SelectStmt"))
            throw new QueryFailure("permission", "Connection is read-only");
        offset += Array.from(decoder.decode(bytes.subarray(previousByte, stmt_location))).length;
        previousByte = stmt_location;
        return {
            sql: decoder.decode(bytes.subarray(stmt_location, stmt_len ? stmt_location + stmt_len : bytes.length)),
            offset,
        };
    });
}

export function cell(value: string | null, typeId: number): Cell {
    if (value === null) return null;
    switch (typeId) {
        case 16:
            return value === "t";
        case 21:
        case 23:
            return Number(value);
        case 20:
            return { type: "bigint", value };
        case 1700:
            return { type: "decimal", value };
        case 1114:
        case 1184:
            return { type: "timestamp", value };
        case 17:
            return { type: "binary", value };
        default:
            return value;
    }
}

export async function checkSyntax(statements: string[]) {
    const errors = [];
    for (const [statement, sql] of statements.entries()) {
        try {
            await parse(sql);
        } catch (cause) {
            if (!hasSqlDetails(cause) || !cause.sqlDetails) throw cause;
            errors.push({ statement, offset: cause.sqlDetails.cursorPosition, message: cause.sqlDetails.message });
        }
    }
    return errors;
}
