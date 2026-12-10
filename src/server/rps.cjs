const { checkPdf } = require("./storage.cjs");
const clean = (s) => s.replace(/\s+/g, " ").trim();
function extractFields(source) {
  const text = source.replace(/-- \d+ of \d+ --/g, "");
  const lines = text.split("\n");
  const header = lines.findIndex((l) => /MATA KULIAH.*KODE/.test(l));
  const columns = (header >= 0 ? lines[header + 1] || "" : "")
    .split(/\t/)
    .map(clean)
    .filter(Boolean);
  const name = columns[0] || "",
    courseCode = columns.find((x) => /^\d{6,}$/.test(x)) || "",
    sks = columns.find((x) => /^\d{1,2}$/.test(x)) || "";
  const program = lines.find((l) => /^\s*(S1|S2|S3|D[1-4])\s/.test(l)) || "";
  const description = clean(
    text.match(
      /Deskripsi\s*Singkat MK\s*([\s\S]*?)\s*Capaian\s*Pembelajaran/,
    )?.[1] || "",
  );
  const outcomes = clean(
    text.match(
      /CPL-PRODI yang dibebankan pada MK\s*([\s\S]*?)Matrik CPL/,
    )?.[1] || "",
  );
  const table = text.slice(text.indexOf("(1)"));
  const schedule = [];
  for (const match of table.matchAll(
    /(?:^|\n)(\d{1,2})\s*\t([^\n]+(?:\n(?!\d{1,2}\s*\t)[^\n]*)*)/g,
  )) {
    const week = +match[1];
    if (week < 1 || week > 32 || schedule.some((x) => x.week === week))
      continue;
    // First column continues until the first numbered indicator or the next tab.
    const target = clean(match[2].split(/\t|\n(?=\d+\.\s)/)[0]);
    if (!target) continue;
    schedule.push({ week, topic: target, target });
  }
  return {
    name,
    courseCode,
    sks,
    program: clean(program),
    description,
    outcomes,
    schedule,
  };
}
async function inspectRps(base64) {
  const { PDFParse } = require("pdf-parse");
  const bytes = checkPdf(base64);
  let parser;
  try {
    parser = new PDFParse({ data: bytes });
    const info = await parser.getInfo();
    if (info.total > 60)
      throw Object.assign(new Error("PDF RPS maksimal 60 halaman."), {
        status: 400,
      });
    const result = await parser.getText();
    return {
      bytes,
      pages: info.total,
      text: result.text.slice(0, 100000),
      fields: extractFields(result.text),
      warning:
        result.text.trim().length < 100
          ? "PDF berupa scan/gambar. Isi identitas dan rencana pertemuan secara manual; dokumen asli tetap tersimpan."
          : "Periksa hasil ekstraksi, terutama topik dan target pertemuan, sebelum menyimpan.",
    };
  } catch (e) {
    if (e.status) throw e;
    throw Object.assign(
      new Error(
        "PDF tidak dapat dibaca. Pastikan berkas tidak rusak atau dilindungi kata sandi.",
      ),
      { status: 400 },
    );
  } finally {
    if (parser) await parser.destroy();
  }
}
module.exports = { inspectRps, extractFields };
