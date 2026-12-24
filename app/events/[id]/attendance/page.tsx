'use client';

import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';

import { useToast } from '@/components/ToastProvider';

type EventStudent = {
  student_id: number;
  full_name: string;
  nickname: string | null;
  group_id: number;
  group_name: string;
  status: 'NOT_YET' | 'IN' | 'OUT';
  time_in: string | null;
  time_out: string | null;
};

function formatTime(value: string | null) {
  if (!value) return '\u2014';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '\u2014';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function displayName(s: EventStudent) {
  return s.nickname && s.nickname.trim() ? s.nickname : s.full_name;
}

function getStudentStatus(s: EventStudent) {
  if (s.time_in && s.time_out) return 'OUT';
  if (s.time_in) return 'IN';
  return 'NOT_YET';
}

export default function EventAttendancePage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();

  const [eventName, setEventName] = useState<string>('');
  const [students, setStudents] = useState<EventStudent[]>([]);
  const [hasGroups, setHasGroups] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [liveUpdateError, setLiveUpdateError] = useState(false);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [bulkPending, setBulkPending] = useState(false);
  const attendanceRequestInFlightRef = useRef(false);

  const loadData = useCallback(async (background = false) => {
    if (attendanceRequestInFlightRef.current) return;
    attendanceRequestInFlightRef.current = true;
    if (!background) setLoading(true);
    try {
      const [eventRes, attendanceRes] = await Promise.all([
        background ? Promise.resolve(null) : fetch(`/api/events/${id}`, { cache: 'no-store' }),
        fetch(`/api/events/${id}/attendance`, { cache: 'no-store' }),
      ]);

      if (eventRes) {
        const eventData = await eventRes.json();
        if (eventData.success) setEventName(eventData.event.event_name);
      }

      const attendanceData = await attendanceRes.json();
      if (attendanceRes.ok && attendanceData.success) {
        setHasGroups(attendanceData.hasGroups);
        setStudents(attendanceData.students);
        setLiveUpdateError(false);
      } else {
        setLiveUpdateError(true);
        if (!background) showToast(attendanceData.message || 'Failed to load attendance.', 'error');
      }
    } catch {
      setLiveUpdateError(true);
      if (!background) showToast('Failed to load attendance.', 'error');
    } finally {
      attendanceRequestInFlightRef.current = false;
      if (!background) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load attendance when this event route is opened.
    loadData();
  }, [loadData]);

  useEffect(() => {
    const refresh = () => {
      if (
        document.visibilityState === 'visible' &&
        pendingId === null &&
        !bulkPending
      ) {
        void loadData(true);
      }
    };

    const intervalId = window.setInterval(refresh, 2000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loadData, pendingId, bulkPending]);

  const handleAction = async (student: EventStudent, action: 'IN' | 'OUT' | 'CANCEL') => {
    setPendingId(student.student_id);
    try {
      const res = await fetch(`/api/events/${id}/attendance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: student.student_id, action }),
      });
      const data = await res.json();

      if (!data.success) {
        showToast(data.message || 'Action failed.', 'error');
        return;
      }

      const name = displayName(student);
      if (action === 'IN') showToast(`${name} checked in`, 'success');
      else if (action === 'OUT') showToast(`${name} checked out`, 'success');
      else showToast(`${name} reset`, 'info');

      const actionTime = new Date().toISOString();
      setStudents((current) => current.map((item) => {
        if (item.student_id !== student.student_id) return item;
        if (action === 'IN') return { ...item, time_in: actionTime, time_out: null };
        if (action === 'OUT') return { ...item, time_out: actionTime };
        return { ...item, time_in: null, time_out: null };
      }));
    } catch {
      showToast('Action failed.', 'error');
    } finally {
      setPendingId(null);
    }
  };

  const handleBulkCheckOut = async () => {
    setBulkPending(true);
    try {
      const inStudents = students.filter((s) => getStudentStatus(s) === 'IN');
      const requests = inStudents.map((student) =>
        fetch(`/api/events/${id}/attendance`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ student_id: student.student_id, action: 'OUT' }),
        })
      );
      const responses = await Promise.all(requests);
      const json = await Promise.all(responses.map((res) => res.json()));
      const failedIndex = json.findIndex((item, index) => !responses[index].ok || !item.success);

      if (failedIndex !== -1) {
        showToast(json[failedIndex].message || 'Bulk check out partially failed.', 'error');
        await loadData();
      } else {
        showToast('Checked out all present students.', 'success');
        const actionTime = new Date().toISOString();
        const checkedOutIds = new Set(inStudents.map((student) => student.student_id));
        setStudents((current) => current.map((student) => (
          checkedOutIds.has(student.student_id)
            ? { ...student, time_out: actionTime }
            : student
        )));
      }
    } catch {
      showToast('Bulk check out failed.', 'error');
    } finally {
      setBulkPending(false);
    }
  };

  const groupNames = useMemo(() => {
    const set = new Set(students.map((s) => s.group_name));
    return Array.from(set).sort();
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (groupFilter !== 'ALL' && s.group_name !== groupFilter) return false;
      if (!q) return true;
      return (
        s.full_name?.toLowerCase().includes(q) ||
        s.nickname?.toLowerCase().includes(q) ||
        s.group_name?.toLowerCase().includes(q)
      );
    });
  }, [students, search, groupFilter]);

  const stats = useMemo(() => {
    const inCount = students.filter((s) => getStudentStatus(s) === 'IN').length;
    const outCount = students.filter((s) => getStudentStatus(s) === 'OUT').length;
    const pending = students.filter((s) => getStudentStatus(s) === 'NOT_YET').length;
    return { total: students.length, inCount, outCount, pending };
  }, [students]);

  return (
    <>
      <div className="page-shell event-attendance-page">
        <div className="container py-4">
          <div className="page-header">
            <Link href="/events" className="small text-muted d-inline-block mb-2">
              &larr; Back to Events
            </Link>
            <h2>{eventName || 'Event'} Attendance</h2>
            <p>
              {new Date().toLocaleDateString(undefined, {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </p>
            <p className={liveUpdateError ? 'small text-warning' : 'small text-muted'} role="status">
              {liveUpdateError ? 'Live updates reconnecting…' : 'Live updates every 2 seconds'}
            </p>
          </div>

          {!loading && hasGroups === false && (
            <div className="card-modern empty-state py-5">
              <p className="mb-3">
                This event doesn&rsquo;t have any groups yet, so there&rsquo;s nothing to take attendance for.
              </p>
              <Link href="/events" className="btn btn-primary btn-sm">
                Go create a group
              </Link>
            </div>
          )}

          {(loading || hasGroups) && (
            <>
              <div className="row g-3 mb-4">
                <div className="col-6 col-lg-3">
                  <div className="stat-card">
                    <div className="stat-value">{stats.total}</div>
                    <div className="stat-label">Total</div>
                  </div>
                </div>
                <div className="col-6 col-lg-3">
                  <div className="stat-card">
                    <div className="stat-value" style={{ color: 'var(--success)' }}>{stats.inCount}</div>
                    <div className="stat-label">Checked In</div>
                  </div>
                </div>
                <div className="col-6 col-lg-3">
                  <div className="stat-card">
                    <div className="stat-value" style={{ color: 'var(--accent-dark)' }}>{stats.outCount}</div>
                    <div className="stat-label">Checked Out</div>
                  </div>
                </div>
                <div className="col-6 col-lg-3">
                  <div className="stat-card">
                    <div className="stat-value text-muted">{stats.pending}</div>
                    <div className="stat-label">Not Yet</div>
                  </div>
                </div>
              </div>

              <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div className="search-box" style={{ minWidth: 260 }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="11" cy="11" r="7" />
                    <path d="M21 21l-3.5-3.5" strokeLinecap="round" />
                  </svg>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Search name or group…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <div className="d-flex align-items-center gap-2">
                  <button
                    className="btn btn-sm btn-outline-secondary"
                    style={{ whiteSpace: 'nowrap' }}
                    onClick={handleBulkCheckOut}
                    disabled={bulkPending || stats.inCount === 0}
                    title="Check out all students who are currently checked in"
                  >
                    {bulkPending ? 'Checking out…' : `Bulk Check Out (${stats.inCount})`}
                  </button>

                  {groupNames.length > 1 && (
                    <select
                      className="form-select"
                      style={{ maxWidth: 220 }}
                      value={groupFilter}
                      onChange={(e) => setGroupFilter(e.target.value)}
                    >
                      <option value="ALL">All groups</option>
                      {groupNames.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div className="table-modern">
                <table className="table event-attendance-table">
                  <thead>
                    <tr>
                      <th>Full Name</th>
                      <th>Nickname</th>
                      <th>Status</th>
                      <th className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading &&
                      Array.from({ length: 6 }).map((_, i) => (
                        <tr key={i}>
                          {Array.from({ length: 4 }).map((__, j) => (
                            <td key={j}>
                              <div className="skeleton-row" />
                            </td>
                          ))}
                        </tr>
                      ))}

                    {!loading && filtered.length === 0 && (
                      <tr>
                        <td colSpan={4}>
                          <div className="empty-state">
                            {search ? 'No students match your search.' : 'No students in this group yet.'}
                          </div>
                        </td>
                      </tr>
                    )}

                    {!loading &&
                      filtered.map((s) => {
                        const status = getStudentStatus(s);
                        return (
                          <tr key={s.student_id} className={status === 'IN' ? 'row-present' : ''}>
                            <td className="fw-semibold">{s.full_name || '\u2014'}</td>
                            <td>{s.nickname || '\u2014'}</td>
                            <td>
                              {status === 'IN' && <span className="status-pill status-in">In</span>}
                              {status === 'OUT' && <span className="status-pill status-out">Out</span>}
                              {status === 'NOT_YET' && <span className="status-pill status-pending">Not yet</span>}
                            </td>
                            <td>
                              <div className="d-flex justify-content-end gap-2">
                                {status === 'NOT_YET' && (
                                  <button
                                    className="btn btn-sm btn-primary"
                                    disabled={pendingId === s.student_id}
                                    onClick={() => handleAction(s, 'IN')}
                                  >
                                    Check In
                                  </button>
                                )}
                                {status === 'IN' && (
                                  <>
                                    <button
                                      className="btn btn-sm btn-outline-secondary"
                                      disabled={pendingId === s.student_id}
                                      onClick={() => handleAction(s, 'OUT')}
                                    >
                                      Check Out
                                    </button>
                                    <button
                                      className="btn btn-sm btn-link text-muted"
                                      disabled={pendingId === s.student_id}
                                      onClick={() => handleAction(s, 'CANCEL')}
                                    >
                                      Undo
                                    </button>
                                  </>
                                )}
                                {status === 'OUT' && (
                                  <button
                                    className="btn btn-sm btn-link text-muted"
                                    disabled={pendingId === s.student_id}
                                    onClick={() => handleAction(s, 'CANCEL')}
                                  >
                                    Reset
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
