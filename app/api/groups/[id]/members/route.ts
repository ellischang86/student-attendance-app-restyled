import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin, requireAuth } from '@/lib/auth';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await params;

  const members = await prisma.eventGroupMember.findMany({
    where: { group_id: Number(id) },
    include: { student: { select: { student_id: true, full_name: true, nickname: true } } },
  });

  const rows = members
    .map((m) => ({ ...m.student, _sort: (m.student.nickname?.trim() || m.student.full_name || '') as string }))
    .sort((a, b) => a._sort.localeCompare(b._sort))
    .map(({ _sort, ...rest }) => rest);

  return NextResponse.json(rows);
}

// Add (or move) a student into this group for the group's event.
//
// event_group_members has a composite primary key on (student_id, event_id) -
// a student can only be in one group per event. So adding a student who
// already belongs to a *different* group in this event must move them, not
// silently no-op.
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { group_id, student_id } = await req.json();

  if (!group_id || !student_id) {
    return NextResponse.json(
      { success: false, message: 'group_id and student_id are required.' },
      { status: 400 }
    );
  }

  const group = await prisma.eventGroup.findUnique({ where: { group_id } });

  if (!group) {
    return NextResponse.json({ success: false, message: 'Group not found.' }, { status: 404 });
  }

  await prisma.eventGroupMember.upsert({
    where: { student_id_event_id: { student_id, event_id: group.event_id } },
    create: { event_id: group.event_id, student_id, group_id },
    update: { group_id },
  });

  return NextResponse.json({ success: true });
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { group_id, student_id } = await req.json();

  if (!group_id || !student_id) {
    return NextResponse.json(
      { success: false, message: 'group_id and student_id are required.' },
      { status: 400 }
    );
  }

  const group = await prisma.eventGroup.findUnique({ where: { group_id } });

  if (!group) {
    return NextResponse.json({ success: false, message: 'Group not found.' }, { status: 404 });
  }

  await prisma.eventGroupMember.deleteMany({
    where: { student_id, event_id: group.event_id, group_id },
  });

  return NextResponse.json({ success: true });
}
