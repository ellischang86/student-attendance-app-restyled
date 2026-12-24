# Migrating db_nlk from phpMyAdmin/MySQL to Prisma Postgres

This covers what changed in the code and exactly what to do in Prisma / the
terminal to finish the migration.

## What changed in the code

- `lib/db.ts` (raw `mysql2` pool, the same connection info as your
  `$servername/$username/$password/$database` snippet) is **removed**.
- `lib/prisma.ts` is the new database entry point — a Prisma Client singleton
  using the `pg` driver adapter.
- `prisma/schema.prisma` models your 8 tables (`students`, `classes`,
  `parents`, `attendance`, `events`, `event_groups`, `event_group_members`,
  `event_attendance`, `users`) for Postgres.
- Every file under `app/api/**` that used `pool.query(...)` now uses
  `prisma.<model>.findMany/create/update/delete(...)` instead. API responses
  keep the exact same JSON shape, so the frontend pages don't need changes.
- `mysql:enum('10AM','2PM','4PM')` became a Postgres enum `Schedule` with
  values `TEN_AM/TWO_PM/FOUR_PM` (Prisma enum values can't start with a
  digit) — routes map `'10AM' <-> 'TEN_AM'` for you, so the API still speaks
  `'10AM'` externally.
- `tinyint(1)` flags (`active_nlk`, `is_active`) became real Postgres
  `Boolean` columns.
- `students.member_type` is a real `enum('yes','no')` column (confirmed by
  your latest structure dump) — modeled as a Prisma `MemberType` enum with
  the same two values, default `yes`.
- Your latest dump also revealed `event_attendance` has a
  `UNIQUE(event_id, student_id)` constraint — meaning a student can only
  ever have **one** attendance row per event, not one per day. The original
  route code looked rows up by `attendance_date = CURDATE()`, which doesn't
  match that constraint; I fixed `app/api/events/[id]/attendance/route.ts`
  to look existing rows up via `(event_id, student_id)` instead.

## What you need to do

### 1. Create the Prisma Postgres database
Go to [console.prisma.io](https://console.prisma.io) (or the Vercel Storage
tab if you're deploying there) and create a Prisma Postgres instance. You'll
get two connection strings:
- a **pooled** one (`pooled.db.prisma.io`) — use this for `DATABASE_URL`
- a **direct** one (`db.prisma.io`) — use this for `DIRECT_URL`

Put both into `.env` (placeholders are already there):

```env
DATABASE_URL="postgres://USER:PASSWORD@pooled.db.prisma.io:5432/?sslmode=require"
DIRECT_URL="postgres://USER:PASSWORD@db.prisma.io:5432/?sslmode=require"
```

### 2. Install dependencies
```bash
npm install
```
This pulls in `prisma`, `@prisma/client`, `@prisma/adapter-pg`, `dotenv`, and
`tsx` (added to `package.json`), and keeps `mysql2` as a dev dependency for
the one-off data migration script.

### 3. Create the schema in Postgres
```bash
npx prisma migrate dev
```
This applies pending migrations from `prisma/migrations` and generates the
client into `app/generated/prisma`.

The attendance uniqueness migration prevents simultaneous check-ins from
creating duplicate rows. Before applying it to an existing database or
importing attendance data, check for duplicates:

```sql
SELECT student_id, schedule, attendance_date, COUNT(*) AS row_count
FROM attendance
GROUP BY student_id, schedule, attendance_date
HAVING COUNT(*) > 1;
```

Reconcile any returned rows in the source or target database before applying
the migration or importing attendance data; it intentionally fails rather
than discard existing attendance data. In production, apply pending
migrations with `npx prisma migrate deploy`.

### 4. Migrate your existing data
Set the source MySQL credentials (your existing
`$servername/$username/$password/$database`) as env vars and run the script:
```bash
export MYSQL_HOST=localhost
export MYSQL_PORT=3306
export MYSQL_USER=root
export MYSQL_PASSWORD=mysql
export MYSQL_DATABASE=db_nlk

npm run migrate:data
```
`scripts/migrate-data.ts` copies every table over in FK-safe order, preserves
the original numeric ids, and resets Postgres's auto-increment sequences at
the end so future inserts don't collide with the migrated ids.

If your MySQL server is on a different machine than where you run this
script, either run it on that machine, or open a tunnel/allow remote access
temporarily.

### 5. Verify
```bash
npx prisma studio
```
Browse the tables and spot-check a few students/events/attendance rows
against phpMyAdmin.

### 6. Run the app
```bash
npm run dev
```
Log in and click through students, classes, events, and attendance to
confirm everything reads/writes correctly.

### 7. Retire the old MySQL database
Once you've verified the app is working end-to-end against Postgres for a
while, you can decommission the MySQL database (keep the `db_backup/*.sql`
dumps as an archival backup regardless).
