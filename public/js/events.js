function bind() {
  document.querySelectorAll('[name="text-size"]').forEach((input) => {
    input.onchange = () => {
      applyTextSize(input.value);
      try {
        localStorage.setItem("sitakar-text-size", textSize);
        $("#text-size-status").textContent = "Ukuran huruf tersimpan.";
      } catch {
        $("#text-size-status").textContent =
          "Ukuran huruf diterapkan. Penyimpanan browser tidak tersedia.";
      }
    };
  });
  bindMembership();
  bindAISettings();
  bindClassPages();
  document
    .querySelectorAll("[data-page]")
    .forEach((b) => (b.onclick = () => go(b.dataset.page)));
  document
    .querySelectorAll("[data-meeting]")
    .forEach((b) => (b.onclick = () => openMeeting(b.dataset.meeting)));
  document.querySelectorAll("[data-tab]").forEach(
    (b) =>
      (b.onclick = () => {
        tab = b.dataset.tab;
        if (tab === "student") rating = state().reflections[0]?.rating || 3;
        render();
      }),
  );
  document
    .querySelectorAll("[data-action]")
    .forEach((b) => (b.onclick = () => action(b.dataset.action)));
  document.querySelectorAll("[data-rating]").forEach(
    (b) =>
      (b.onclick = () => {
        rating = +b.dataset.rating;
        document.querySelectorAll("[data-rating]").forEach((x) => {
          x.classList.toggle("selected", +x.dataset.rating === rating);
          x.setAttribute("aria-pressed", +x.dataset.rating === rating);
        });
      }),
  );
  document.querySelectorAll("[data-recommend]").forEach(
    (b) =>
      (b.onclick = async () => {
        const index = ci,
          week = courses[ci].activeWeek,
          target = state();
        const previous = { ...target };
        const buttons = [...document.querySelectorAll("[data-recommend]")];
        buttons.forEach((button) => (button.disabled = true));
        target.selectedRecommendation = b.dataset.recommend;
        target.recommendation = b.dataset.recommend;
        const saved = await save(index, week);
        buttons.forEach((button) => (button.disabled = false));
        if (!saved) {
          Object.assign(target, previous);
          return;
        }
        if (!b.isConnected || ci !== index || courses[ci].activeWeek !== week)
          return;
        buttons.forEach((button) => {
          const selected =
            button.dataset.recommend === target.selectedRecommendation;
          button
            .closest(".recommendation-card")
            .classList.toggle("chosen", selected);
          button.setAttribute("aria-pressed", String(selected));
          button.innerHTML = `${icon("check")}${selected ? "Dipilih & tersimpan" : "Pilih kegiatan"}`;
        });
        $("#plan").value = target.recommendation;
        $("#selected-recommendation").textContent =
          "Pilihan tersimpan: " + target.selectedRecommendation;
        toast("Kegiatan dipilih. Anda dapat menyesuaikan rencananya.");
      }),
  );
  if ($("#search"))
    $("#search").oninput = (e) => {
      let visible = 0;
      document.querySelectorAll("[data-course]").forEach((c) => {
        c.hidden = !c.dataset.course.includes(e.target.value.toLowerCase());
        if (!c.hidden) visible++;
      });
      $("#no-results").hidden = visible > 0;
    };
  if ($("#teacher-form"))
    $("#teacher-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!$("#teacher").value.trim())
        return toast("Tuliskan refleksi terlebih dahulu.");
      state().teacher = $("#teacher").value.trim();
      state().analysis = null;
      if (!(await save())) return;
      toast("Refleksi dosen tersimpan. Analisis dapat dijalankan ulang.");
    };
  if ($("#student-form"))
    $("#student-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!$("#learned").value.trim() || !$("#challenge").value.trim())
        return toast("Lengkapi pengalaman dan tantangan belajar.");
      state().reflections = [
        {
          learned: $("#learned").value.trim(),
          challenge: $("#challenge").value.trim(),
          support: $("#support").value.trim(),
          rating,
          date: new Date().toLocaleString("id-ID"),
        },
      ];
      state().analysis = null;
      if (!(await save())) return;
      await loadClasses();
      render();
      toast("Terima kasih! Refleksimu sudah tersimpan.");
    };
  if ($("#plan-form"))
    $("#plan-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!$("#plan").value.trim())
        return toast("Tuliskan rencana tindak lanjut.");
      const previous = state().recommendation;
      state().recommendation = $("#plan").value.trim();
      if (!(await save())) {
        state().recommendation = previous;
        return;
      }
      render();
      toast("Rencana tindak lanjut tersimpan.");
    };
  if ($("#csv")) $("#csv").onchange = importCSV;
  if ($("#evaluation-form"))
    $("#evaluation-form").onsubmit = async (e) => {
      e.preventDefault();
      const previous = state().evaluation;
      state().evaluation = $("#evaluation").value.trim();
      if (!(await save())) {
        state().evaluation = previous;
        return;
      }
      toast("Evaluasi tindak lanjut tersimpan pada pertemuan ini.");
    };
}
async function action(a) {
  if (a === "analyze") return analyzeWithAI();
  if (a === "logout") {
    return logout();
  } else if (a === "active") openMeeting(0);
  else if (a === "classes") go("classes");
  else if (a === "reflection") {
    if (!courses.length) return go("classes");
    tab = "student";
    rating = state().reflections[0]?.rating || 3;
    go("meeting");
  } else if (["grades", "analysis", "recommendation"].includes(a)) {
    tab = a;
    go("meeting");
  } else if (a === "template")
    download(
      "template-nilai.csv",
      "nim,nama,nilai\n240001,Mahasiswa Demo 1,82\n240002,Mahasiswa Demo 2,68\n240003,Mahasiswa Demo 3,90",
      "text/csv",
    );
  else if (a === "export") {
    download(
      "ringkasan-sitakar.txt",
      `SiTAKAR — ANALISIS PEMBELAJARAN\n${courses[ci].name}\nPertemuan ${courses[ci].activeWeek}\n\n${JSON.stringify(state().analysis, null, 2)}\n\nTindak lanjut: ${state().recommendation || "Belum dipilih"}\n\n${state().analysis?.aiText ? "Hasil AI perlu ditinjau dosen." : "Simulasi lokal, bukan keluaran layanan AI."}`,
      "text/plain",
    );
  }
}
