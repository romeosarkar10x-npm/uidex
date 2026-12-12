import { PostgreSQL } from "@codemirror/lang-sql";

interface Token {
    text: string;
    keyword: string;
    identifier: boolean;
    to: number;
}

function tableTarget(tokens: Token[]): string | null {
    const command = tokens[0]?.keyword;
    let index: number;
    if (command === "SELECT") {
        const from = tokens.filter((token) => token.keyword === "FROM");
        if (
            from.length !== 1 ||
            tokens.some(
                (t, i) =>
                    (i > 0 && t.keyword === "SELECT") || /^(JOIN|UNION|INTERSECT|EXCEPT|LATERAL)$/.test(t.keyword),
            )
        )
            return null;
        index = tokens.findIndex((t) => t.keyword === "FROM") + 1;
    } else if (command === "UPDATE" || command === "TABLE") index = 1;
    else if (
        (command === "INSERT" && tokens[1]?.keyword === "INTO") ||
        (command === "DELETE" && tokens[1]?.keyword === "FROM")
    )
        index = 2;
    else return null;
    if (tokens[index]?.keyword === "ONLY") index++;
    const first = tokens[index++];
    if (!first?.identifier) return null;
    let name = first.text;
    while (tokens[index]?.text === ".") {
        const next = tokens[index + 1];
        if (!next?.identifier) return null;
        name += "." + next.text;
        index += 2;
    }
    if (command === "SELECT") {
        if (tokens[index]?.text === "(") return null;
        for (const token of tokens.slice(index)) {
            if (/^(WHERE|GROUP|HAVING|WINDOW|ORDER|LIMIT|OFFSET|FETCH|FOR)$/.test(token.keyword)) break;
            if (token.text === ",") return null;
        }
        // TABLE and VALUES can also start a parenthesized subquery.
        if (tokens.some((t, i) => t.text === "(" && /^(TABLE|VALUES|WITH)$/.test(tokens[i + 1]?.keyword ?? "")))
            return null;
    }
    return name;
}

export function resultTargets(sql: string, count: number): (string | null)[] {
    const targets: (string | null)[] = [];
    for (let node = PostgreSQL.language.parser.parse(sql).topNode.firstChild; node; node = node.nextSibling) {
        if (node.name !== "Statement") continue;
        const tokens: Token[] = [];
        const cursor = node.cursor();
        do {
            if (cursor.node.firstChild || /Comment/.test(cursor.name) || cursor.name === ";") continue;
            const text = sql.slice(cursor.from, cursor.to);
            const previous = tokens.at(-1);
            // The dialect tokenizer splits a doubled quote in a quoted identifier into adjacent tokens.
            if (cursor.name === "QuotedIdentifier" && previous?.text.startsWith('"') && previous.to === cursor.from) {
                previous.text += text;
                previous.to = cursor.to;
            } else
                tokens.push({
                    text,
                    keyword: cursor.name === "Keyword" ? text.toUpperCase() : "",
                    identifier: /^(Identifier|QuotedIdentifier|Keyword|Type|Builtin)$/.test(cursor.name),
                    to: cursor.to,
                });
        } while (cursor.next());
        if (tokens.length) targets.push(tableTarget(tokens));
    }
    return targets.length === count ? targets : Array.from({ length: count }, () => null);
}
