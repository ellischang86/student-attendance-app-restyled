import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

// NOTE: this route predates app/api/groups/[id]/members/route.ts and doesn't
// supply event_id, which event_group_members requires (NOT NULL). MySQL in
// non-strict mode silently let that through; Postgres/Prisma won't. We look
// the event_id up from the group so this keeps working. Consider removing
// this route in favor of the [id]/members version if nothing still calls it.
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { group_id, student_id } = await req.json();

  const group = await prisma.eventGroup.findUnique({ where: { group_id } });
  if (!group) {
    return NextResponse.json({ success: false, message: 'Group not found.' }, { status: 404 });
  }

  await prisma.eventGroupMember.create({
    data: { group_id, student_id, event_id: group.event_id },
  });

  return NextResponse.json({ success: true });
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { group_id, student_id } = await req.json();

  await prisma.eventGroupMember.deleteMany({
    where: { group_id, student_id },
  });

  return NextResponse.json({ success: true });
}
