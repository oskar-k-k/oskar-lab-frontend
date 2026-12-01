/** Stable errors contain no file content or provider secrets. */
export class ImportError extends Error {
  constructor(public readonly code: "unrecognized" | "invalid" | "ambiguous" | "tooLarge" | "encrypted" | "cancelled" | "timeout") {
    super(code);
    this.name = "ImportError";
  }
}

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export type ImportFile = { name: string; bytes: Uint8Array };
export interface ImportFormat<Document> {
  readonly id: string;
  readonly extensions: readonly string[];
  readonly mediaTypes: readonly string[];
  accepts(file: ImportFile): boolean;
  decode(file: ImportFile, signal?: AbortSignal): Promise<Document>;
}
export interface TemplateDefinition<Document, DTO> {
  readonly id: string;
  readonly provider: string;
  readonly kind: string;
  readonly version: number;
  readonly format: ImportFormat<Document>;
  matches(document: Document): boolean;
  parse(document: Document): DTO;
}
export interface ImportTemplate<DTO> {
  readonly id: string;
  readonly provider: string;
  readonly kind: string;
  readonly version: number;
  readonly format: ImportFormat<unknown>;
  matches(document: unknown): boolean;
  parse(document: unknown): DTO;
}
/** Keeps the decoder and its typed mask together at registration time. */
export function defineTemplate<Document, DTO>(definition: TemplateDefinition<Document, DTO>): ImportTemplate<DTO> {
  return { ...definition,
    matches: document => definition.matches(document as Document),
    parse: document => definition.parse(document as Document),
  };
}
export interface ImportResult<DTO> {
  template: { id: string; provider: string; kind: string; version: number; format: string };
  data: DTO;
}

/** Exact recognition only. No scoring, fallback extraction or AI inference. */
export function createImporter<DTO>(templates: readonly ImportTemplate<DTO>[]) {
  if (new Set(templates.map(t => t.id)).size !== templates.length) throw new Error("Duplicate import template ID");
  return {
    async read(file: ImportFile, signal?: AbortSignal): Promise<ImportResult<DTO>> {
      if (signal?.aborted) throw new ImportError("cancelled");
      if (file.bytes.length > MAX_IMPORT_BYTES) throw new ImportError("tooLarge");
      if (!file.bytes.length) throw new ImportError("unrecognized");
      const decoded = new Map<ImportFormat<unknown>, unknown>();
      const matches: { template: ImportTemplate<DTO>; document: unknown }[] = [];
      for (const template of templates) {
        if (!template.format.accepts(file)) continue;
        if (!decoded.has(template.format)) decoded.set(template.format, await template.format.decode(file, signal));
        if (signal?.aborted) throw new ImportError("cancelled");
        const document = decoded.get(template.format);
        if (template.matches(document)) matches.push({ template, document });
      }
      if (!matches.length) throw new ImportError("unrecognized");
      if (matches.length !== 1) throw new ImportError("ambiguous");
      const { template, document } = matches[0];
      try {
        const data = template.parse(document);
        return { template: { id: template.id, provider: template.provider, kind: template.kind, version: template.version, format: template.format.id }, data };
      } catch (error) {
        if (error instanceof ImportError) throw error;
        throw new ImportError("invalid");
      }
    },
  };
}
