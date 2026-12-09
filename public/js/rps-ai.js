function bindRpsAI() {
  const button = $("#rps-ai-fill");
  if (!button) return;
  button.onclick = async () => {
    if (aiBusy) return toast("Tunggu permintaan AI sebelumnya selesai.");
    const token = rpsDraft,
      form = $("#class-form"),
      status = $("#rps-ai-status"),
      upload = $("#rps-upload"),
      saveButton = $("#save-class");
    aiBusy = true;
    button.disabled = true;
    upload.disabled = true;
    saveButton.disabled = true;
    status.textContent =
      "AI sedang membaca teks RPS… maksimal 60 detik. Anda masih dapat mengoreksi isian.";
    try {
      const result = await classRequest("rps/autofill", { draftToken: token });
      if (!form.isConnected || rpsDraft !== token) return;
      const fields = result.fields;
      let updated = 0,
        protectedFields = 0;
      for (const [name, key] of Object.entries({
        name: "name",
        code: "courseCode",
        program: "program",
        sks: "sks",
        description: "description",
        outcomes: "outcomes",
      })) {
        const element = form.querySelector(`[name="${name}"]`);
        if (element.dataset.userEdited) {
          protectedFields++;
          continue;
        }
        if (
          fields[key] !== "" &&
          fields[key] !== null &&
          fields[key] !== undefined
        ) {
          element.value = fields[key];
          updated++;
          const badge = element
            .closest(".autofill-field,.field")
            ?.querySelector(".badge");
          if (badge) {
            badge.textContent = "Terisi dengan AI";
            badge.classList.add("green");
          }
        }
      }
      const schedule = $("#schedule-editor");
      if (!schedule.dataset.userEdited && fields.schedule.length) {
        schedule.innerHTML = scheduleInputs(fields.schedule);
        bindReview();
      } else if (schedule.dataset.userEdited) protectedFields++;
      $("#rps-verified").checked = false;
      const count = [
        "name",
        "code",
        "program",
        "sks",
        "description",
        "outcomes",
      ].filter((name) =>
        form.querySelector(`[name="${name}"]`).value.trim(),
      ).length;
      $("#rps-summary-count").textContent =
        `${count} dari 6 bagian identitas dan capaian terisi · ${schedule.querySelectorAll("[data-schedule-row]").length} pertemuan. Cocokkan hasil dengan PDF sebelum menyimpan.`;
      status.textContent = `${updated} bagian diisi dengan AI (${result.provider} · ${result.model}). ${protectedFields ? protectedFields + " bagian yang sudah diedit dipertahankan. " : ""}Hasil AI perlu diverifikasi; bagian yang tidak ditemukan tetap perlu dilengkapi.`;
    } catch (error) {
      if (status.isConnected) status.textContent = error.message;
    } finally {
      aiBusy = false;
      if (button.isConnected) button.disabled = false;
      if (upload.isConnected) upload.disabled = false;
      if (saveButton.isConnected) saveButton.disabled = false;
    }
  };
}
