import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';

export async function GET() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      { user: null },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const user = await prisma.user.findUnique({
    where: { user_id: sessionUser.id },
    select: { username: true, full_name: true },
  });

  return NextResponse.json(
    {
      user: {
        ...sessionUser,
        username: user?.username ?? null,
        full_name: user?.full_name ?? null,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
