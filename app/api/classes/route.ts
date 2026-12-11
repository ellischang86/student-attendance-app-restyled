import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET() {
  const classes = await prisma.class.findMany({
    select: { class_id: true, class_name: true, description: true },
    orderBy: { class_name: 'asc' },
  });

  return NextResponse.json(classes);
}

export async function POST(req: Request) {
  const { class_name, description } = await req.json();

  await prisma.class.create({
    data: { class_name, description },
  });

  return NextResponse.json({ success: true });
}

export async function PUT(req: Request) {
  const { class_id, class_name, description } = await req.json();

  await prisma.class.update({
    where: { class_id },
    data: { class_name, description },
  });

  return NextResponse.json({ success: true });
}

export async function DELETE(req: Request) {
  const { class_id } = await req.json();

  await prisma.class.delete({ where: { class_id } });

  return NextResponse.json({ success: true });
}
