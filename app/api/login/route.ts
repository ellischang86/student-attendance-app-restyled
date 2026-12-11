import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';

export async function POST(req: Request) {
  const { username, password } = await req.json();

  const user = await prisma.user.findFirst({
    where: { username, is_active: true },
  });

  if (!user) {
    return NextResponse.json({ success: false, message: 'User not found' });
  }

  const match = await bcrypt.compare(password, user.password_hash);

  if (!match) {
    return NextResponse.json({ success: false, message: 'Wrong password' });
  }

  const token = jwt.sign(
    { id: user.user_id, role: user.role },
    process.env.JWT_SECRET as string,
    { expiresIn: '7d' }
  );

  const cookieStore = await cookies();

  cookieStore.set('token', token, {
    httpOnly: true,
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });

  return NextResponse.json({ success: true });
}
