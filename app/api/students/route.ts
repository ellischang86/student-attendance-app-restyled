import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin, requireAuth } from '@/lib/auth';
import { normalizeFullName, normalizeFullNameOrNickname, normalizeNickname } from '@/lib/student-name';

const STUDENT_SELECT = {
  student_id: true,
  full_name: true,
  nickname: true,
  birthdate: true,
  address: true,
  active_nlk: true,
  member_type: true,
  class_id: true,
  class: { select: { class_name: true } },
} as const;

function toStudentResponse(student: {
  student_id: number;
  full_name: string | null;
  nickname: string | null;
  birthdate: Date | null;
  address: string | null;
  active_nlk: boolean;
  member_type: string | null;
  class_id: number | null;
  class: { class_name: string } | null;
}) {
  const { class: studentClass, ...studentData } = student;
  return { ...studentData, class_name: studentClass?.class_name ?? null };
}

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const students = await prisma.student.findMany({
    select: STUDENT_SELECT,
  });

  const rows = students
    .map((s) => ({
      student_id: s.student_id,
      full_name: s.full_name,
      nickname: s.nickname,
      birthdate: s.birthdate,
      address: s.address,
      active_nlk: s.active_nlk,
      member_type: s.member_type,
      class_id: s.class_id,
      class_name: s.class?.class_name ?? null,
      _sort: (s.nickname?.trim() || s.full_name || '') as string,
    }))
    .sort((a, b) => a._sort.localeCompare(b._sort))
    .map(({ _sort, ...rest }) => rest);

  return NextResponse.json(rows);
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const { full_name, nickname, birthdate, address, active_nlk, class_id, member_type } = body;

  if (
    auth.user.role === 'teacher' &&
    (address !== undefined || active_nlk !== undefined)
  ) {
    return NextResponse.json(
      { success: false, message: 'Teachers can only add students from Attendance.' },
      { status: 403 }
    );
  }

  const student = await prisma.student.create({
    data: {
      full_name: normalizeFullNameOrNickname(full_name, nickname),
      nickname: nickname?.trim() ? normalizeNickname(nickname) : null,
      birthdate: birthdate ? new Date(birthdate) : null,
      address: address || null,
      active_nlk: active_nlk === undefined ? true : Boolean(active_nlk),
      member_type: member_type || 'yes',
      class_id: class_id || null,
    },
    select: STUDENT_SELECT,
  });

  return NextResponse.json({
    success: true,
    student_id: student.student_id,
    student: toStudentResponse(student),
  });
}

// Partial update: only the fields present in the body are changed, so a
// single-cell edit (e.g. just `nickname`) never overwrites the rest of the
// student's record.
export async function PUT(req: Request) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await req.json();
  const { student_id, ...rest } = body;

  if (!student_id) {
    return NextResponse.json(
      { success: false, message: 'student_id is required.' },
      { status: 400 }
    );
  }

  const allowedFields = ['full_name', 'nickname', 'birthdate', 'address', 'active_nlk', 'member_type', 'class_id'];
  const entries = Object.entries(rest).filter(
    ([key, value]) => allowedFields.includes(key) && value !== undefined
  );

  if (
    auth.user.role === 'teacher' &&
    entries.some(([key]) => !['full_name', 'nickname', 'birthdate', 'member_type', 'class_id'].includes(key))
  ) {
    return NextResponse.json(
      { success: false, message: 'Teachers can only edit attendance-page student fields.' },
      { status: 403 }
    );
  }

  if (entries.length === 0) {
    return NextResponse.json(
      { success: false, message: 'No fields to update.' },
      { status: 400 }
    );
  }

  if ('full_name' in Object.fromEntries(entries)) {
    const newName = typeof rest.full_name === 'string' ? rest.full_name.trim() : '';
    if (!newName) {
      return NextResponse.json(
        { success: false, message: 'Full name cannot be empty.' },
        { status: 400 }
      );
    }
  }

  const data: Record<string, unknown> = {};
  for (const [key, value] of entries) {
    if (value === '' && key !== 'full_name' && key !== 'nickname') {
      data[key] = null;
    } else if (key === 'birthdate') {
      data[key] = value ? new Date(value as string) : null;
    } else if (key === 'active_nlk') {
      data[key] = Boolean(value);
    } else if (key === 'full_name' && typeof value === 'string') {
      data[key] = normalizeFullName(value);
    } else if (key === 'nickname' && typeof value === 'string') {
      data[key] = normalizeNickname(value);
    } else {
      data[key] = value;
    }
  }

  const student = await prisma.student.update({
    where: { student_id },
    data,
    select: STUDENT_SELECT,
  });

  return NextResponse.json({ success: true, student: toStudentResponse(student) });
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { student_id } = await req.json();

  await prisma.student.delete({ where: { student_id } });

  return NextResponse.json({ success: true });
}
