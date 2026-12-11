/**
 * One-off data migration: MySQL (phpMyAdmin) -> Prisma Postgres.
 *
 * Run with:
 *   npm run migrate:data
 *
 * Requires these env vars (put them in .env.migration or export them):
 *   MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE
 *   DATABASE_URL   (the new Prisma Postgres connection string; already in .env)
 *
 * Prerequisite: the Postgres schema must already exist, i.e. you've run
 *   npx prisma migrate dev --name init
 * (or `npx prisma db push`) against DATABASE_URL before running this script.
 *
 * Order matters because of foreign keys: classes/parents/users first
 * (no dependencies), then students, then everything that references
 * students/events.
 */
import "dotenv/config";
import mysql from "mysql2/promise";
import prisma from "../lib/prisma";

const SCHEDULE_TO_DB: Record<string, "TEN_AM" | "TWO_PM" | "FOUR_PM"> = {
  "10AM": "TEN_AM",
  "2PM": "TWO_PM",
  "4PM": "FOUR_PM",
};

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.MYSQL_HOST || "localhost",
    port: Number(process.env.MYSQL_PORT) || 3306,
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD || "",
    database: process.env.MYSQL_DATABASE || "db_nlk",
  });

  console.log("Connected to MySQL source database.");

  // --- classes ------------------------------------------------------------
  const [classes]: any = await conn.query("SELECT * FROM classes");
  for (const c of classes) {
    await prisma.class.create({
      data: {
        class_id: c.class_id,
        class_name: c.class_name,
        description: c.description,
      },
    });
  }
  console.log(`Migrated ${classes.length} classes.`);

  // --- parents --------------------------------------------------------------
  const [parents]: any = await conn.query("SELECT * FROM parents");
  for (const p of parents) {
    await prisma.parent.create({
      data: {
        parent_id: p.parent_id,
        full_name: p.full_name,
        phone_number: p.phone_number,
        email: p.email,
        address: p.address,
      },
    });
  }
  console.log(`Migrated ${parents.length} parents.`);

  // --- users ----------------------------------------------------------------
  const [users]: any = await conn.query("SELECT * FROM users");
  for (const u of users) {
    await prisma.user.create({
      data: {
        user_id: u.user_id,
        username: u.username,
        password_hash: u.password_hash,
        full_name: u.full_name,
        role: u.role,
        is_active: !!u.is_active,
        created_at: u.created_at ?? new Date(),
        updated_at: u.updated_at,
      },
    });
  }
  console.log(`Migrated ${users.length} users.`);

  // --- students ---------------------------------------------------------
  const [students]: any = await conn.query("SELECT * FROM students");
  for (const s of students) {
    await prisma.student.create({
      data: {
        student_id: s.student_id,
        full_name: s.full_name,
        nickname: s.nickname,
        birthdate: s.birthdate,
        address: s.address,
        active_nlk: !!s.active_nlk,
        member_type: s.member_type || "yes",
        parent_id: s.parent_id,
        class_id: s.class_id,
      },
    });
  }
  console.log(`Migrated ${students.length} students.`);

  // --- attendance -------------------------------------------------------
  const [attendance]: any = await conn.query("SELECT * FROM attendance");
  for (const a of attendance) {
    await prisma.attendance.create({
      data: {
        attendance_id: a.attendance_id,
        student_id: a.student_id,
        schedule: SCHEDULE_TO_DB[a.schedule],
        attendance_date: a.attendance_date,
        time_in: a.time_in,
        time_out: a.time_out,
        remarks: a.remarks,
      },
    });
  }
  console.log(`Migrated ${attendance.length} attendance records.`);

  // --- events -------------------------------------------------------------
  const [events]: any = await conn.query("SELECT * FROM events");
  for (const e of events) {
    await prisma.event.create({
      data: {
        event_id: e.event_id,
        event_name: e.event_name,
        event_description: e.event_description,
        event_date: e.event_date,
      },
    });
  }
  console.log(`Migrated ${events.length} events.`);

  // --- event_groups ---------------------------------------------------------
  const [eventGroups]: any = await conn.query("SELECT * FROM event_groups");
  for (const g of eventGroups) {
    await prisma.eventGroup.create({
      data: {
        group_id: g.group_id,
        event_id: g.event_id,
        group_name: g.group_name,
        group_leaders: g.group_leaders,
      },
    });
  }
  console.log(`Migrated ${eventGroups.length} event groups.`);

  // --- event_group_members -----------------------------------------------
  const [members]: any = await conn.query("SELECT * FROM event_group_members");
  for (const m of members) {
    await prisma.eventGroupMember.create({
      data: {
        event_id: m.event_id,
        student_id: m.student_id,
        group_id: m.group_id,
      },
    });
  }
  console.log(`Migrated ${members.length} event group members.`);

  // --- event_attendance -----------------------------------------------------
  const [eventAttendance]: any = await conn.query("SELECT * FROM event_attendance");
  for (const ea of eventAttendance) {
    await prisma.eventAttendance.create({
      data: {
        event_attendance_id: ea.event_attendance_id,
        event_id: ea.event_id,
        student_id: ea.student_id,
        attendance_date: ea.attendance_date,
        time_in: ea.time_in,
        time_out: ea.time_out,
        remarks: ea.remarks,
      },
    });
  }
  console.log(`Migrated ${eventAttendance.length} event attendance records.`);

  // --- fix Postgres auto-increment sequences --------------------------------
  // We inserted explicit ids above, so each table's sequence is still at 1.
  // Bump each one to MAX(id)+1 or the next insert will collide.
  const sequenceFixes: [string, string][] = [
    ["classes", "class_id"],
    ["parents", "parent_id"],
    ["users", "user_id"],
    ["students", "student_id"],
    ["attendance", "attendance_id"],
    ["events", "event_id"],
    ["event_groups", "group_id"],
    ["event_attendance", "event_attendance_id"],
  ];
  for (const [table, column] of sequenceFixes) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('"${table}"', '${column}'), COALESCE((SELECT MAX(${column}) FROM "${table}"), 1))`
    );
  }
  console.log("Reset auto-increment sequences.");

  await conn.end();
  await prisma.$disconnect();
  console.log("Done.");
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
