import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

type Params = { params: Promise<{ id: string }> };

// ---------------------------------------------------------------------------
// GET /api/events/[id]/attendance
//
// Returns the roster of students who belong to a group for this event,
// along with each student's check-in status for *today*. If the event has
// no groups at all yet, hasGroups is false and students is empty - the page
// uses this to gate access per the "only when a group exists" rule.
// ---------------------------------------------------------------------------
export async function GET(_req: Request, { params }: Params) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await params;
  const eventId = Number(id);

  const event = await prisma.event.findUnique({ where: { event_id: eventId } });

  if (!event) {
    return NextResponse.json({ success: false, message: 'Event not found.' }, { status: 404 });
  }

  const groupCount = await prisma.eventGroup.count({ where: { event_id: eventId } });

  if (groupCount === 0) {
    return NextResponse.json({ success: true, hasGroups: false, students: [] });
  }

  const members = await prisma.eventGroupMember.findMany({
    where: { event_id: eventId },
    include: {
      student: true,
      group: true,
    },
  });

  // At most one row per student for this event (UNIQUE(event_id, student_id)),
  // so no date filter is needed here.
  const attendanceRows = await prisma.eventAttendance.findMany({
    where: { event_id: eventId },
  });
  const attendanceByStudent = new Map(attendanceRows.map((a) => [a.student_id, a]));

  const students = members
    .map((m) => {
      const a = attendanceByStudent.get(m.student_id);
      const status: 'IN' | 'NOT_YET' = a?.time_in ? 'IN' : 'NOT_YET';

      return {
        student_id: m.student.student_id,
        full_name: m.student.full_name,
        nickname: m.student.nickname,
        group_id: m.group.group_id,
        group_name: m.group.group_name,
        status,
        time_in: a?.time_in ?? null,
        time_out: a?.time_out ?? null,
        _sort: (m.student.full_name?.trim() || m.student.nickname?.trim() || '') as string,
      };
    })
    .sort((a, b) => a._sort.localeCompare(b._sort))
    .map(({ _sort, ...rest }) => rest);

  return NextResponse.json({ success: true, hasGroups: true, students });
}

// ---------------------------------------------------------------------------
// POST /api/events/[id]/attendance
// body: { student_id, action: 'IN' | 'OUT' | 'CANCEL' }
// ---------------------------------------------------------------------------
export async function POST(req: Request, { params }: Params) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await params;
  const eventId = Number(id);
  const { student_id, action } = await req.json();

  if (!student_id) {
    return NextResponse.json(
      { success: false, message: 'student_id is required.' },
      { status: 400 }
    );
  }

  if (!['IN', 'OUT', 'CANCEL'].includes(action)) {
    return NextResponse.json({ success: false, message: 'Invalid action.' }, { status: 400 });
  }

  // event_attendance has a UNIQUE(event_id, student_id) constraint in the
  // live schema — a student can only ever have one attendance row per
  // event (not one per day), so we look it up via that compound key rather
  // than filtering by date.
  const existing = await prisma.eventAttendance.findUnique({
    where: { event_id_student_id: { event_id: eventId, student_id } },
  });

  try {
    if (action === 'IN') {
      if (existing) {
        await prisma.eventAttendance.update({
          where: { event_attendance_id: existing.event_attendance_id },
          data: { time_in: new Date(), time_out: null },
        });
      } else {
        const event = await prisma.event.findUnique({ where: { event_id: eventId } });
        await prisma.eventAttendance.create({
          data: {
            event_id: eventId,
            student_id,
            attendance_date: event?.event_date ?? new Date(),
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
      await prisma.eventAttendance.update({
        where: { event_attendance_id: existing.event_attendance_id },
        data: { time_out: new Date() },
      });
    } else if (action === 'CANCEL') {
      if (existing) {
        await prisma.eventAttendance.delete({
          where: { event_attendance_id: existing.event_attendance_id },
        });
      }
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Event attendance update failed:', err);
    return NextResponse.json(
      { success: false, message: 'Could not update attendance.' },
      { status: 500 }
    );
  }
}
