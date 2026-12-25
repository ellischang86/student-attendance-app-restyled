'use client';

import { useEffect, useMemo, useState, useCallback, useRef } from 'react';

import { useToast } from '@/components/ToastProvider';
import { compactClassDisplay } from '@/lib/class-display';
import { parseDateDDMMYYYY } from '@/lib/date-input';
import { normalizeFullName } from '@/lib/student-name';

type Student = {
  student_id: number;
  full_name: string | null;
  nickname: string | null;
  birthdate: string | null;
  active_nlk: boolean;
  member_type: 'yes' | 'no';
  class_id: number | null;
  class_name: string | null;
  status: 'NOT_YET' | 'IN' | 'OUT';
  time_in: string | null;
  time_out: string | null;
};

type ClassOption = { class_id: number; class_name: string };

type EditableField = 'nickname' | 'full_name' | 'class_id' | 'birthdate' | 'member_type';

const SCHEDULES = ['10AM', '4PM'] as const;

function getLocalDateInputValue() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function displayName(s: Student) {
  return s.nickname && s.nickname.trim() ? s.nickname : normalizeFullName(s.full_name);
}

export default function AttendancePage() {
  const { showToast } = useToast();

  const [schedule, setSchedule] = useState<(typeof SCHEDULES)[number]>('10AM');
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [liveUpdateError, setLiveUpdateError] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateInputValue());
  const [activeOnly, setActiveOnly] = useState(true);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'NOT_YET' | 'IN' | 'OUT'>('ALL');
  const [memberFilter, setMemberFilter] = useState<'ALL' | 'yes' | 'no'>('ALL');
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(80);
  const attendanceRequestInFlightRef = useRef(false);
  const bulkActionInFlightRef = useRef(false);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  // ----- Quick add -----
  const [quickAdd, setQuickAdd] = useState({ nickname: '', class_id: '', full_name: '', birthdate: '', member_type: 'yes' as 'yes' | 'no' });
  const [addingStudent, setAddingStudent] = useState(false);

  // ----- Inline cell editing -----
  const [editing, setEditing] = useState<{ studentId: number; field: EditableField } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const skipBlurCommitRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const actionsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(event.target as Node)) {
        setActionsMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadStudents = useCallback(async (background = false) => {
    if (attendanceRequestInFlightRef.current) return;
    attendanceRequestInFlightRef.current = true;
    if (!background) setLoading(true);
    try {
      const params = new URLSearchParams({
        schedule,
        date: selectedDate,
        includeInactive: activeOnly ? '0' : '1',
      });
      const res = await fetch(`/api/attendance?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) {
        setStudents(data.students);
        setLiveUpdateError(false);
      } else {
        setLiveUpdateError(true);
        if (!background) showToast(data.message || 'Failed to load attendance.', 'error');
      }
    } catch {
      setLiveUpdateError(true);
      if (!background) showToast('Failed to load attendance.', 'error');
    } finally {
      attendanceRequestInFlightRef.current = false;
      if (!background) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schedule, activeOnly, selectedDate]);

  const loadClasses = useCallback(async () => {
    try {
      const res = await fetch('/api/classes');
      const data = await res.json();
      setClasses(data);
    } catch {
      // class dropdown just stays empty
    }
  }, []);

  // These effects intentionally synchronize remote data and paging with the selected filters.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Trigger the attendance fetch when its inputs change.
    loadStudents();
  }, [loadStudents]);

  useEffect(() => {
    const refresh = () => {
      if (
        document.visibilityState === 'visible' &&
        pendingId === null &&
        editing === null &&
        !addingStudent &&
        !savingEdit &&
        !bulkActionInFlightRef.current
      ) {
        void loadStudents(true);
      }
    };

    const intervalId = window.setInterval(refresh, 2000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loadStudents, pendingId, editing, addingStudent, savingEdit]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Reset pagination when the result set changes.
    setVisibleCount(80);
  }, [search, statusFilter, memberFilter, activeOnly, schedule, selectedDate]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load select options when this page mounts.
    loadClasses();
  }, [loadClasses]);

  // ---------------------------------------------------------------------
  // Attendance actions
  // ---------------------------------------------------------------------
  const handleAction = async (student: Student, action: 'IN' | 'OUT' | 'CANCEL') => {
    setPendingId(student.student_id);
    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: student.student_id, schedule, date: selectedDate, action }),
      });
      const data = await res.json();

      if (!data.success) {
        showToast(data.message || 'Action failed.', 'error');
        return;
      }

      const name = displayName(student);
      if (action === 'IN') {
        showToast(`${name} checked in`, 'success');
        window.setTimeout(() => searchInputRef.current?.focus(), 0);
      } else if (action === 'OUT') showToast(`${name} checked out`, 'success');
      else showToast(`${name} reset`, 'info');

      const actionTime = new Date().toISOString();
      setStudents((current) => current.map((item) => {
        if (item.student_id !== student.student_id) return item;
        if (action === 'IN') return { ...item, status: 'IN', time_in: actionTime, time_out: null };
        if (action === 'OUT') return { ...item, status: 'OUT', time_out: actionTime };
        return { ...item, status: 'NOT_YET', time_in: null, time_out: null };
      }));
    } catch {
      showToast('Action failed.', 'error');
    } finally {
      setPendingId(null);
    }
  };

  // ---------------------------------------------------------------------
  // Bulk actions
  // ---------------------------------------------------------------------
  const handleBulkAction = async (action: 'OUT' | 'CANCEL') => {
    const targets = action === 'OUT'
      ? students.filter((s) => s.status === 'IN')
      : students.filter((s) => s.status === 'IN' || s.status === 'OUT');

    if (targets.length === 0) {
      showToast('No students to update.', 'info');
      return;
    }

    bulkActionInFlightRef.current = true;
    try {
      const responses = await Promise.all(
        targets.map((s) =>
          fetch('/api/attendance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ student_id: s.student_id, schedule, date: selectedDate, action }),
          })
        )
      );
      const results = await Promise.all(responses.map((response) => response.json()));
      const failedIndex = results.findIndex((result, index) => !responses[index].ok || !result.success);
      if (failedIndex !== -1) {
        showToast(results[failedIndex].message || 'Some attendance records could not be updated.', 'error');
        await loadStudents();
        return;
      }

      const actionTime = new Date().toISOString();
      const targetIds = new Set(targets.map((student) => student.student_id));
      setStudents((current) => current.map((student) => {
        if (!targetIds.has(student.student_id)) return student;
        if (action === 'OUT') return { ...student, status: 'OUT', time_out: actionTime };
        return { ...student, status: 'NOT_YET', time_in: null, time_out: null };
      }));
      showToast(
        action === 'OUT'
          ? `${targets.length} student(s) checked out`
          : `${targets.length} student(s) reset`,
        'success'
      );
    } catch {
      showToast('Bulk action failed.', 'error');
    } finally {
      bulkActionInFlightRef.current = false;
      setActionsMenuOpen(false);
    }
  };

  // ---------------------------------------------------------------------
  // Quick add
  // ---------------------------------------------------------------------
  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const birthdateInput = quickAdd.birthdate.trim();
    const birthdate = birthdateInput ? parseDateDDMMYYYY(birthdateInput) : null;
    if (birthdateInput && !birthdate) {
      showToast('Enter a valid birth date as DD/MM/YYYY.', 'error');
      return;
    }

    setAddingStudent(true);
    try {
      const res = await fetch('/api/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nickname: quickAdd.nickname.trim() || null,
          class_id: quickAdd.class_id ? Number(quickAdd.class_id) : null,
          full_name: quickAdd.full_name.trim() || null,
          birthdate,
          member_type: quickAdd.member_type,
        }),
      });
      const data = await res.json();

      if (!data.success) {
        showToast(data.message || 'Could not add student.', 'error');
        return;
      }

      const newStudentName = quickAdd.nickname.trim() || quickAdd.full_name.trim() || 'Student';
      let checkInError: string | null = null;
      if (typeof data.student_id !== 'number' || !data.student) {
        checkInError = 'Could not identify the new student.';
      } else {
        try {
          const checkInRes = await fetch('/api/attendance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              student_id: data.student_id,
              schedule,
              date: selectedDate,
              action: 'IN',
            }),
          });
          const checkInData = await checkInRes.json();
          if (!checkInData.success) {
            checkInError = checkInData.message || 'Please check in manually.';
          }
        } catch {
          checkInError = 'Could not reach attendance service.';
        }
      }

      if (data.student) {
        const checkedInAt = checkInError ? null : new Date().toISOString();
        const addedStudent: Student = {
          ...data.student,
          active_nlk: Boolean(data.student.active_nlk),
          status: checkedInAt ? 'IN' : 'NOT_YET',
          time_in: checkedInAt,
          time_out: null,
        };
        setStudents((current) => [...current, addedStudent].sort((a, b) =>
          displayName(a).localeCompare(displayName(b))
        ));
      }
      setQuickAdd({ nickname: '', class_id: '', full_name: '', birthdate: '', member_type: 'yes' });

      if (checkInError) {
        showToast(`${newStudentName} was added, but check-in failed: ${checkInError}`, 'error');
      } else {
        showToast(`${newStudentName} added and checked in`, 'success');
      }
    } catch {
      showToast('Could not add student.', 'error');
    } finally {
      setAddingStudent(false);
    }
  };

  // ---------------------------------------------------------------------
  // Inline cell editing
  // ---------------------------------------------------------------------
  const startEdit = (student: Student, field: EditableField) => {
    let current = '';
    if (field === 'nickname') current = student.nickname || '';
    else if (field === 'full_name') current = normalizeFullName(student.full_name || '');
    else if (field === 'birthdate') current = student.birthdate ? student.birthdate.slice(0, 10) : '';
    else if (field === 'class_id') current = student.class_id ? String(student.class_id) : '';
    else if (field === 'member_type') current = student.member_type || 'yes';

    setEditing({ studentId: student.student_id, field });
    setEditValue(current);
  };

  const cancelEdit = () => {
    skipBlurCommitRef.current = true;
    setEditing(null);
    setEditValue('');
  };

  const commitEdit = async (studentId: number, field: EditableField, rawValue: string) => {
    if (field === 'full_name' && !rawValue.trim()) {
      showToast('Full name cannot be empty.', 'error');
      setEditing(null);
      return;
    }

    let valueToSend: string | number | null = rawValue;
    if (field === 'class_id') valueToSend = rawValue ? Number(rawValue) : null;
    if (field === 'birthdate') valueToSend = rawValue || null;
    if (field === 'member_type') valueToSend = rawValue || 'yes';

    setSavingEdit(true);
    try {
      const res = await fetch('/api/students', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId, [field]: valueToSend }),
      });
      const data = await res.json();

      if (!data.success) {
        showToast(data.message || 'Could not save change.', 'error');
      } else {
        showToast('Saved', 'success');
        setStudents((current) => current.map((student) => (
          student.student_id === studentId
            ? { ...student, ...data.student }
            : student
        )));
      }
    } catch {
      showToast('Could not save change.', 'error');
    } finally {
      setSavingEdit(false);
      setEditing(null);
    }
  };

  const onBlurCommit = (studentId: number, field: EditableField, value: string) => {
    if (skipBlurCommitRef.current) {
      skipBlurCommitRef.current = false;
      return;
    }
    commitEdit(studentId, field, value);
  };

  // ---------------------------------------------------------------------
  // Derived data
  // ---------------------------------------------------------------------
 const filtered = useMemo(() => {
  const q = search.trim().toLowerCase();
  return students.filter((s) => {
    const matchesSearch =
      !q ||
      s.full_name?.toLowerCase().includes(q) ||
      s.nickname?.toLowerCase().includes(q);

    const matchesStatus = statusFilter === 'ALL' || s.status === statusFilter;
    const matchesMember = memberFilter === 'ALL' || s.member_type === memberFilter;

    return matchesSearch && matchesStatus && matchesMember;
  });
}, [students, search, statusFilter, memberFilter]);

  const visibleStudents = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || filtered.length <= visibleCount) return;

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
  }, [filtered.length, visibleCount]);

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
      memberCount: memberGroup.length,
      nonMemberCount: nonMemberGroup.length,
      members: summarize(memberGroup),
      nonMembers: summarize(nonMemberGroup),
    };
  }, [students]);

  // ---------------------------------------------------------------------
  // Editable cell renderer
  // ---------------------------------------------------------------------
  const renderEditableText = (student: Student, field: 'nickname' | 'full_name', value: string | null) => {
    const isEditing = editing?.studentId === student.student_id && editing.field === field;

    if (isEditing) {
      return (
        <input
          autoFocus
          type="text"
          className="form-control form-control-sm editable-cell-input"
          value={editValue}
          disabled={savingEdit}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={(e) => onBlurCommit(student.student_id, field, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') cancelEdit();
          }}
        />
      );
    }

    return (
      <span
        className="editable-cell"
        title="Double-click to edit"
        onDoubleClick={() => startEdit(student, field)}
      >
        {value || <span className="text-muted">{'\u2014'}</span>}
      </span>
    );
  };

  const renderEditableBirthdate = (student: Student) => {
    const isEditing = editing?.studentId === student.student_id && editing.field === 'birthdate';

    if (isEditing) {
      return (
        <input
          autoFocus
          type="date"
          className="form-control form-control-sm editable-cell-input"
          value={editValue}
          disabled={savingEdit}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={(e) => onBlurCommit(student.student_id, 'birthdate', e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') cancelEdit();
          }}
        />
      );
    }

    const display = student.birthdate
      ? new Date(student.birthdate).toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      : null;

    return (
      <span
        className="editable-cell"
        title="Double-click to edit"
        onDoubleClick={() => startEdit(student, 'birthdate')}
      >
        {display || <span className="text-muted">{'\u2014'}</span>}
      </span>
    );
  };

  const renderEditableClass = (student: Student) => {
    const isEditing = editing?.studentId === student.student_id && editing.field === 'class_id';
    const compactClass = student.class_name ? compactClassDisplay(student.class_name) : null;

    if (isEditing) {
      return (
        <select
          autoFocus
          className="form-select form-select-sm editable-cell-input"
          value={editValue}
          disabled={savingEdit}
          onChange={(e) => {
            setEditValue(e.target.value);
            commitEdit(student.student_id, 'class_id', e.target.value);
          }}
          onBlur={(e) => onBlurCommit(student.student_id, 'class_id', e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') cancelEdit();
          }}
        >
          <option value="">No class</option>
          {classes.map((c) => (
            <option key={c.class_id} value={c.class_id}>
              {c.class_name}
            </option>
          ))}
        </select>
      );
    }

    return (
      <span
        className="editable-cell"
        title="Double-click to edit"
        onDoubleClick={() => startEdit(student, 'class_id')}
      >
        {student.class_name ? (
          <>
            <span className="attendance-class-full">{student.class_name}</span>
            <span className={`attendance-class-compact attendance-class-compact-${compactClass?.theme ?? 'default'}`}>
              <span aria-hidden="true">{compactClass?.label}</span>
              <span className="visually-hidden">{student.class_name}</span>
            </span>
          </>
        ) : (
          <span className="text-muted">{'\u2014'}</span>
        )}
      </span>
    );
  };

  const renderEditableMemberType = (student: Student) => {
    const isEditing = editing?.studentId === student.student_id && editing.field === 'member_type';

    if (isEditing) {
      return (
        <select
          autoFocus
          className="form-select form-select-sm editable-cell-input"
          value={editValue}
          disabled={savingEdit}
          onChange={(e) => {
            setEditValue(e.target.value);
            commitEdit(student.student_id, 'member_type', e.target.value);
          }}
          onBlur={(e) => onBlurCommit(student.student_id, 'member_type', e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') cancelEdit();
          }}
        >
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      );
    }

    return (
      <span
        className="editable-cell"
        title="Double-click to edit"
        onDoubleClick={() => startEdit(student, 'member_type')}
      >
        {student.member_type === 'yes' ? 'Yes' : 'No'}
      </span>
    );
  };

  return (
    <>
      <div className="page-shell attendance-page">
        <div className="container pt-2 pb-4">

          {/* Page title */}
          {/* <div className="page-header">
            <h2>Attendance</h2>
          </div> */}
          <div className="small text-end text-muted pb-1" role="status">
            {liveUpdateError ? 'Live updates reconnecting…' : 'Live updates every 2 seconds'}
          </div>

          {/* Quick add row */}
          <div className="attendance-sticky-area" style={{ position: 'sticky', top: 0, zIndex: 30, background: 'var(--bs-body-bg, #fff)' }}>
            <details className="card-modern mb-2 attendance-quick-add">
              <summary className="attendance-quick-add-summary">Quick add student</summary>
              <form onSubmit={handleQuickAdd} className="p-3 pt-0">
                <div className="row g-2 align-items-end">
                  <div className="col-6">
                    <label className="form-label small text-muted mb-1">Nickname</label>
                    <input
                      className="form-control form-control-sm"
                      placeholder="Nickname"
                      value={quickAdd.nickname}
                      onChange={(e) => setQuickAdd({ ...quickAdd, nickname: e.target.value })}
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label small text-muted mb-1">Full Name</label>
                    <input
                      className="form-control form-control-sm"
                      placeholder="Full name (optional)"
                      value={quickAdd.full_name}
                      onChange={(e) => setQuickAdd({ ...quickAdd, full_name: e.target.value })}
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label small text-muted mb-1">Class</label>
                    <select
                      className="form-select form-select-sm"
                      value={quickAdd.class_id}
                      onChange={(e) => setQuickAdd({ ...quickAdd, class_id: e.target.value })}
                    >
                      <option value="">No class</option>
                      {classes.map((c) => (
                        <option key={c.class_id} value={c.class_id}>
                          {c.class_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="form-label small text-muted mb-1">Member Type</label>
                    <select
                      className="form-select form-select-sm"
                      value={quickAdd.member_type}
                      onChange={(e) => setQuickAdd({ ...quickAdd, member_type: e.target.value as 'yes' | 'no' })}
                    >
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="form-label small text-muted mb-1">Birth Date</label>
                    <input
                      type="text"
                      autoComplete="bday"
                      placeholder="DD/MM/YYYY"
                      className="form-control form-control-sm"
                      value={quickAdd.birthdate}
                      onChange={(e) => setQuickAdd({ ...quickAdd, birthdate: e.target.value })}
                    />
                  </div>
                  <div className="col-6">
                    <button className="btn btn-sm btn-primary w-100" disabled={addingStudent}>
                      {addingStudent ? '…' : 'Add'}
                    </button>
                  </div>
                </div>
              </form>
            </details>

            <details className="card-modern mb-2 attendance-summary">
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

            <details className="card-modern mb-2 attendance-filters">
              <summary className="attendance-filters-toggle">Filters</summary>
              <div className="attendance-filter-controls">
                <input
                  id="attendanceDate"
                  type="date"
                  aria-label="Attendance date"
                  className="form-control form-control-sm attendance-date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value || getLocalDateInputValue())}
                />
                <select
                  className="form-select form-select-sm attendance-filter"
                  aria-label="Schedule"
                  value={schedule}
                  onChange={(e) => setSchedule(e.target.value as typeof schedule)}
                >
                  {SCHEDULES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <select
                  className="form-select form-select-sm attendance-filter"
                  aria-label="Status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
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
                  onChange={(e) => setMemberFilter(e.target.value as typeof memberFilter)}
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
                    onChange={(e) => setActiveOnly(e.target.checked)}
                  />
                  <label className="form-check-label small text-muted" htmlFor="activeOnly">
                    Active only
                  </label>
                </div>
              </div>
            </details>

            {/* Toolbar */}
            <div
              className="card-modern px-3 py-2 mb-0 d-flex attendance-toolbar"
              data-attendance-toolbar
              style={{ position: 'sticky', top: 0, zIndex: 31, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderBottom: 'none', gap: '8px', width: '100%' }}
            >
              <div className="search-box attendance-search" style={{ maxWidth: 360, width: '100%' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M21 21l-3.5-3.5" strokeLinecap="round" />
                </svg>
                <input
                  ref={searchInputRef}
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Search nickname or full name…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Table — flush against toolbar (shared border) */}
          <div className="table-modern" style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}>
            <div className="table-responsive-scroll">
              <table className="table attendance-table">
                <thead>
                  <tr>
                    <th>Nickname</th>
                    <th>Full Name</th>
                    <th>Class</th>
                    <th>Member</th>
                    <th>Birth Date</th>
                    <th style={{ minWidth: 140, width: 140 }}>Status</th>
                    <th className="text-end" style={{ width: 110, minWidth: 110 }}>
                      <div className="dropdown d-inline-block position-relative" ref={actionsMenuRef}>
                        <button
                          type="button"
                          className="btn btn-link p-0 text-muted small fw-semibold"
                          style={{ cursor: 'pointer', userSelect: 'none' }}
                          onClick={() => setActionsMenuOpen((open) => !open)}
                          aria-expanded={actionsMenuOpen}
                        >
                          Actions
                        </button>
                        {actionsMenuOpen && (
                          <ul className="dropdown-menu dropdown-menu-end shadow-sm show" style={{ display: 'block', position: 'absolute', right: 0, top: 'calc(100% + 4px)' }}>
                            <li>
                              <button
                                type="button"
                                className="dropdown-item small"
                                onClick={() => handleBulkAction('OUT')}
                              >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="me-2">
                                  <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
                                  <circle cx="12" cy="12" r="9" />
                                </svg>
                                Bulk Check Out
                              </button>
                            </li>
                            <li>
                              <button
                                type="button"
                                className="dropdown-item small"
                                onClick={() => handleBulkAction('CANCEL')}
                              >
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="me-2">
                                  <path d="M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0" strokeLinecap="round" />
                                  <path d="M9 9l6 6M15 9l-6 6" strokeLinecap="round" />
                                </svg>
                                Bulk Reset
                              </button>
                            </li>
                          </ul>
                        )}
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {loading &&
                    Array.from({ length: 6 }).map((_, i) => (
                      <tr key={i}>
                        {Array.from({ length: 7 }).map((__, j) => (
                          <td key={j}>
                            <div className="skeleton-row" />
                          </td>
                        ))}
                      </tr>
                    ))}

                  {!loading && filtered.length === 0 && (
                    <tr>
                      <td colSpan={7}>
                        <div className="empty-state">
                          {search ? 'No students match your search.' : 'No students found.'}
                        </div>
                      </td>
                    </tr>
                  )}

                  {!loading &&
                    visibleStudents.map((s) => (
                      <tr key={s.student_id} className={s.status === 'IN' ? 'row-present' : ''}>
                        <td className="fw-semibold" data-label="Nickname">
                          {renderEditableText(s, 'nickname', s.nickname)}
                          {!s.active_nlk && (
                            <span className="badge bg-secondary-subtle text-secondary ms-2 fw-normal">
                              inactive
                            </span>
                          )}
                          <details className="mobile-student-details">
                            <summary>Details</summary>
                          </details>
                        </td>
                        <td data-label="Full name">{renderEditableText(s, 'full_name', normalizeFullName(s.full_name))}</td>
                        <td data-label="Class">{renderEditableClass(s)}</td>
                        <td data-label="Member">{renderEditableMemberType(s)}</td>
                        <td data-label="Birth date">{renderEditableBirthdate(s)}</td>
                        <td data-label="Status">
                          {s.status === 'IN' && <span className="status-pill status-in">In</span>}
                          {s.status === 'OUT' && <span className="status-pill status-out">Out</span>}
                          {s.status === 'NOT_YET' && <span className="status-pill status-pending">Not yet</span>}
                        </td>
                        <td className="text-end" data-label="Actions" style={{ width: 110, minWidth: 110 }}>
                          <div className="d-flex justify-content-end gap-0 align-items-center" style={{ whiteSpace: 'nowrap' }}>
                            {s.status === 'NOT_YET' && (
                              <button
                                className="btn btn-sm btn-primary"
                                disabled={pendingId === s.student_id}
                                onClick={() => handleAction(s, 'IN')}
                              >
                                IN
                              </button>
                            )}
                            {s.status === 'IN' && (
                              <>
                                <button
                                  className="btn btn-sm btn-outline-secondary"
                                  disabled={pendingId === s.student_id}
                                  onClick={() => handleAction(s, 'OUT')}
                                >
                                  OUT
                                </button>
                                <button
                                  className="btn btn-sm btn-link text-muted p-1"
                                  disabled={pendingId === s.student_id}
                                  onClick={() => handleAction(s, 'CANCEL')}
                                  title="Reset attendance"
                                  aria-label="Reset attendance"
                                  style={{ lineHeight: 1 }}
                                >
                                  ↺
                                </button>
                              </>
                            )}
                            {s.status === 'OUT' && (
                              <button
                                className="btn btn-sm btn-link text-muted p-1"
                                disabled={pendingId === s.student_id}
                                onClick={() => handleAction(s, 'CANCEL')}
                                title="Reset attendance"
                                aria-label="Reset attendance"
                                style={{ lineHeight: 1 }}
                              >
                                ↺
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
          {filtered.length > visibleStudents.length && (
            <div ref={loadMoreRef} aria-hidden="true" style={{ height: 1 }} />
          )}

        </div>
      </div>
    </>
  );
}
