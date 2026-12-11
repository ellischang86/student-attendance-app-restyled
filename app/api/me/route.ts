import { cookies } from 'next/headers';
import jwt from 'jsonwebtoken';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get('token')?.value;

  if (!token) return NextResponse.json({ user: null });

  try {
    const decoded: any = jwt.verify(token, process.env.JWT_SECRET as string);

    // The JWT itself only carries { id, role }. We look up full_name fresh
    // on each request so it can't go stale relative to the users table.
    const user = await prisma.user.findUnique({
      where: { user_id: decoded.id },
      select: { full_name: true },
    });

    return NextResponse.json({
      user: {
        ...decoded,
        full_name: user?.full_name ?? null,
      },
    });
  } catch {
    return NextResponse.json({ user: null });
  }
}
