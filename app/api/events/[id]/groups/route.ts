import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin, requireAuth } from '@/lib/auth';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await params;

  const groups = await prisma.eventGroup.findMany({
    where: { event_id: Number(id) },
    include: { _count: { select: { members: true } } },
    orderBy: { group_name: 'asc' },
  });

  const rows = groups.map(({ _count, ...g }) => ({
    ...g,
    member_count: _count.members,
  }));

  return NextResponse.json(rows);
}

export async function POST(req: Request, { params }: Params) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await params;
  const { group_name, group_leaders } = await req.json();

  if (!group_name || !group_name.trim()) {
    return NextResponse.json(
      { success: false, message: 'Group name is required.' },
      { status: 400 }
    );
  }

  await prisma.eventGroup.create({
    data: {
      event_id: Number(id),
      group_name: group_name.trim(),
      group_leaders: group_leaders?.trim() || null,
    },
  });

  return NextResponse.json({ success: true });
}

export async function PUT(req: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { group_id, group_name, group_leaders } = await req.json();

  if (!group_id || !group_name || !group_name.trim()) {
    return NextResponse.json(
      { success: false, message: 'Group name is required.' },
      { status: 400 }
    );
  }

  await prisma.eventGroup.update({
    where: { group_id },
    data: {
      group_name: group_name.trim(),
      group_leaders: group_leaders?.trim() || null,
    },
  });

  return NextResponse.json({ success: true });
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { group_id } = await req.json();

  // event_group_members rows cascade-delete automatically via the
  // egm_ibfk_group foreign key, so no separate cleanup query is needed.
  await prisma.eventGroup.delete({ where: { group_id } });

  return NextResponse.json({ success: true });
}
