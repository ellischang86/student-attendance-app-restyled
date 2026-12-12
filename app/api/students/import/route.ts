import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { normalizeFullNameOrNickname, normalizeNickname } from '@/lib/student-name';

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let current = '';
  let row: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === ',' && !inQuotes) {
      row.push(current.trim());
      current = '';
      continue;
    }

    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') {
        i += 1;
      }
      row.push(current.trim());
      if (row.some((value) => value.length > 0)) {
        rows.push(row);
      }
      row = [];
      current = '';
      continue;
    }

    current += char;
  }

  if (current.length > 0 || row.length > 0) {
    row.push(current.trim());
    if (row.some((value) => value.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

function normalizeHeader(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
}

function parseBoolean(value?: string) {
  if (!value) return true;
  const normalized = value.trim().toLowerCase();
  return ['1', 'true', 'yes', 'y', 'active'].includes(normalized);
}

function parseMemberType(value?: string) {
  if (!value) return 'yes';
  const normalized = value.trim().toLowerCase();
  return ['1', 'true', 'yes', 'y', 'member', 'member_type'].includes(normalized) ? 'yes' : 'no';
}

function toDateValue(value?: string) {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed ? new Date(trimmed) : null;
}

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  let body: { csvText?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, message: 'CSV content is required.' }, { status: 400 });
  }

  const csvText = body.csvText?.trim();
  if (!csvText) {
    return NextResponse.json({ success: false, message: 'CSV content is required.' }, { status: 400 });
  }

  const rows = parseCsv(csvText);
  if (rows.length < 2) {
    return NextResponse.json({ success: false, message: 'CSV must include at least a header row and one student row.' }, { status: 400 });
  }

  const headerRow = rows[0].map((value) => value.trim());
  const dataRows = rows.slice(1);

  const headerMap = headerRow.reduce<Record<string, number>>((acc, header, index) => {
    acc[normalizeHeader(header)] = index;
    return acc;
  }, {});

  const columnIndexes = {
    fullName: headerMap.full_name ?? headerMap.name ?? headerMap.fullname ?? -1,
    nickname: headerMap.nickname ?? -1,
    birthdate: headerMap.birthdate ?? -1,
    address: headerMap.address ?? -1,
    memberType: headerMap.member_type ?? headerMap.membership ?? -1,
    activeNlk: headerMap.active_nlk ?? headerMap.active ?? headerMap.is_active ?? -1,
    className: headerMap.class_name ?? headerMap.class ?? -1,
  };

  const classRows = await prisma.class.findMany({ select: { class_id: true, class_name: true } });

  const classLookup = new Map<string, number>();
  classRows.forEach((row) => {
    classLookup.set((row.class_name || '').trim().toLowerCase(), row.class_id);
  });

  try {
    const imported = await prisma.$transaction(async (tx) => {
      let count = 0;

      for (const row of dataRows) {
        const values = row as string[];
        const fullName = values[columnIndexes.fullName] || values[columnIndexes.nickname] || '';
        const nickname = values[columnIndexes.nickname] || '';
        const birthdate = toDateValue(values[columnIndexes.birthdate]);
        const address = values[columnIndexes.address] || '';
        const memberType = parseMemberType(values[columnIndexes.memberType]);
        const activeNlk = parseBoolean(values[columnIndexes.activeNlk]);
        const className = values[columnIndexes.className] || '';
        const classId = className ? classLookup.get(className.trim().toLowerCase()) ?? null : null;

        const normalizedFullName = normalizeFullNameOrNickname(fullName, nickname);
        const normalizedNickname = nickname.trim() ? normalizeNickname(nickname) : null;
        const normalizedAddress = address.trim() || null;

        if (!normalizedFullName && !normalizedNickname) {
          continue;
        }

        await tx.student.create({
          data: {
            full_name: normalizedFullName,
            nickname: normalizedNickname,
            birthdate,
            address: normalizedAddress,
            active_nlk: activeNlk,
            member_type: memberType,
            class_id: classId,
          },
        });

        count += 1;
      }

      return count;
    });

    return NextResponse.json({ success: true, imported, message: `Imported ${imported} student(s).` });
  } catch (error) {
    console.error('CSV student import failed', error);
    return NextResponse.json({ success: false, message: 'Failed to import students from CSV.' }, { status: 500 });
  }
}
