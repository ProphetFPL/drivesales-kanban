import { describe, expect, it } from "vitest";
import { mimeFor, safeFileName } from "@/modules/attachments/file-types";

describe("attachment file types", () => {
  it("accepts the business formats from the spec", () => {
    for (const name of ["a.pdf", "b.JPG", "c.png", "d.docx", "e.xlsx", "f.csv", "g.pptx", "h.zip", "i.txt"]) {
      expect(mimeFor(name)).not.toBeNull();
    }
  });
  it("rejects executables and unknown types", () => {
    for (const name of ["virus.exe", "script.sh", "page.html", "noextension", "x.svg"]) {
      expect(mimeFor(name)).toBeNull();
    }
  });
  it("decides the MIME type by extension", () => {
    expect(mimeFor("Report.CSV")).toBe("text/csv");
  });
  it("makes storage-safe names", () => {
    expect(safeFileName("Izveštaj za 2026 (final).PDF")).toBe("Izvestaj-za-2026-final.pdf");
    expect(safeFileName("../../etc/passwd.txt")).toBe("etc-passwd.txt");
    expect(safeFileName("***.png")).toBe("file.png");
  });
});
