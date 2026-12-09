function download(name, text, type) {
  const u = URL.createObjectURL(
    new Blob(["\ufeff" + text], { type: type + ";charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
function parseCSV(text) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (quoted) throw Error("Tanda kutip CSV tidak tertutup.");
  row.push(field);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
async function importCSV(e) {
  const file = e.target.files[0];
  pending = [];
  if (!file) return;
  const box = $("#import-preview");
  try {
    if (file.size > 1024 * 1024) throw Error("Ukuran maksimal 1 MB.");
    const rows = parseCSV((await file.text()).replace(/^\uFEFF/, ""));
    const header = rows.shift()?.map((x) => x.trim().toLowerCase());
    if (!header || header.join(",") !== "nim,nama,nilai")
      throw Error(
        "Header wajib: nim,nama,nilai. Gunakan template yang tersedia.",
      );
    if (!rows.length) throw Error("Berkas belum berisi data nilai.");
    if (rows.length > courses[ci].students)
      throw Error("Jumlah baris melebihi jumlah mahasiswa kelas.");
    let seen = new Set();
    pending = rows.map((r, i) => {
      if (
        r.length !== 3 ||
        !r[0].trim() ||
        !r[1].trim() ||
        !r[2].trim() ||
        !Number.isFinite(+r[2]) ||
        +r[2] < 0 ||
        +r[2] > 100
      )
        throw Error(
          "Baris " + (i + 2) + ": NIM, nama, dan nilai 0–100 wajib valid.",
        );
      if (seen.has(r[0].trim()))
        throw Error("NIM duplikat pada baris " + (i + 2));
      seen.add(r[0].trim());
      return { nim: r[0].trim(), nama: r[1].trim(), nilai: +r[2] };
    });
    box.innerHTML = /* HTML */ `<div class="notice" style="margin-top:20px">
        ${pending.length} baris valid. Tinjau data sebelum menggantikan nilai
        yang tersimpan.
      </div>
      <div class="table-wrap">${gradeTable(pending)}</div>
      <div class="actions">
        <button class="primary" id="commit-import">
          Simpan ${pending.length} nilai</button
        ><button class="secondary" id="cancel-import">Batalkan</button>
      </div>`;
    $("#commit-import").onclick = async () => {
      state().grades = pending;
      state().analysis = null;
      if (!(await save())) return;
      pending = [];
      render();
      toast("Nilai mahasiswa berhasil disimpan.");
    };
    $("#cancel-import").onclick = () => {
      pending = [];
      box.innerHTML = "";
      e.target.value = "";
    };
  } catch (err) {
    pending = [];
    box.innerHTML = /* HTML */ `<p role="alert" style="color:#ac375b">
      ${esc(err.message)}
    </p>`;
  }
}
