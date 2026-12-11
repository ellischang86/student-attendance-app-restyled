import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';

const VALID_SCHEDULES = ['10AM', '4PM'] as const;

// Map between the DB enum (which can't start with a digit in Prisma) and
// the plain strings the API/frontend use.
const SCHEDULE_TO_DB: Record<string, 'TEN_AM' | 'TWO_PM' | 'FOUR_PM'> = {
  '10AM': 'TEN_AM',
  '2PM': 'TWO_PM',
  '4PM': 'FOUR_PM',
};

// ---------------------------------------------------------------------------
// GET /api/attendance?schedule=10AM&date=2025-01-01&includeInactive=0
//
// Returns every student (active by default) along with their attendance
// status for the requested schedule and date.
// ---------------------------------------------------------------------------
export async function GET(req: Request) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const schedule = searchParams.get('schedule') || '10AM';
  const dateParam = searchParams.get('date');
  const includeInactive = searchParams.get('includeInactive') === '1';

  const attendanceDate = dateParam || new Date().toISOString().slice(0, 10);
  const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(attendanceDate) && !Number.isNaN(new Date(attendanceDate).getTime());

  if (!isValidDate) {
    return NextResponse.json(
      { success: false, message: 'Invalid date.' },
      { status: 400 }
    );
  }

  if (!VALID_SCHEDULES.includes(schedule as (typeof VALID_SCHEDULES)[number])) {
    return NextResponse.json(
      { success: false, message: 'Invalid schedule.' },
      { status: 400 }
    );
  }

  const students = await prisma.student.findMany({
    where: includeInactive ? undefined : { active_nlk: true },
    include: {
      class: true,
      attendance: {
        where: {
          schedule: SCHEDULE_TO_DB[schedule],
          attendance_date: new Date(attendanceDate),
        },
      },
    },
  });

  const result = students
    .map((s) => {
      const a = s.attendance[0];
      let status: 'NOT_YET' | 'IN' | 'OUT' = 'NOT_YET';
      if (a?.time_in && !a?.time_out) status = 'IN';
      else if (a?.time_in && a?.time_out) status = 'OUT';

      return {
        student_id: s.student_id,
        full_name: s.full_name,
        nickname: s.nickname,
        birthdate: s.birthdate,
        active_nlk: s.active_nlk,
        member_type: s.member_type || 'yes',
        class_id: s.class_id,
        class_name: s.class?.class_name ?? null,
        status,
        time_in: a?.time_in ?? null,
        time_out: a?.time_out ?? null,
        _sort: (s.nickname?.trim() || s.full_name || '') as string,
      };
    })
    .sort((a, b) => a._sort.localeCompare(b._sort))
    .map(({ _sort, ...rest }) => rest);

  return NextResponse.json({ success: true, schedule, students: result });
}

// ---------------------------------------------------------------------------
// POST /api/attendance
// body: { student_id, schedule, action: 'IN' | 'OUT' | 'CANCEL' }
//
// The `attendance` table has no unique key on (student_id, schedule, date),
// so instead of relying on an upsert we look the row up first and decide
// whether to insert, update, or delete.
// ---------------------------------------------------------------------------
export async function POST(req: Request) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const { student_id, schedule, date: dateParam, action } = body || {};

  const attendanceDate = dateParam || new Date().toISOString().slice(0, 10);
  const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(attendanceDate) && !Number.isNaN(new Date(attendanceDate).getTime());

  if (!student_id || !VALID_SCHEDULES.includes(schedule) || !isValidDate) {
    return NextResponse.json(
      { success: false, message: 'Missing or invalid student_id / schedule / date.' },
      { status: 400 }
    );
  }

  if (!['IN', 'OUT', 'CANCEL'].includes(action)) {
    return NextResponse.json(
      { success: false, message: 'Invalid action.' },
      { status: 400 }
    );
  }

  const dbSchedule = SCHEDULE_TO_DB[schedule];
  const dbDate = new Date(attendanceDate);

  const existing = await prisma.attendance.findFirst({
    where: { student_id, schedule: dbSchedule, attendance_date: dbDate },
  });

  try {
    if (action === 'IN') {
      if (existing) {
        await prisma.attendance.update({
          where: { attendance_id: existing.attendance_id },
          data: { time_in: new Date(), time_out: null },
        });
      } else {
        await prisma.attendance.create({
          data: {
            student_id,
            schedule: dbSchedule,
            attendance_date: dbDate,
            time_in: new Date(),
          },
        });
      }
    } else if (action === 'OUT') {
      if (!existing || !existing.time_in) {
        return NextResponse.json(
          { success: false, message: 'Student has not checked in yet.' },
          { status: 400 }
        );
      }
      await prisma.attendance.update({
        where: { attendance_id: existing.attendance_id },
        data: { time_out: new Date() },
      });
    } else if (action === 'CANCEL') {
      if (existing) {
        await prisma.attendance.delete({ where: { attendance_id: existing.attendance_id } });
      }
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Attendance update failed:', err);
    return NextResponse.json(
      { success: false, message: 'Could not update attendance.' },
      { status: 500 }
    );
  }
}
