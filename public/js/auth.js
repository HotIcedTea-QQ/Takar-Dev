let currentUser = null;
let loginOptions = { googleEnabled: false, demoEnabled: true, loginError: "" };

function renderLogin() {
  $("#app").innerHTML = /* HTML */ `<main class="login">
    <section class="login-card">
      <div class="login-story">
        ${brand()}
        <h1>
          Belajar.<br />Berefleksi.<br /><span style="color:var(--purple)"
            >Bertumbuh.</span
          >
        </h1>
        <p>
          Ruang untuk memahami proses belajar dan merancang pembelajaran yang
          lebih bermakna.
        </p>
        ${uni()}
      </div>
      <div class="login-form">
        <span class="pill">✦ Ruang belajar pribadi</span>
        <h1>Selamat datang di SiTAKAR</h1>
        <p>
          Masuk menggunakan akun Google UNESA. Sistem mengenali peran Anda
          secara otomatis dari email yang terverifikasi.
        </p>
        <section class="google-login">
          <h2>Akun UNESA</h2>
          ${loginOptions.googleEnabled ? '<a class="primary google-button" href="/api/auth/google/start">Masuk dengan Google</a>' : '<button class="secondary google-button" disabled>Masuk dengan Google</button><small>SSO belum aktif pada lingkungan ini. Gunakan akun demo untuk mencoba aplikasi.</small>'}
          <p>
            Mahasiswa: <b>NIM@mhs.unesa.ac.id</b><br />Dosen:
            <b>nama@unesa.ac.id</b>
          </p>
        </section>
        ${
          loginOptions.demoEnabled
            ? /* HTML */ `<section class="demo-login">
                <h2>Coba tanpa mendaftar</h2>
                <div class="demo-login-buttons">
                  <button type="button" class="primary" data-demo-role="dosen">
                    Demo dosen</button
                  ><button
                    type="button"
                    class="secondary"
                    data-demo-role="mahasiswa"
                  >
                    Demo mahasiswa
                  </button>
                </div>
                <p>
                  Data contoh dipakai bersama oleh pengunjung demo dan terpisah
                  dari data asli. Konfigurasi AI dosen juga dipakai bersama.
                  Jangan masukkan data pribadi ke ruang demo.
                </p>
              </section>`
            : ""
        }

        <p id="login-option-status" role="alert">
          ${esc(loginOptions.loginError)}
        </p>
      </div>
    </section>
  </main>`;
  document.querySelectorAll("[data-demo-role]").forEach(
    (button) =>
      (button.onclick = async () => {
        document
          .querySelectorAll("[data-demo-role]")
          .forEach((b) => (b.disabled = true));
        try {
          const result = await classRequest("auth/demo", {
            role: button.dataset.demoRole,
          });
          currentUser = result.user;
          role = currentUser.role;
          page = "dashboard";
          ci = 0;
          aiConfig = null;
          await loadClasses();
          render();
          toast("Mode demo aktif. Data contoh terpisah dari data asli.");
        } catch (error) {
          $("#login-option-status").textContent = error.message;
          document
            .querySelectorAll("[data-demo-role]")
            .forEach((b) => (b.disabled = false));
        }
      }),
  );
}

async function logout() {
  if (aiBusy) return toast("Tunggu proses AI selesai sebelum keluar.");
  try {
    await saveQueue;
    await classRequest("auth/logout", {});
    currentUser = null;
    role = "";
    courses = [];
    data = {};
    aiConfig = null;
    rpsDraft = null;
    pending = [];
    page = "dashboard";
    ci = 0;
    sessionStorage.removeItem("sitakar-role");
    render();
  } catch (error) {
    toast(error.message);
  }
}
