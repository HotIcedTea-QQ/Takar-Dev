const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID, randomBytes } = require("node:crypto");
const {
  fail,
  text,
  empty,
  metadata,
  learning,
  checkPdf,
} = require("./validation.cjs");
const { migrate } = require("./schema.cjs");
const { createAuth } = require("./auth.cjs");

function createStore(
  filename = path.resolve(__dirname, "../../.local/sitakar.sqlite"),
) {
  if (filename !== ":memory:")
    fs.mkdirSync(path.dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  migrate(db);
  const auth = createAuth(db);
  const transaction = (fn) => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  };
  function lecturer(user) {
    if (!user || user.role !== "dosen")
      throw fail("Hanya dosen yang dapat melakukan tindakan ini.", 403);
  }
  function accessible(id, user, write = false) {
    if (!user) throw fail("Masuk terlebih dahulu.", 401);
    if (typeof id !== "string" || !/^[a-zA-Z0-9-]{1,100}$/.test(id))
      throw fail("ID kelas tidak valid.");
    const row = db.prepare("SELECT * FROM classes WHERE id=?").get(id);
    const owner = row?.owner_id === user.id;
    const member =
      !write &&
      user.role === "mahasiswa" &&
      db
        .prepare(
          "SELECT 1 FROM enrollments WHERE class_id=? AND user_id=? AND status='approved'",
        )
        .get(id, user.id);
    if (!row || (!owner && !member))
      throw fail("Kelas tidak ditemukan atau tidak dapat diakses.", 404);
    if (write) lecturer(user);
    return row;
  }
  function meeting(id, week) {
    if (!Number.isInteger(week)) throw fail("Nomor pertemuan tidak valid.");
    const row = db
      .prepare("SELECT * FROM meetings WHERE class_id=? AND week=?")
      .get(id, week);
    if (!row) throw fail("Pertemuan tidak ada dalam RPS.");
    return row;
  }
  function one(id, user) {
    const row = accessible(id, user);
    const c = {
      id: row.id,
      ownerId: row.owner_id,
      ...JSON.parse(row.metadata),
      pdfName: row.pdf_name,
      hasPdf: !!row.pdf,
      created: row.created,
      learning: {},
      versions: {},
    };
    if (user.role === "dosen") {
      c.joinCode = row.join_code;
      c.enrollments = db
        .prepare(
          "SELECT e.id,e.status,u.id AS userId,u.name,u.nim FROM enrollments e JOIN users u ON u.id=e.user_id WHERE e.class_id=? ORDER BY u.name",
        )
        .all(id);
    }
    c.schedule = c.schedule.map((m) => ({ ...m, id: meeting(id, m.week).id }));
    for (const m of c.schedule) {
      const old = db
        .prepare(
          "SELECT state,version FROM learning WHERE class_id=? AND week=?",
        )
        .get(id, m.week);
      const state = old ? JSON.parse(old.state) : empty();
      state.grades = db
        .prepare(
          "SELECT g.id,r.id AS studentId,r.user_id AS userId,r.nim,r.name AS nama,g.score AS nilai FROM grades g JOIN roster r ON r.id=g.student_id WHERE g.meeting_id=?",
        )
        .all(m.id);
      state.reflections = db
        .prepare(
          "SELECT r.*,u.name FROM reflections r LEFT JOIN users u ON u.id=r.user_id WHERE r.meeting_id=? ORDER BY r.rowid",
        )
        .all(m.id)
        .map((r) => ({
          ...JSON.parse(r.content),
          id: r.id,
          userId: r.user_id,
          name: r.name || "Refleksi lama (belum terhubung)",
        }));
      if (user.role === "mahasiswa") {
        state.grades = state.grades.filter((g) => g.userId === user.id);
        state.reflections = state.reflections.filter(
          (r) => r.userId === user.id,
        );
        state.teacher = "";
        state.analysis = null;
        state.recommendation = "";
        state.selectedRecommendation = "";
        state.evaluation = "";
      }
      if (old || state.grades.length || state.reflections.length)
        c.learning[m.week] = state;
      c.versions[m.week] = old?.version || 0;
    }
    return c;
  }
  function insert(value, pdf, name, user, id = randomUUID()) {
    const m = metadata(value);
    if (
      db
        .prepare(
          "SELECT 1 FROM classes WHERE owner_id=? AND lower(trim(json_extract(metadata,'$.code')))=? AND lower(trim(json_extract(metadata,'$.semester')))=?",
        )
        .get(user.id, m.code.toLowerCase(), m.semester.toLowerCase())
    )
      throw fail("Kode kelas dan semester sudah digunakan.", 409);
    db.prepare(
      "INSERT INTO classes(id,metadata,pdf,pdf_name,created,owner_id,join_code) VALUES(?,?,?,?,?,?,?)",
    ).run(
      id,
      JSON.stringify(m),
      pdf,
      name,
      new Date().toISOString(),
      user.id,
      randomBytes(6).toString("hex").toUpperCase(),
    );
    for (const row of m.schedule)
      db.prepare("INSERT INTO meetings VALUES(?,?,?)").run(
        randomUUID(),
        id,
        row.week,
      );
    return id;
  }
  function writeState(id, week, state, version) {
    db.prepare(
      "INSERT INTO learning VALUES(?,?,?,?) ON CONFLICT(class_id,week) DO UPDATE SET state=excluded.state,version=excluded.version",
    ).run(
      id,
      week,
      JSON.stringify({ ...state, grades: [], reflections: [] }),
      version,
    );
  }
  function writeGrades(classId, meetingId, grades) {
    const retained = [];
    for (const grade of grades) {
      let student = db
        .prepare("SELECT * FROM roster WHERE class_id=? AND nim=?")
        .get(classId, grade.nim);
      if (!student) {
        student = { id: randomUUID() };
        db.prepare("INSERT INTO roster VALUES(?,?,?,?,NULL)").run(
          student.id,
          classId,
          grade.nim,
          grade.nama,
        );
      } else
        db.prepare("UPDATE roster SET name=? WHERE id=?").run(
          grade.nama,
          student.id,
        );
      const existing = db
        .prepare("SELECT id FROM grades WHERE meeting_id=? AND student_id=?")
        .get(meetingId, student.id);
      const id = existing?.id || randomUUID();
      db.prepare(
        "INSERT INTO grades VALUES(?,?,?,?) ON CONFLICT(meeting_id,student_id) DO UPDATE SET score=excluded.score",
      ).run(id, meetingId, student.id, grade.nilai);
      retained.push(id);
    }
    for (const grade of db
      .prepare("SELECT id FROM grades WHERE meeting_id=?")
      .all(meetingId))
      if (!retained.includes(grade.id))
        db.prepare("DELETE FROM grades WHERE id=?").run(grade.id);
  }
  const store = {
    auth,
    list(user) {
      if (!user) throw fail("Masuk terlebih dahulu.", 401);
      const rows =
        user.role === "dosen"
          ? db
              .prepare(
                "SELECT id FROM classes WHERE owner_id=? ORDER BY created,id",
              )
              .all(user.id)
          : db
              .prepare(
                "SELECT class_id AS id FROM enrollments WHERE user_id=? AND status='approved' ORDER BY rowid",
              )
              .all(user.id);
      return rows.map((r) => one(r.id, user));
    },
    one,
    create(value, pdf, name, user) {
      lecturer(user);
      checkPdf(Buffer.from(pdf).toString("base64"));
      return transaction(() =>
        one(
          insert(
            { ...value, demo: false },
            pdf,
            text(name, "Nama PDF", 200, true),
            user,
          ),
          user,
        ),
      );
    },
    pdf(id, user) {
      const row = accessible(id, user);
      if (!row.pdf) throw fail("PDF RPS tidak tersedia.", 404);
      return row;
    },
    save(id, week, value, version, user) {
      accessible(id, user, true);
      return transaction(() => {
        const c = one(id, user),
          m = meeting(id, week);
        if (
          !Number.isInteger(version) ||
          version < 0 ||
          c.versions[week] !== version
        )
          throw fail(
            "Data telah berubah di tab lain. Muat ulang halaman sebelum menyimpan.",
            409,
          );
        // Reflection authorship is exclusively controlled by the student endpoint.
        const clean = learning({ ...value, reflections: [] }, c.students);
        writeGrades(id, m.id, clean.grades);
        writeState(id, week, clean, version + 1);
        return { version: version + 1 };
      });
    },
    reflect(id, week, value, version, user) {
      if (user?.role !== "mahasiswa")
        throw fail("Hanya mahasiswa dapat mengirim refleksi.", 403);
      accessible(id, user);
      return transaction(() => {
        const c = one(id, user),
          m = meeting(id, week);
        if (!Number.isInteger(version) || c.versions[week] !== version)
          throw fail(
            "Data berubah. Muat ulang sebelum mengirim refleksi.",
            409,
          );
        const content = learning(
          { ...empty(), reflections: [value] },
          c.students,
        ).reflections[0];
        content.date = new Date().toISOString();
        const existing = db
          .prepare(
            "SELECT id FROM reflections WHERE meeting_id=? AND user_id=?",
          )
          .get(m.id, user.id);
        const reflectionId = existing?.id || randomUUID();
        db.prepare(
          "INSERT INTO reflections VALUES(?,?,?,?) ON CONFLICT(meeting_id,user_id) DO UPDATE SET content=excluded.content",
        ).run(reflectionId, m.id, user.id, JSON.stringify(content));
        const old = db
          .prepare("SELECT state FROM learning WHERE class_id=? AND week=?")
          .get(id, week);
        writeState(
          id,
          week,
          {
            ...(old ? JSON.parse(old.state) : empty()),
            analysis: null,
          },
          version + 1,
        );
        return { id: reflectionId, version: version + 1 };
      });
    },
    join(code, user) {
      if (user?.role !== "mahasiswa")
        throw fail("Hanya mahasiswa dapat bergabung ke kelas.", 403);
      code = text(code, "Kode bergabung", 12, true).toUpperCase();
      if (!/^[A-F0-9]{12}$/.test(code))
        throw fail("Kode bergabung tidak valid.");
      const c = db
        .prepare("SELECT id FROM classes WHERE join_code=?")
        .get(code);
      if (!c) throw fail("Kode kelas tidak ditemukan.", 404);
      const current = db
        .prepare("SELECT * FROM enrollments WHERE class_id=? AND user_id=?")
        .get(c.id, user.id);
      if (current) return { status: current.status };
      db.prepare("INSERT INTO enrollments VALUES(?,?,?,'pending')").run(
        randomUUID(),
        c.id,
        user.id,
      );
      return { status: "pending" };
    },
    requests(user) {
      if (user.role !== "mahasiswa") return [];
      return db
        .prepare(
          "SELECT e.id,e.status,json_extract(c.metadata,'$.name') AS name FROM enrollments e JOIN classes c ON c.id=e.class_id WHERE e.user_id=?",
        )
        .all(user.id);
    },
    approve(id, enrollmentId, decision, user) {
      accessible(id, user, true);
      if (
        typeof enrollmentId !== "string" ||
        !/^[a-f0-9-]{36}$/.test(enrollmentId)
      )
        throw fail("ID keanggotaan tidak valid.");
      if (!["approved", "rejected"].includes(decision))
        throw fail("Keputusan tidak valid.");
      return transaction(() => {
        const e = db
          .prepare(
            "SELECT e.*,u.nim,u.name FROM enrollments e JOIN users u ON u.id=e.user_id WHERE e.id=? AND e.class_id=?",
          )
          .get(enrollmentId, id);
        if (!e || e.status !== "pending")
          throw fail("Permintaan tidak ditemukan atau sudah diproses.", 409);
        if (decision === "approved") {
          const cap = JSON.parse(accessible(id, user, true).metadata).students;
          if (
            db
              .prepare(
                "SELECT count(*) AS n FROM enrollments WHERE class_id=? AND status='approved'",
              )
              .get(id).n >= cap
          )
            throw fail("Kapasitas kelas sudah penuh.");
          const roster = db
            .prepare("SELECT * FROM roster WHERE class_id=? AND nim=?")
            .get(id, e.nim);
          if (roster?.user_id && roster.user_id !== e.user_id)
            throw fail("NIM sudah terhubung ke akun lain.", 409);
          if (roster)
            db.prepare("UPDATE roster SET user_id=? WHERE id=?").run(
              e.user_id,
              roster.id,
            );
          else
            db.prepare("INSERT INTO roster VALUES(?,?,?,?,?)").run(
              randomUUID(),
              id,
              e.nim,
              e.name,
              e.user_id,
            );
        }
        db.prepare("UPDATE enrollments SET status=? WHERE id=?").run(
          decision,
          e.id,
        );
        return { status: decision };
      });
    },
    export(user) {
      lecturer(user);
      return {
        format: "sitakar-backup",
        version: 1,
        created: new Date().toISOString(),
        classes: store.list(user).map((c) => ({
          ...c,
          pdfBase64: c.hasPdf
            ? Buffer.from(store.pdf(c.id, user).pdf).toString("base64")
            : null,
        })),
      };
    },
    restore(backup, user) {
      lecturer(user);
      if (
        backup?.format !== "sitakar-backup" ||
        backup.version !== 1 ||
        !Array.isArray(backup.classes) ||
        backup.classes.length > 200
      )
        throw fail("Format cadangan SiTAKAR tidak valid.");
      return transaction(() => {
        let added = 0,
          skipped = 0;
        for (const c of backup.classes) {
          if (
            !c ||
            typeof c.id !== "string" ||
            !/^[a-zA-Z0-9-]{1,100}$/.test(c.id)
          )
            throw fail("ID cadangan tidak valid.");
          const existing = db
            .prepare("SELECT owner_id FROM classes WHERE id=?")
            .get(c.id);
          if (existing?.owner_id === user.id) {
            skipped++;
            continue;
          }
          const m = metadata(c),
            bytes = c.pdfBase64 ? checkPdf(c.pdfBase64) : null;
          if (!bytes && !m.demo)
            throw fail("PDF RPS tidak ada dalam cadangan.");
          // Other owners' IDs are never adopted. Memberships are never restored from JSON.
          const id = insert(
            m,
            bytes,
            c.pdfName ? text(c.pdfName, "Nama PDF", 200, true) : null,
            user,
            existing ? randomUUID() : c.id,
          );
          for (const [week, value] of Object.entries(c.learning || {})) {
            const meet = meeting(id, Number(week)),
              state = learning(value, m.students);
            writeGrades(id, meet.id, state.grades);
            for (const r of state.reflections)
              db.prepare("INSERT INTO reflections VALUES(?,?,NULL,?)").run(
                randomUUID(),
                meet.id,
                JSON.stringify(r),
              );
            writeState(id, Number(week), state, 1);
          }
          added++;
        }
        return { added, skipped };
      });
    },
    info(user) {
      lecturer(user);
      const classes = store.list(user);
      return {
        type: "SQLite",
        classes: classes.length,
        meetings: classes.reduce(
          (n, c) => n + Object.keys(c.learning).length,
          0,
        ),
      };
    },
    close: () => db.close(),
  };
  return store;
}
module.exports = { createStore, metadata, learning, checkPdf, empty };
