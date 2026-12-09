const { randomUUID, randomBytes } = require("node:crypto");

// Versioned, transactional migration: legacy JSON remains intact in learning.
function migrate(db) {
  db.exec("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;");
  const version = db.prepare("PRAGMA user_version").get().user_version;
  if (version >= 2) return;
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS classes(id TEXT PRIMARY KEY,metadata TEXT NOT NULL,pdf BLOB,pdf_name TEXT,created TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS learning(class_id TEXT NOT NULL REFERENCES classes(id),week INTEGER NOT NULL,state TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(class_id,week));
      CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        role TEXT NOT NULL CHECK(role IN ('dosen','mahasiswa')),nim TEXT UNIQUE,salt TEXT NOT NULL,password_hash TEXT NOT NULL,created TEXT NOT NULL);
      ALTER TABLE classes ADD COLUMN owner_id TEXT REFERENCES users(id);
      ALTER TABLE classes ADD COLUMN join_code TEXT;
      CREATE UNIQUE INDEX classes_join_code ON classes(join_code);
      CREATE UNIQUE INDEX classes_owner_code_semester ON classes(owner_id,lower(trim(json_extract(metadata,'$.code'))),lower(trim(json_extract(metadata,'$.semester'))));
      CREATE TABLE meetings(id TEXT PRIMARY KEY,class_id TEXT NOT NULL REFERENCES classes(id),week INTEGER NOT NULL CHECK(week BETWEEN 1 AND 32),UNIQUE(class_id,week));
      CREATE TABLE roster(id TEXT PRIMARY KEY,class_id TEXT NOT NULL REFERENCES classes(id),nim TEXT NOT NULL,name TEXT NOT NULL,user_id TEXT REFERENCES users(id),UNIQUE(class_id,nim),UNIQUE(class_id,user_id));
      CREATE TABLE enrollments(id TEXT PRIMARY KEY,class_id TEXT NOT NULL REFERENCES classes(id),user_id TEXT NOT NULL REFERENCES users(id),status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected')),UNIQUE(class_id,user_id));
      CREATE TABLE grades(id TEXT PRIMARY KEY,meeting_id TEXT NOT NULL REFERENCES meetings(id),student_id TEXT NOT NULL REFERENCES roster(id),score REAL NOT NULL CHECK(score BETWEEN 0 AND 100),UNIQUE(meeting_id,student_id));
      CREATE TABLE reflections(id TEXT PRIMARY KEY,meeting_id TEXT NOT NULL REFERENCES meetings(id),user_id TEXT REFERENCES users(id),content TEXT NOT NULL,UNIQUE(meeting_id,user_id));
      CREATE INDEX enrollment_user ON enrollments(user_id,status);
    `);
    for (const c of db.prepare("SELECT * FROM classes").all()) {
      db.prepare("UPDATE classes SET join_code=? WHERE id=?").run(
        randomBytes(6).toString("hex").toUpperCase(),
        c.id,
      );
      for (const m of JSON.parse(c.metadata).schedule) {
        const meetingId = randomUUID();
        db.prepare("INSERT INTO meetings VALUES(?,?,?)").run(
          meetingId,
          c.id,
          m.week,
        );
        const old = db
          .prepare("SELECT state FROM learning WHERE class_id=? AND week=?")
          .get(c.id, m.week);
        if (!old) continue;
        const state = JSON.parse(old.state);
        for (const grade of state.grades || []) {
          let student = db
            .prepare("SELECT id FROM roster WHERE class_id=? AND nim=?")
            .get(c.id, grade.nim);
          if (!student) {
            student = { id: randomUUID() };
            db.prepare("INSERT INTO roster VALUES(?,?,?,?,NULL)").run(
              student.id,
              c.id,
              grade.nim,
              grade.nama,
            );
          }
          db.prepare("INSERT INTO grades VALUES(?,?,?,?)").run(
            randomUUID(),
            meetingId,
            student.id,
            grade.nilai,
          );
        }
        for (const reflection of state.reflections || [])
          db.prepare("INSERT INTO reflections VALUES(?,?,NULL,?)").run(
            randomUUID(),
            meetingId,
            JSON.stringify(reflection),
          );
      }
    }
    db.exec("PRAGMA user_version=2; COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
module.exports = { migrate };
