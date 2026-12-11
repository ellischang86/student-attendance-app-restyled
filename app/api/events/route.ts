import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';
import { requireAdmin, requireAuth } from '@/lib/auth';

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const events = await prisma.event.findMany({
    include: { _count: { select: { event_groups: true } } },
    orderBy: { event_date: 'desc' },
  });

  const rows = events.map(({ _count, ...e }) => ({
    ...e,
    group_count: _count.event_groups,
  }));

  return NextResponse.json(rows);
}

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { event_name, event_description, event_date } = await req.json();

  if (!event_name || !event_date) {
    return NextResponse.json(
      { success: false, message: 'Event name and date are required.' },
      { status: 400 }
    );
  }

  const event = await prisma.event.create({
    data: {
      event_name,
      event_description: event_description ?? null,
      event_date: new Date(event_date),
    },
  });

  return NextResponse.json({ success: true, event_id: event.event_id });
}
