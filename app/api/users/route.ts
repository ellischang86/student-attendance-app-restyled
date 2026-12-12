import { NextResponse } from 'next/server';
import bcrypt from 'bcrypt';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

type UserRole = 'admin' | 'teacher';

const USER_SELECT = {
  user_id: true,
  username: true,
  full_name: true,
  role: true,
  is_active: true,
  created_at: true,
  updated_at: true,
} as const;

function isRole(value: unknown): value is UserRole {
  return value === 'admin' || value === 'teacher';
}

function hasPrismaCode(error: unknown, code: string) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

function invalidBody() {
  return NextResponse.json(
    { success: false, message: 'Invalid user details.' },
    { status: 400 }
  );
}

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const users = await prisma.user.findMany({
    select: USER_SELECT,
    orderBy: [{ role: 'asc' }, { username: 'asc' }],
  });

  return NextResponse.json(
    { success: true, users },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return invalidBody();
    body = parsed as Record<string, unknown>;
  } catch {
    return invalidBody();
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
  const role = body.role === undefined ? 'teacher' : body.role;
  const password = body.password;

  if (
    !/^[A-Za-z0-9._-]{3,50}$/.test(username) ||
    (body.full_name !== undefined && typeof body.full_name !== 'string') ||
    fullName.length > 100 ||
    !isRole(role) ||
    typeof password !== 'string' ||
    password.length < 12 ||
    Buffer.byteLength(password, 'utf8') > 72 ||
    (body.is_active !== undefined && typeof body.is_active !== 'boolean')
  ) {
    return invalidBody();
  }

  const passwordHash = await bcrypt.hash(password, 12);

  try {
    const user = await prisma.user.create({
      data: {
        username,
        full_name: fullName || null,
        role,
        is_active: body.is_active === undefined ? true : body.is_active,
        password_hash: passwordHash,
      },
      select: USER_SELECT,
    });

    return NextResponse.json({ success: true, user }, { status: 201 });
  } catch (error) {
    if (hasPrismaCode(error, 'P2002')) {
      return NextResponse.json(
        { success: false, message: 'That username is already in use.' },
        { status: 409 }
      );
    }
    throw error;
  }
}
