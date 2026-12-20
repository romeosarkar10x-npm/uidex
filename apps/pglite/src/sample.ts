// The leader initializes both tables atomically. Leave subsequent edits alone.
export const initializeSample = `
    DO $$ BEGIN
        IF to_regnamespace('sample') IS NULL THEN
            CREATE SCHEMA sample;
            CREATE TABLE sample.authors (
                id integer PRIMARY KEY,
                name text NOT NULL
            );
            CREATE TABLE sample.books (
                id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                author_id integer NOT NULL REFERENCES sample.authors(id),
                title text NOT NULL,
                published integer NOT NULL
            );
            INSERT INTO sample.authors VALUES
                (1, 'Jane Austen'), (2, 'Mary Shelley'),
                (3, 'George Eliot'), (4, 'Virginia Woolf');
            INSERT INTO sample.books (author_id, title, published) VALUES
                (1, 'Pride and Prejudice', 1813), (1, 'Emma', 1815),
                (2, 'Frankenstein', 1818), (2, 'The Last Man', 1826),
                (3, 'Silas Marner', 1861), (3, 'Middlemarch', 1872),
                (4, 'Mrs Dalloway', 1925), (4, 'To the Lighthouse', 1927);
        END IF;
    END $$;
`;

export const initialSql = `SELECT b.title, a.name AS author, b.published
FROM sample.books AS b
JOIN sample.authors AS a ON a.id = b.author_id
ORDER BY b.published;`;
