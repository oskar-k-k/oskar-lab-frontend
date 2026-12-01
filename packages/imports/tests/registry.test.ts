import { expect, it, vi } from "vitest";
import { createImporter, defineTemplate, MAX_IMPORT_BYTES, type ImportFormat } from "../src";
const file = { name: "test.csv", bytes: new TextEncoder().encode("kind,value\nexample,42") };
function setup() {
  // Demonstrates that adding a non-PDF decoder needs no registry change.
  const format: ImportFormat<string[][]> = { id: "csv-test", extensions: [".csv"], mediaTypes: ["text/csv"], accepts: f => f.name.endsWith(".csv"), decode: vi.fn(async f => new TextDecoder().decode(f.bytes).split("\n").map(row => row.split(","))) };
  const template = defineTemplate({ id: "example/csv/v1", provider: "example", kind: "value", version: 1, format,
    matches: rows => rows[0].join(",") === "kind,value", parse: rows => ({ value: Number(rows[1][1]) }),
  });
  return { format, template };
}
it("decodes a registered format once and returns a typed DTO with template metadata", async () => {
  const { template, format } = setup();
  const importer = createImporter([{ ...template, id: "other", matches: () => false }, template]);
  expect(await importer.read(file)).toEqual({ data: { value: 42 }, template: { id: "example/csv/v1", provider: "example", kind: "value", version: 1, format: "csv-test" } });
  expect(format.decode).toHaveBeenCalledTimes(1);
});
it("rejects ambiguous templates regardless of registration order", async () => {
  const { template } = setup();
  await expect(createImporter([template, { ...template, id: "second" }]).read(file)).rejects.toMatchObject({ code: "ambiguous" });
});
it("rejects unknown, empty, oversized and cancelled files before parsing", async () => {
  const { template, format } = setup(); const importer = createImporter([template]);
  await expect(importer.read({ ...file, name: "test.pdf" })).rejects.toMatchObject({ code: "unrecognized" });
  await expect(importer.read({ ...file, bytes: new Uint8Array() })).rejects.toMatchObject({ code: "unrecognized" });
  await expect(importer.read({ ...file, bytes: new Uint8Array(MAX_IMPORT_BYTES + 1) })).rejects.toMatchObject({ code: "tooLarge" });
  await expect(importer.read(file, AbortSignal.abort())).rejects.toMatchObject({ code: "cancelled" });
  expect(format.decode).not.toHaveBeenCalled();
});
