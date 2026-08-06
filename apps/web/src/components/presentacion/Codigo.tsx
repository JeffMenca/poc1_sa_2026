import type { ReactNode } from "react";

/**
 * Code block for the presentation: the real file path in the header, and a
 * minimal highlighter so no syntax library is needed.
 *
 * `destacar` marks the lines the narration is pointing at.
 */

const PALABRAS_TS = new Set([
  "await", "async", "const", "let", "var", "function", "return", "if", "else",
  "new", "class", "interface", "type", "export", "import", "from", "extends",
  "implements", "readonly", "throw", "try", "catch", "finally", "for", "while",
  "true", "false", "null", "undefined", "this", "void", "typeof", "in", "of",
  "Promise", "string", "number", "boolean",
]);

const PALABRAS_SQL = new Set([
  "SELECT", "FROM", "WHERE", "JOIN", "ON", "AND", "OR", "NOT", "NULL", "IS",
  "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE", "CREATE", "TABLE",
  "ORDER", "BY", "LIMIT", "RETURNING", "EXISTS", "AS", "now", "CONFLICT", "DO",
  "NOTHING", "DEFAULT", "PRIMARY", "KEY", "REFERENCES", "INDEX",
]);

type Lenguaje = "ts" | "sql" | "texto";

interface Token {
  texto: string;
  tipo: "comentario" | "cadena" | "numero" | "clave" | "tipo" | "normal";
}

function tokenizar(linea: string, lenguaje: Lenguaje): Token[] {
  if (lenguaje === "texto") return [{ texto: linea, tipo: "normal" }];

  const tokens: Token[] = [];
  let resto = linea;

  const claves = lenguaje === "sql" ? PALABRAS_SQL : PALABRAS_TS;

  while (resto.length > 0) {
    const comentario = /^(\/\/.*|--.*|#.*)/.exec(resto);
    if (comentario) {
      tokens.push({ texto: comentario[0], tipo: "comentario" });
      break;
    }

    const cadena = /^('[^']*'|"[^"]*"|`[^`]*`)/.exec(resto);
    if (cadena) {
      tokens.push({ texto: cadena[0], tipo: "cadena" });
      resto = resto.slice(cadena[0].length);
      continue;
    }

    const numero = /^\$?\d+/.exec(resto);
    if (numero) {
      tokens.push({ texto: numero[0], tipo: "numero" });
      resto = resto.slice(numero[0].length);
      continue;
    }

    const palabra = /^[A-Za-z_$][\w$]*/.exec(resto);
    if (palabra) {
      const valor = palabra[0];
      const esClave = claves.has(valor) || claves.has(valor.toUpperCase());
      const esTipo = /^[A-Z]/.test(valor) && !esClave;
      tokens.push({ texto: valor, tipo: esClave ? "clave" : esTipo ? "tipo" : "normal" });
      resto = resto.slice(valor.length);
      continue;
    }

    tokens.push({ texto: resto[0], tipo: "normal" });
    resto = resto.slice(1);
  }

  return tokens;
}

const COLORES: Record<Token["tipo"], string> = {
  comentario: "text-code-comment italic",
  cadena: "text-code-string",
  numero: "text-code-number",
  clave: "text-code-keyword",
  tipo: "text-code-type",
  normal: "text-on-surface",
};

export function Codigo({
  archivo,
  lenguaje = "ts",
  destacar = [],
  nota,
  children,
}: {
  /** Real path, so it can be found in the repo. */
  archivo?: string;
  lenguaje?: Lenguaje;
  destacar?: number[];
  nota?: ReactNode;
  children: string;
}) {
  const lineas = children.replace(/^\n/, "").replace(/\n$/, "").split("\n");
  const resaltadas = new Set(destacar);

  return (
    <figure className="overflow-hidden rounded-2xl border border-outline bg-[#1b1c1e]">
      {archivo && (
        <figcaption className="flex items-center gap-2 border-b border-outline bg-surface-container px-4 py-2">
          <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
            <path
              d="M4 1.5h5l3 3v10H4z"
              fill="none"
              stroke="var(--on-surface-variant)"
              strokeWidth="1.3"
            />
            <path d="M9 1.5v3h3" fill="none" stroke="var(--on-surface-variant)" strokeWidth="1.3" />
          </svg>
          <code className="font-mono text-xs text-on-surface-variant">{archivo}</code>
        </figcaption>
      )}

      <pre className="overflow-x-auto py-3 font-mono text-[13px] leading-[1.7]">
        <code>
          {lineas.map((linea, i) => {
            const activa = resaltadas.has(i + 1);
            return (
              <span
                key={i}
                className={`block px-4 ${
                  activa ? "border-l-2 border-primary bg-primary-container/50 pl-3.5" : ""
                }`}
              >
                {linea.length === 0 ? " " : null}
                {tokenizar(linea, lenguaje).map((token, j) => (
                  <span key={j} className={COLORES[token.tipo]}>
                    {token.texto}
                  </span>
                ))}
              </span>
            );
          })}
        </code>
      </pre>

      {nota && (
        <div className="border-t border-outline bg-surface-container px-4 py-2.5 text-xs text-on-surface-variant">
          {nota}
        </div>
      )}
    </figure>
  );
}
