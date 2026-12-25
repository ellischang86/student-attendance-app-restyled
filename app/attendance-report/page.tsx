'use client';

import { useEffect, useMemo, useState, useRef } from 'react';

import { useToast } from '@/components/ToastProvider';
import { formatDateAsDDMMYYYY, parseDateDDMMYYYY } from '@/lib/date-input';

type Student = {
  student_id: number;
  full_name: string;
  nickname: string | null;
  class_name: string | null;
  member_type: 'yes' | 'no';
  status: 'NOT_YET' | 'IN' | 'OUT';
  time_in: string | null;
  time_out: string | null;
};

const SCHEDULES = ['10AM', '4PM'] as const;

function formatTime(value: string | null) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getTodayISODate() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function AttendanceReportPage() {
  const { showToast } = useToast();

  const [schedule, setSchedule] = useState<(typeof SCHEDULES)[number]>('10AM');
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedDate, setSelectedDate] = useState(getTodayISODate);
  const [dateFilterValue, setDateFilterValue] = useState(() => formatDateAsDDMMYYYY(selectedDate));
  const [activeOnly, setActiveOnly] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'NOT_YET' | 'IN' | 'OUT'>('OUT');
  const [memberFilter, setMemberFilter] = useState<'ALL' | 'yes' | 'no'>('ALL');
  const [visibleCount, setVisibleCount] = useState(80);

  const printRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const params = new URLSearchParams({
      schedule,
      date: selectedDate,
      includeInactive: activeOnly ? '0' : '1',
    });

    fetch(`/api/attendance?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setStudents(data.students);
        } else {
          showToast(data.message || 'Failed to load attendance.', 'error');
        }
      })
      .catch(() => showToast('Failed to load attendance.', 'error'))
      .finally(() => setLoading(false));
  }, [schedule, activeOnly, selectedDate, showToast]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const matchesSearch =
        !q ||
        s.full_name?.toLowerCase().includes(q) ||
        s.nickname?.toLowerCase().includes(q) ||
        s.class_name?.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'ALL' || s.status === statusFilter;
      const matchesMember = memberFilter === 'ALL' || s.member_type === memberFilter;
      return matchesSearch && matchesStatus && matchesMember;
    });
  }, [students, search, statusFilter, memberFilter]);

  const stats = useMemo(() => {
    const summarize = (group: Student[]) => {
      const inCount = group.filter((s) => s.status === 'IN').length;
      const outCount = group.filter((s) => s.status === 'OUT').length;
      const pending = group.length - inCount - outCount;
      return { total: group.length, inCount, outCount, pending };
    };

    const allStats = summarize(students);
    const memberGroup = students.filter((s) => s.member_type === 'yes');
    const nonMemberGroup = students.filter((s) => s.member_type === 'no');

    return {
      total: allStats.total,
      inCount: allStats.inCount,
      outCount: allStats.outCount,
      pending: allStats.pending,
      members: summarize(memberGroup),
      nonMembers: summarize(nonMemberGroup),
    };
  }, [students]);

  const visibleStudents = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (loading || !sentinel || filtered.length <= visibleCount) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisibleCount((count) => Math.min(count + 80, filtered.length));
        }
      },
      { rootMargin: '200px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [filtered.length, loading, visibleCount]);

  const filteredStats = useMemo(() => {
    const summarize = (group: Student[]) => {
      const inCount = group.filter((s) => s.status === 'IN').length;
      const outCount = group.filter((s) => s.status === 'OUT').length;
      const pending = group.length - inCount - outCount;
      return { total: group.length, inCount, outCount, pending };
    };

    const allStats = summarize(filtered);
    const memberGroup = filtered.filter((s) => s.member_type === 'yes');
    const nonMemberGroup = filtered.filter((s) => s.member_type === 'no');

    return {
      total: allStats.total,
      inCount: allStats.inCount,
      outCount: allStats.outCount,
      pending: allStats.pending,
      members: summarize(memberGroup),
      nonMembers: summarize(nonMemberGroup),
    };
  }, [filtered]);

  // -------------------------------------------------------------------------
  // Export CSV
  // -------------------------------------------------------------------------
 const handleExportCSV = () => {
  const summary = [
    `"Date: ${selectedDate} | Schedule: ${schedule} | Present: ${filteredStats.inCount} | Checked Out: ${filteredStats.outCount}"`,
  ];

  const headers = ['No.', 'Nickname', 'Full Name', 'Class', 'Status', 'Time In', 'Time Out'];
  const rows = filtered.map((s, i) => [
    i + 1,
    s.nickname || '',
    s.full_name || '',
    s.class_name || '',
    s.status,
    formatTime(s.time_in),
    formatTime(s.time_out),
  ]);

  const csvContent = [
    summary.join(','),
    headers.join(','),
    ...rows.map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
    ),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `attendance-report-${selectedDate}-${schedule}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

  const handleEmailReport = () => {
    const reportDate = formatDateAsDDMMYYYY(selectedDate);
    const params = new URLSearchParams({
      view: 'cm',
      fs: '1',
      to: 'newlifekids.indonesia@gmail.com',
      su: `Student Attendance ${reportDate}`,
      body: `Student attendance report date: ${reportDate}`,
    });

    window.open(`https://mail.google.com/mail/?${params.toString()}`, '_blank', 'noopener,noreferrer');
  };

  // -------------------------------------------------------------------------
  // Print
  // -------------------------------------------------------------------------
  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      <div className="page-shell attendance-report-page">
        <div className="container py-4" ref={printRef}>

          {/* Print-only header */}
          <div
            className="print-header mb-4"
            style={{ display: 'none' }}
          >
            <h4 className="mb-1">Attendance Report</h4>
            <p className="text-muted mb-1" style={{ fontSize: '0.9rem' }}>
              Date: <strong>{selectedDate}</strong>
              {' · '}Schedule: <strong>{schedule}</strong>
            </p>
            <div style={{ fontSize: '0.9rem' }}>
              <strong>Filtered Summary</strong>
              <div>
                Total: <strong>{filteredStats.total}</strong>
                {' · '}In: <strong className="text-success">{filteredStats.inCount}</strong>
                {' · '}Out: <strong style={{ color: 'var(--accent-dark)' }}>{filteredStats.outCount}</strong>
                {' · '}Pending: <strong>{filteredStats.pending}</strong>
              </div>
              <div>
                Members — Total: <strong>{filteredStats.members.total}</strong>
                {' · '}In: <strong className="text-success">{filteredStats.members.inCount}</strong>
                {' · '}Out: <strong style={{ color: 'var(--accent-dark)' }}>{filteredStats.members.outCount}</strong>
                {' · '}Pending: <strong>{filteredStats.members.pending}</strong>
              </div>
              <div>
                Non-members — Total: <strong>{filteredStats.nonMembers.total}</strong>
                {' · '}In: <strong className="text-success">{filteredStats.nonMembers.inCount}</strong>
                {' · '}Out: <strong style={{ color: 'var(--accent-dark)' }}>{filteredStats.nonMembers.outCount}</strong>
                {' · '}Pending: <strong>{filteredStats.nonMembers.pending}</strong>
              </div>
            </div>
          </div>

          <div className="report-actions card-modern mb-2 no-print">
            <button
              className="btn btn-sm btn-outline-secondary"
              onClick={handleExportCSV}
              title="Export as CSV"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="me-1">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeLinecap="round" strokeLinejoin="round" />
                <polyline points="7 10 12 15 17 10" strokeLinecap="round" strokeLinejoin="round" />
                <line x1="12" y1="15" x2="12" y2="3" strokeLinecap="round" />
              </svg>
              Export CSV
            </button>
            <button
              className="btn btn-sm btn-outline-secondary"
              onClick={handleEmailReport}
              title="Open a Gmail draft"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="me-1">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="m3 7 9 6 9-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Email report
            </button>
            <button
              className="btn btn-sm btn-outline-secondary"
              onClick={handlePrint}
              title="Print report"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="me-1">
                <polyline points="6 9 6 2 18 2 18 9" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="6" y="14" width="12" height="8" rx="1" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Print
            </button>
          </div>

          <details className="card-modern mb-2 attendance-summary no-print">
            <summary className="attendance-summary-toggle">Attendance summary</summary>
            <div className="attendance-stats">
              {[
                { label: 'All', ...stats },
                { label: 'Members', ...stats.members },
                { label: 'Non-members', ...stats.nonMembers },
              ].map(({ label, total, inCount, outCount, pending }) => (
                <div className="attendance-stats-row" key={label}>
                  <strong className="attendance-stats-label">{label}</strong>
                  <span className="attendance-stat-total">
                    Total <strong>{total}</strong>
                  </span>
                  <span className="attendance-stat-in" role="img" aria-label={`In: ${inCount}`} title="In">
                    <span aria-hidden="true">✓</span> <strong>{inCount}</strong>
                  </span>
                  <span className="attendance-stat-out" role="img" aria-label={`Out: ${outCount}`} title="Out">
                    <span aria-hidden="true">↗</span> <strong>{outCount}</strong>
                  </span>
                  <span className="attendance-stat-pending" role="img" aria-label={`Pending: ${pending}`} title="Pending">
                    <span aria-hidden="true">◷</span> <strong>{pending}</strong>
                  </span>
                </div>
              ))}
            </div>
          </details>

          <details className="card-modern mb-2 attendance-filters no-print" open>
            <summary className="attendance-filters-toggle">Filters</summary>
            <div className="attendance-filter-controls">
              <input
                id="reportAttendanceDate"
                type="text"
                autoComplete="off"
                aria-label="Attendance date (DD/MM/YYYY)"
                placeholder="DD/MM/YYYY"
                className="form-control form-control-sm attendance-date"
                value={dateFilterValue}
                onChange={(e) => {
                  setDateFilterValue(e.target.value);
                  const parsedDate = parseDateDDMMYYYY(e.target.value);
                  if (parsedDate && parsedDate !== selectedDate) {
                    setLoading(true);
                    setSelectedDate(parsedDate);
                    setVisibleCount(80);
                  }
                }}
                onBlur={(e) => {
                  const parsedDate = parseDateDDMMYYYY(e.currentTarget.value);
                  setDateFilterValue(formatDateAsDDMMYYYY(parsedDate || selectedDate));
                }}
              />
              <select
                className="form-select form-select-sm attendance-filter"
                aria-label="Schedule"
                value={schedule}
                onChange={(e) => {
                  setLoading(true);
                  setSchedule(e.target.value as typeof schedule);
                  setVisibleCount(80);
                }}
              >
                {SCHEDULES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select
                className="form-select form-select-sm attendance-filter"
                aria-label="Status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as typeof statusFilter);
                  setVisibleCount(80);
                }}
              >
                <option value="ALL">Status: All</option>
                <option value="NOT_YET">Not yet</option>
                <option value="IN">In</option>
                <option value="OUT">Out</option>
              </select>
              <select
                className="form-select form-select-sm attendance-filter"
                aria-label="Member"
                value={memberFilter}
                onChange={(e) => {
                  setMemberFilter(e.target.value as typeof memberFilter);
                  setVisibleCount(80);
                }}
              >
                <option value="ALL">Member: All</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
              <div className="form-check mb-0 attendance-active-toggle">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id="activeOnly"
                  checked={activeOnly}
                  onChange={(e) => {
                    setLoading(true);
                    setActiveOnly(e.target.checked);
                    setVisibleCount(80);
                  }}
                />
                <label className="form-check-label small text-muted" htmlFor="activeOnly">
                  Active only
                </label>
              </div>
            </div>
          </details>

          {/* Search */}
          <div
            className="report-toolbar card-modern px-3 py-2 mb-0 d-flex flex-wrap align-items-center gap-3 no-print"
            style={{ borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderBottom: 'none' }}
          >
            <div className="search-box flex-grow-1" style={{ minWidth: 200, maxWidth: 320 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="M21 21l-3.5-3.5" strokeLinecap="round" />
              </svg>
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Search name or class…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setVisibleCount(80);
                }}
              />
            </div>
          </div>

          {/* Table */}
          <div className="table-modern" style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}>
            <div className="table-responsive">
              <table className="table report-attendance-table">
                <thead>
                  <tr>
                    <th style={{ width: 48 }}>No.</th>
                    <th>Nickname</th>
                    <th>Full Name</th>
                    <th>Class</th>
                    <th>Time In</th>
                    <th>Time Out</th>
                  </tr>
                </thead>
                <tbody>
                  {loading &&
                    Array.from({ length: 6 }).map((_, i) => (
                      <tr key={i}>
                        {Array.from({ length: 6 }).map((__, j) => (
                          <td key={j}><div className="skeleton-row" /></td>
                        ))}
                      </tr>
                    ))}

                  {!loading && filtered.length === 0 && (
                    <tr>
                      <td colSpan={6}>
                        <div className="empty-state">
                          {search ? 'No students match your search.' : 'No students found.'}
                        </div>
                      </td>
                    </tr>
                  )}

                  {!loading &&
                    visibleStudents.map((s, index) => (
                      <tr key={s.student_id}>
                        <td className="text-muted">{index + 1}</td>
                        <td className="fw-semibold">
                          <span className="report-nickname">{s.nickname || <span className="text-muted">—</span>}</span>
                        </td>
                        <td>{s.full_name}</td>
                        <td>{s.class_name || <span className="text-muted">—</span>}</td>
                        <td>{formatTime(s.time_in)}</td>
                        <td>{formatTime(s.time_out)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
          {!loading && filtered.length > visibleStudents.length && (
            <div ref={loadMoreRef} aria-hidden="true" style={{ height: 1 }} />
          )}

        </div>
      </div>
    </>
  );
}