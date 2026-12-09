let membershipRequests = [];
const membershipLabel = (status) =>
  ({
    pending: "Menunggu persetujuan dosen",
    approved: "Disetujui",
    rejected: "Ditolak",
  })[status] || status;

function joinClassPanel() {
  if (role !== "mahasiswa") return "";
  return /* HTML */ `<section class="panel" style="margin-bottom:24px">
    <h2>Bergabung ke kelas</h2>
    <p>
      Minta kode kelas kepada dosen. Dosen akan memeriksa NIM Anda sebelum
      menyetujui akses.
    </p>
    <form id="join-form">
      <label for="join-code">Kode kelas</label>
      <div class="actions">
        <input
          id="join-code"
          name="code"
          minlength="12"
          maxlength="12"
          pattern="[A-Fa-f0-9]{12}"
          placeholder="12 karakter kode kelas"
          required
        /><button class="primary">Ajukan bergabung</button>
      </div>
      <p id="join-status" role="status"></p>
    </form>
    ${membershipRequests.map((r) => /* HTML */ `<p>${esc(r.name)} · <span class="badge">${esc(membershipLabel(r.status))}</span></p>`).join("")}
    <button class="text-btn" id="refresh-membership">
      Periksa status terbaru
    </button>
  </section>`;
}

function membersPanel() {
  if (role !== "dosen") return "";
  const c = courses[ci];
  return /* HTML */ `<section class="panel" style="margin-top:24px">
    <h2>Peserta & akses kelas</h2>
    <p>
      Bagikan kode <strong class="join-code">${esc(c.joinCode)}</strong> kepada
      mahasiswa. Cocokkan nama dan NIM sebelum menyetujui.
    </p>
    <details>
      <summary>Identitas kelas</summary>
      <p>ID kelas: <code>${esc(c.id)}</code></p>
      <p>ID dosen: <code>${esc(c.ownerId)}</code></p>
    </details>
    ${
      (c.enrollments || []).length
        ? /* HTML */ `<div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>NIM</th>
                  <th>Status</th>
                  <th>Tindakan</th>
                </tr>
              </thead>
              <tbody>
                ${c.enrollments
                  .map(
                    (e) =>
                      /* HTML */ `<tr>
                        <td>${esc(e.name)}</td>
                        <td>${esc(e.nim)}</td>
                        <td>${esc(membershipLabel(e.status))}</td>
                        <td>
                          ${e.status === "pending" ? `<button class="mini-btn" data-member="${esc(e.id)}" data-decision="approved">Setujui</button> <button class="text-btn" data-member="${esc(e.id)}" data-decision="rejected">Tolak</button>` : "—"}
                        </td>
                      </tr>`,
                  )
                  .join("")}
              </tbody>
            </table>
          </div>`
        : "<p>Belum ada permintaan bergabung.</p>"
    }
    <button class="text-btn" id="refresh-membership">Muat ulang peserta</button>
  </section>`;
}

function bindMembership() {
  if ($("#join-form"))
    $("#join-form").onsubmit = async (event) => {
      event.preventDefault();
      const button = event.currentTarget.querySelector("button");
      button.disabled = true;
      try {
        const result = await classRequest("classes/join", {
          code: $("#join-code").value.trim(),
        });
        await loadClasses();
        render();
        toast(membershipLabel(result.status));
      } catch (error) {
        $("#join-status").textContent = error.message;
        button.disabled = false;
      }
    };
  if ($("#refresh-membership"))
    $("#refresh-membership").onclick = async () => {
      try {
        await loadClasses();
        render();
      } catch (error) {
        toast(error.message);
      }
    };
  document.querySelectorAll("[data-member]").forEach(
    (button) =>
      (button.onclick = async () => {
        button.disabled = true;
        try {
          await classRequest(`classes/${courses[ci].id}/members`, {
            enrollmentId: button.dataset.member,
            decision: button.dataset.decision,
          });
          await loadClasses();
          render();
          toast("Status peserta diperbarui.");
        } catch (error) {
          toast(error.message);
          button.disabled = false;
        }
      }),
  );
}
