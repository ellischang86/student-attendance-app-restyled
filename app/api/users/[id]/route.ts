import { NextResponse } from 'next/server';
import bcrypt from 'bcrypt';
import { Prisma } from '@/app/generated/prisma/client';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';

type UserRole = 'admin' | 'teacher';
type Params = { params: Promise<{ id: string }> };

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

export async function PUT(req: Request, { params }: Params) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id: idParam } = await params;
  const userId = Number(idParam);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return NextResponse.json(
      { success: false, message: 'Invalid user ID.' },
      { status: 400 }
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return invalidBody();
    body = parsed as Record<string, unknown>;
  } catch {
    return invalidBody();
  }

  const data: {
    username?: string;
    full_name?: string | null;
    role?: UserRole;
    is_active?: boolean;
    password_hash?: string;
  } = {};

  if (body.username !== undefined) {
    if (typeof body.username !== 'string') return invalidBody();
    const username = body.username.trim();
    if (!/^[A-Za-z0-9._-]{3,50}$/.test(username)) return invalidBody();
    data.username = username;
  }

  if (body.full_name !== undefined) {
    if (body.full_name !== null && typeof body.full_name !== 'string') return invalidBody();
    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    if (fullName.length > 100) return invalidBody();
    data.full_name = fullName || null;
  }

  if (body.role !== undefined) {
    if (!isRole(body.role)) return invalidBody();
    data.role = body.role;
  }

  if (body.is_active !== undefined) {
    if (typeof body.is_active !== 'boolean') return invalidBody();
    data.is_active = body.is_active;
  }

  if (body.password !== undefined) {
    if (
      typeof body.password !== 'string' ||
      body.password.length < 12 ||
      Buffer.byteLength(body.password, 'utf8') > 72
    ) {
      return invalidBody();
    }
    data.password_hash = await bcrypt.hash(body.password, 12);
  }

  if (Object.keys(data).length === 0) return invalidBody();

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({
        where: { user_id: userId },
        select: { user_id: true, role: true, is_active: true },
      });
      if (!current) return { type: 'not-found' as const };

      if (
        current.user_id === auth.user.id &&
        ((data.role !== undefined && data.role !== 'admin') || data.is_active === false)
      ) {
        return { type: 'self-access' as const };
      }

      const removingActiveAdmin = current.role === 'admin' && current.is_active &&
        ((data.role !== undefined && data.role !== 'admin') || data.is_active === false);
      if (removingActiveAdmin) {
        const activeAdminCount = await tx.user.count({
          where: { role: 'admin', is_active: true },
        });
        if (activeAdminCount <= 1) return { type: 'last-admin' as const };
      }

      const user = await tx.user.update({
        where: { user_id: userId },
        data,
        select: USER_SELECT,
      });
      return { type: 'updated' as const, user };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (outcome.type === 'not-found') {
      return NextResponse.json(
        { success: false, message: 'User not found.' },
        { status: 404 }
      );
    }
    if (outcome.type === 'self-access') {
      return NextResponse.json(
        { success: false, message: 'You cannot remove your own admin access.' },
        { status: 400 }
      );
    }
    if (outcome.type === 'last-admin') {
      return NextResponse.json(
        { success: false, message: 'At least one active admin account must remain.' },
        { status: 409 }
      );
    }

    return NextResponse.json({ success: true, user: outcome.user });
  } catch (error) {
    if (hasPrismaCode(error, 'P2002')) {
      return NextResponse.json(
        { success: false, message: 'That username is already in use.' },
        { status: 409 }
      );
    }
    if (hasPrismaCode(error, 'P2034')) {
      return NextResponse.json(
        { success: false, message: 'Another account change conflicted. Please try again.' },
        { status: 409 }
      );
    }
    throw error;
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id: idParam } = await params;
  const userId = Number(idParam);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return NextResponse.json(
      { success: false, message: 'Invalid user ID.' },
      { status: 400 }
    );
  }
  if (userId === auth.user.id) {
    return NextResponse.json(
      { success: false, message: 'You cannot delete your own account.' },
      { status: 400 }
    );
  }

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({
        where: { user_id: userId },
        select: { user_id: true, role: true, is_active: true },
      });
      if (!current) return 'not-found' as const;

      if (current.role === 'admin' && current.is_active) {
        const activeAdminCount = await tx.user.count({
          where: { role: 'admin', is_active: true },
        });
        if (activeAdminCount <= 1) return 'last-admin' as const;
      }

      await tx.user.delete({ where: { user_id: userId } });
      return 'deleted' as const;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (outcome === 'not-found') {
      return NextResponse.json(
        { success: false, message: 'User not found.' },
        { status: 404 }
      );
    }
    if (outcome === 'last-admin') {
      return NextResponse.json(
        { success: false, message: 'At least one active admin account must remain.' },
        { status: 409 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (hasPrismaCode(error, 'P2034')) {
      return NextResponse.json(
        { success: false, message: 'Another account change conflicted. Please try again.' },
        { status: 409 }
      );
    }
    throw error;
  }
}
