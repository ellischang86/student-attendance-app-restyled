'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { useToast } from '@/components/ToastProvider';
import { compactClassDisplay } from '@/lib/class-display';

type Student = {
  student_id: number;
  full_name: string | null;
  nickname: string | null;
  birthdate: string | null;
  address: string | null;
  active_nlk: boolean | number | string;
  member_type: 'yes' | 'no';
  class_id?: number | null;
  class_name?: string | null;
};

type StudentForm = {
  full_name: string;
  nickname: string;
  birthdate: string;
  address: string;
  active_nlk: boolean;
  member_type: 'yes' | 'no';
  class_id: number | null;
};

type MemberFilter = 'ALL' | 'yes' | 'no';
type ActiveFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';
type ClassOption = { class_id: number; class_name: string };
type EditableField = 'nickname' | 'full_name' | 'class_id' | 'birthdate' | 'address' | 'member_type' | 'active_nlk';

function sortStudents(students: Student[]) {
  return [...students].sort((a, b) =>
    (a.nickname?.trim() || a.full_name || '').localeCompare(b.nickname?.trim() || b.full_name || '')
  );
}

export default function StudentsPage() {
  const { showToast } = useToast();
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [search, setSearch] = useState('');
  const [memberFilter, setMemberFilter] = useState<MemberFilter>('ALL');
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>('ALL');
  const [form, setForm] = useState<StudentForm>({
    full_name: '',
    nickname: '',
    birthdate: '',
    address: '',
    active_nlk: true,
    member_type: 'yes',
    class_id: null,
  });
  const [addingStudent, setAddingStudent] = useState(false);
  const [editing, setEditing] = useState<{ studentId: number; field: EditableField } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const skipBlurCommitRef = useRef(false);
  const [expandedStudents, setExpandedStudents] = useState<number[]>([]);
  const [importingCsv, setImportingCsv] = useState(false);
  const [csvFileName, setCsvFileName] = useState('');
  const [visibleCount, setVisibleCount] = useState(80);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const fetchStudents = async () => {
    const res = await fetch('/api/students');
    const data = await res.json();
    setStudents(data);
  };

  const fetchClasses = async () => {
    try {
      const res = await fetch('/api/classes');
      const data = await res.json();
      setClasses(data);
    } catch {
      setClasses([]);
    }
  };

  useEffect(() => {
    fetchStudents();
    fetchClasses();
  }, []);

  useEffect(() => {
    setVisibleCount(80);
  }, [search, memberFilter, activeFilter]);

  const resetForm = () => {
    setForm({
      full_name: '',
      nickname: '',
      birthdate: '',
      address: '',
      active_nlk: true,
      member_type: 'yes',
      class_id: null,
    });
  };

  const toggleStudentDetails = (studentId: number) => {
    setExpandedStudents((current) =>
      current.includes(studentId)
        ? current.filter((id) => id !== studentId)
        : [...current, studentId]
    );
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAddingStudent(true);

    const payload = {
      full_name: form.full_name.trim() || null,
      nickname: form.nickname.trim() || null,
      birthdate: form.birthdate || null,
      address: form.address.trim() || null,
      active_nlk: form.active_nlk ? 1 : 0,
      member_type: form.member_type,
      class_id: form.class_id ? Number(form.class_id) : null,
    };

    try {
      const res = await fetch('/api/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!data.success) {
        showToast(data.message || 'Could not save student.', 'error');
        return;
      }
      if (!data.student || typeof data.student.student_id !== 'number') {
        throw new Error('Student was saved but could not be added to the list.');
      }

      showToast('Student added', 'success');
      resetForm();
      setStudents((current) => sortStudents([...current, data.student]));
    } catch {
      showToast('Could not save student.', 'error');
    } finally {
      setAddingStudent(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const response = await fetch('/api/students', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: id }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Could not delete student.');
      }
      setStudents((current) => current.filter((student) => student.student_id !== id));
    } catch (deleteError) {
      showToast(deleteError instanceof Error ? deleteError.message : 'Could not delete student.', 'error');
    }
  };

  const handleCsvImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setCsvFileName(file.name);
    setImportingCsv(true);

    try {
      const text = await file.text();
      const res = await fetch('/api/students/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvText: text }),
      });
      const data = await res.json();

      if (!data.success) {
        showToast(data.message || 'Could not import students.', 'error');
        return;
      }

      showToast(data.message || 'Students imported', 'success');
      await fetchStudents();
    } catch {
      showToast('Could not import students.', 'error');
    } finally {
      setImportingCsv(false);
      event.target.value = '';
    }
  };

  const isStudentActive = (student: Student) => {
    if (typeof student.active_nlk === 'boolean') return student.active_nlk;
    if (typeof student.active_nlk === 'number') return student.active_nlk === 1;
    if (typeof student.active_nlk === 'string') {
      const normalized = student.active_nlk.trim().toLowerCase();
      return normalized === '1' || normalized === 'true';
    }
    return Boolean(student.active_nlk);
  };

  const filteredStudents = students.filter((student) => {
    const keyword = search.toLowerCase();
    const matchesSearch =
      student.nickname?.toLowerCase().includes(keyword) ||
      student.full_name?.toLowerCase().includes(keyword);
    const matchesMember = memberFilter === 'ALL' || student.member_type === memberFilter;
    const matchesActive =
      activeFilter === 'ALL' ||
      (activeFilter === 'ACTIVE' ? isStudentActive(student) : !isStudentActive(student));

    return matchesSearch && matchesMember && matchesActive;
  });

  const visibleStudents = useMemo(() => filteredStudents.slice(0, visibleCount), [filteredStudents, visibleCount]);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || filteredStudents.length <= visibleCount) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisibleCount((count) => Math.min(count + 80, filteredStudents.length));
        }
      },
      { rootMargin: '200px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [filteredStudents.length, visibleCount]);

  const summary = {
    members: students.filter((student) => student.member_type === 'yes').length,
    nonMembers: students.filter((student) => student.member_type === 'no').length,
    active: students.filter((student) => isStudentActive(student)).length,
    nonActive: students.filter((student) => !isStudentActive(student)).length,
  };

  const formatBirthdate = (value: string | null | undefined) => {
    if (!value) return '—';

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const startEdit = (student: Student, field: EditableField) => {
    let value = '';
    if (field === 'nickname') value = student.nickname || '';
    else if (field === 'full_name') value = student.full_name || '';
    else if (field === 'class_id') value = student.class_id ? String(student.class_id) : '';
    else if (field === 'birthdate') value = student.birthdate?.slice(0, 10) || '';
    else if (field === 'address') value = student.address || '';
    else if (field === 'member_type') value = student.member_type || 'yes';
    else if (field === 'active_nlk') value = isStudentActive(student) ? 'true' : 'false';

    setEditing({ studentId: student.student_id, field });
    setEditValue(value);
  };

  const cancelEdit = () => {
    skipBlurCommitRef.current = true;
    setEditing(null);
    setEditValue('');
  };

  const cancelSelectEdit = () => {
    setEditing(null);
    setEditValue('');
  };

  const commitEdit = async (studentId: number, field: EditableField, rawValue: string) => {
    if (field === 'full_name' && !rawValue.trim()) {
      showToast('Full name cannot be empty.', 'error');
      setEditing(null);
      return;
    }

    let valueToSend: string | number | boolean | null = rawValue;
    if (field === 'class_id') valueToSend = rawValue ? Number(rawValue) : null;
    if (field === 'birthdate' || field === 'address') valueToSend = rawValue || null;
    if (field === 'active_nlk') valueToSend = rawValue === 'true';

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
        if (!data.student || data.student.student_id !== studentId) {
          throw new Error('Student was updated but could not be refreshed.');
        }
        showToast('Saved', 'success');
        setStudents((current) => sortStudents(current.map((student) => (
          student.student_id === studentId ? data.student : student
        ))));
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

  const renderEditableText = (
    student: Student,
    field: 'nickname' | 'full_name' | 'address',
    value: string | null
  ) => {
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
      <span className="editable-cell" title="Double-click to edit" onDoubleClick={() => startEdit(student, field)}>
        {value || <span className="text-muted">—</span>}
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

    return (
      <span
        className="editable-cell"
        title="Double-click to edit"
        onDoubleClick={() => startEdit(student, 'birthdate')}
      >
        {formatBirthdate(student.birthdate)}
      </span>
    );
  };

  const renderEditableSelect = (
    student: Student,
    field: 'class_id' | 'member_type' | 'active_nlk'
  ) => {
    const isEditing = editing?.studentId === student.student_id && editing.field === field;
    if (!isEditing) {
      let value = '';
      if (field === 'class_id') value = student.class_name || '—';
      else if (field === 'member_type') value = student.member_type === 'yes' ? 'Member' : 'Non-member';
      else value = isStudentActive(student) ? 'Active' : 'Inactive';
      const compactClass = student.class_name ? compactClassDisplay(student.class_name) : null;

      return (
        <span className="editable-cell" title="Double-click to edit" onDoubleClick={() => startEdit(student, field)}>
          {field === 'active_nlk' ? (
            <span className={`status-pill ${isStudentActive(student) ? 'status-in' : 'status-pending'}`}>
              {value}
            </span>
          ) : field === 'class_id' && student.class_name ? (
            <>
              <span className="attendance-class-full">{student.class_name}</span>
              <span className={`attendance-class-compact attendance-class-compact-${compactClass?.theme ?? 'default'}`}>
                <span aria-hidden="true">{compactClass?.label}</span>
                <span className="visually-hidden">{student.class_name}</span>
              </span>
            </>
          ) : (
            value
          )}
        </span>
      );
    }

    return (
      <select
        autoFocus
        className="form-select form-select-sm editable-cell-input"
        value={editValue}
        disabled={savingEdit}
        onChange={(e) => {
          setEditValue(e.target.value);
          commitEdit(student.student_id, field, e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') cancelSelectEdit();
        }}
      >
        {field === 'class_id' ? (
          <>
            <option value="">No class</option>
            {classes.map((item) => (
              <option key={item.class_id} value={item.class_id}>
                {item.class_name}
              </option>
            ))}
          </>
        ) : field === 'member_type' ? (
          <>
            <option value="yes">Member</option>
            <option value="no">Non-member</option>
          </>
        ) : (
          <>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </>
        )}
      </select>
    );
  };

  return (
    <div className="page-shell students-page">
      <div className="container pt-2 pb-4">
        <details className="student-add-section card-modern mb-2">
          <summary className="student-section-summary">Quick add student</summary>
          <form onSubmit={handleSubmit} className="p-3 pt-0">
            <div className="row g-2 align-items-end">
              <div className="col-6 col-md-2">
                <label className="form-label small text-muted mb-1">Nickname</label>
                <input
                  className="form-control form-control-sm"
                  placeholder="Nickname"
                  value={form.nickname}
                  onChange={(e) => setForm({ ...form, nickname: e.target.value })}
                />
              </div>
              <div className="col-6 col-md-3">
                <label className="form-label small text-muted mb-1">Full Name</label>
                <input
                  className="form-control form-control-sm"
                  placeholder="Full name (optional)"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>
              <div className="col-6 col-md-2">
                <label className="form-label small text-muted mb-1">Class</label>
                <select
                  className="form-select form-select-sm"
                  value={form.class_id ?? ''}
                  onChange={(e) => setForm({ ...form, class_id: e.target.value ? Number(e.target.value) : null })}
                >
                  <option value="">No class</option>
                  {classes.map((c) => (
                    <option key={c.class_id} value={c.class_id}>
                      {c.class_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-6 col-md-2">
                <label className="form-label small text-muted mb-1">Member Type</label>
                <select
                  className="form-select form-select-sm"
                  value={form.member_type}
                  onChange={(e) => setForm({ ...form, member_type: e.target.value as 'yes' | 'no' })}
                >
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </div>
              <div className="col-5 col-md-2">
                <label className="form-label small text-muted mb-1">Birth Date</label>
                <input
                  type="date"
                  className="form-control form-control-sm"
                  value={form.birthdate}
                  onChange={(e) => setForm({ ...form, birthdate: e.target.value })}
                />
              </div>
              <div className="col-7 col-md-1 d-flex flex-column gap-2">
                <button className="btn btn-sm btn-primary w-100" disabled={addingStudent}>
                  {addingStudent ? '…' : 'Add'}
                </button>
              </div>
            </div>
          </form>
        </details>

        <details className="student-summary-section card-modern mb-2">
          <summary className="student-section-summary">Student summary &amp; CSV import</summary>
          <div className="student-summary-content">
            <div className="student-summary-stats">
              <span>Members: <strong>{summary.members}</strong></span>
              <span>Non-members: <strong>{summary.nonMembers}</strong></span>
              <span>Active: <strong>{summary.active}</strong></span>
              <span>Non-active: <strong>{summary.nonActive}</strong></span>
            </div>
            <div className="d-flex align-items-center flex-wrap gap-2">
              <label className="btn btn-sm btn-outline-primary mb-0" htmlFor="csv-import-input">
                {importingCsv ? 'Importing…' : 'Import CSV'}
              </label>
              <input id="csv-import-input" type="file" accept=".csv,text/csv" className="d-none" onChange={handleCsvImport} />
              {csvFileName ? <span className="small text-muted">{csvFileName}</span> : null}
            </div>
            <div className="small text-muted">
              CSV format: <strong>full_name, nickname, birthdate, address, member_type, active_nlk, class_name</strong>
            </div>
          </div>
        </details>

        <details className="student-filters-section card-modern mb-2">
          <summary className="student-section-summary">Filters</summary>
          <div className="student-filter-controls">
            <select
              className="form-select form-select-sm"
              value={activeFilter}
              onChange={(e) => setActiveFilter(e.target.value as ActiveFilter)}
            >
              <option value="ALL">Active: All</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
            <select
              className="form-select form-select-sm"
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value as MemberFilter)}
            >
              <option value="ALL">Member: All</option>
              <option value="yes">Members only</option>
              <option value="no">Non-members only</option>
            </select>
          </div>
        </details>

        <div className="student-mobile-list-section">
          <div className="student-search-toolbar card-modern px-3 py-2 mb-0">
            <div className="search-box">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="M21 21l-3.5-3.5" strokeLinecap="round" />
              </svg>
              <input
                type="text"
                className="form-control form-control-sm"
                placeholder="Search nickname or full name…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="student-mobile-list">
            {filteredStudents.length === 0 ? (
              <div className="empty-state card-modern">No students found.</div>
            ) : (
              visibleStudents.map((student) => (
                <article className="student-mobile-card card-modern" key={student.student_id}>
                  <div className="student-mobile-heading">
                    <strong>
                      {renderEditableText(student, 'nickname', student.nickname)}
                    </strong>
                    {renderEditableSelect(student, 'class_id')}
                  </div>
                  <details className="student-mobile-details" open={expandedStudents.includes(student.student_id)}>
                    <summary
                      onClick={(event) => {
                        event.preventDefault();
                        toggleStudentDetails(student.student_id);
                      }}
                    >
                      Details
                    </summary>
                    <table className="student-mobile-details-table">
                      <tbody>
                        <tr>
                          <th scope="row">Full name</th>
                          <td>{renderEditableText(student, 'full_name', student.full_name)}</td>
                        </tr>
                        <tr>
                          <th scope="row">Member</th>
                          <td>{renderEditableSelect(student, 'member_type')}</td>
                        </tr>
                        <tr>
                          <th scope="row">Birth date</th>
                          <td>{renderEditableBirthdate(student)}</td>
                        </tr>
                        <tr>
                          <th scope="row">Address</th>
                          <td>{renderEditableText(student, 'address', student.address)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </details>
                  <div className="student-mobile-actions">
                    {renderEditableSelect(student, 'active_nlk')}
                    <button
                      className="btn btn-sm btn-danger"
                      onClick={() => handleDelete(student.student_id)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>

        <div className="student-desktop-table table-responsive-scroll">
          <table className="table table-bordered align-middle">
            <thead>
              <tr>
                <th>Nickname</th>
                <th>Full Name</th>
                <th>Class</th>
                <th>Birthdate</th>
                <th>Address</th>
                <th>Membership</th>
                <th>Status</th>
                <th style={{ width: '150px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-4">
                    No students found.
                  </td>
                </tr>
              ) : (
                visibleStudents.map((student) => (
                  <tr key={student.student_id}>
                    <td>{renderEditableText(student, 'nickname', student.nickname)}</td>
                    <td>{renderEditableText(student, 'full_name', student.full_name)}</td>
                    <td>{renderEditableSelect(student, 'class_id')}</td>
                    <td>{renderEditableBirthdate(student)}</td>
                    <td>{renderEditableText(student, 'address', student.address)}</td>
                    <td>{renderEditableSelect(student, 'member_type')}</td>
                    <td>{renderEditableSelect(student, 'active_nlk')}</td>
                    <td>
                      <button className="btn btn-sm btn-danger" onClick={() => handleDelete(student.student_id)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {filteredStudents.length > visibleStudents.length && (
          <div ref={loadMoreRef} aria-hidden="true" style={{ height: 1 }} />
        )}
      </div>
    </div>
  );
}
