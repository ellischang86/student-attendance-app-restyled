import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;

  const groups = await prisma.eventGroup.findMany({
    where: { event_id: Number(id) },
  });

  return NextResponse.json(groups);
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const { group_name } = await req.json();

  await prisma.eventGroup.create({
    data: { event_id: Number(id), group_name },
  });

  return NextResponse.json({ success: true });
}

export async function PUT(req: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { group_id, group_name } = await req.json();

  await prisma.eventGroup.update({
    where: { group_id },
    data: { group_name },
  });

  return NextResponse.json({ success: true });
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { group_id } = await req.json();

  // event_group_members rows cascade-delete automatically via the FK
  // (onDelete: Cascade in schema.prisma), so no separate cleanup is needed,
  // but we keep it explicit here to mirror the original behavior exactly.
  await prisma.eventGroup.delete({ where: { group_id } });

  return NextResponse.json({ success: true });
}
