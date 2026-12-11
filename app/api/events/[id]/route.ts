import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin, requireAuth } from '@/lib/auth';

type Params = { params: Promise<{ id: string }> };

// GET a single event (used by the event attendance page to show its name)
export async function GET(_req: Request, { params }: Params) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await params;

  const event = await prisma.event.findUnique({ where: { event_id: Number(id) } });

  if (!event) {
    return NextResponse.json({ success: false, message: 'Event not found.' }, { status: 404 });
  }

  return NextResponse.json({ success: true, event });
}

// UPDATE
export async function PUT(req: Request, { params }: Params) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await params;
  const { event_name, event_description, event_date } = await req.json();

  if (!event_name || !event_date) {
    return NextResponse.json(
      { success: false, message: 'Event name and date are required.' },
      { status: 400 }
    );
  }

  await prisma.event.update({
    where: { event_id: Number(id) },
    data: {
      event_name,
      event_description: event_description ?? null,
      event_date: new Date(event_date),
    },
  });

  return NextResponse.json({ success: true });
}

// DELETE
export async function DELETE(_req: Request, { params }: Params) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await params;

  await prisma.event.delete({ where: { event_id: Number(id) } });

  return NextResponse.json({ success: true });
}
