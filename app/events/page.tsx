'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';

import { useToast } from '@/components/ToastProvider';

type EventRow = {
  event_id: number;
  event_name: string;
  event_description: string | null;
  event_date: string;
  group_count: number;
};

type GroupRow = {
  group_id: number;
  event_id: number;
  group_name: string;
  group_leaders: string | null;
  member_count: number;
};

type Member = {
  student_id: number;
  full_name: string;
  nickname: string | null;
};

function studentLabel(s: { full_name: string; nickname: string | null }) {
  return s.nickname && s.nickname.trim() ? `${s.nickname} (${s.full_name})` : s.full_name;
}

export default function EventsPage() {
  const { showToast } = useToast();

  const [events, setEvents] = useState<EventRow[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [allStudents, setAllStudents] = useState<Member[]>([]);

  const [showEventForm, setShowEventForm] = useState(false);
  const [eventForm, setEventForm] = useState({ event_name: '', event_description: '', event_date: '' });
  const [editingEventId, setEditingEventId] = useState<number | null>(null);
  const [savingEvent, setSavingEvent] = useState(false);

  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [membersByGroup, setMembersByGroup] = useState<Record<number, Member[]>>({});

  const [groupForm, setGroupForm] = useState({ group_name: '', group_leaders: '' });
  const [addingGroup, setAddingGroup] = useState(false);

  const [searchByGroup, setSearchByGroup] = useState<Record<number, string>>({});

  // ---------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------
  const loadEvents = useCallback(async () => {
    setLoadingEvents(true);
    try {
      const res = await fetch('/api/events');
      const data = await res.json();
      setEvents(data);
    } catch {
      showToast('Failed to load events.', 'error');
    } finally {
      setLoadingEvents(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadStudents = useCallback(async () => {
    try {
      const res = await fetch('/api/students');
      const data = await res.json();
      setAllStudents(data);
    } catch {
      // students search just won't populate
    }
  }, []);

  const loadGroups = useCallback(
    async (eventId: number) => {
      setLoadingGroups(true);
      try {
        const res = await fetch(`/api/events/${eventId}/groups`);
        const data: GroupRow[] = await res.json();
        setGroups(data);

        const entries = await Promise.all(
          data.map(async (g) => {
            const r = await fetch(`/api/groups/${g.group_id}/members`);
            const m = await r.json();
            return [g.group_id, m] as const;
          })
        );
        setMembersByGroup(Object.fromEntries(entries));
      } catch {
        showToast('Failed to load groups.', 'error');
      } finally {
        setLoadingGroups(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    loadEvents();
    loadStudents();
  }, [loadEvents, loadStudents]);

  // ---------------------------------------------------------------------
  // Event CRUD
  // ---------------------------------------------------------------------
  const openNewEventForm = () => {
    setEventForm({ event_name: '', event_description: '', event_date: '' });
    setEditingEventId(null);
    setShowEventForm(true);
  };

  const openEditEventForm = (event: EventRow) => {
    setEventForm({
      event_name: event.event_name,
      event_description: event.event_description || '',
      event_date: event.event_date?.slice(0, 10) || '',
    });
    setEditingEventId(event.event_id);
    setShowEventForm(true);
  };

  const submitEventForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventForm.event_name.trim() || !eventForm.event_date) {
      showToast('Event name and date are required.', 'error');
      return;
    }

    setSavingEvent(true);
    try {
      const res = await fetch(editingEventId ? `/api/events/${editingEventId}` : '/api/events', {
        method: editingEventId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(eventForm),
      });
      const data = await res.json();

      if (!data.success) {
        showToast(data.message || 'Could not save event.', 'error');
        return;
      }

      showToast(editingEventId ? 'Event updated' : 'Event created', 'success');
      setShowEventForm(false);
      setEditingEventId(null);
      await loadEvents();
    } catch {
      showToast('Could not save event.', 'error');
    } finally {
      setSavingEvent(false);
    }
  };

  const deleteEvent = async (id: number) => {
    if (!confirm('Delete this event? Its groups and attendance records will also be deleted.')) return;

    try {
      const res = await fetch(`/api/events/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!data.success) {
        showToast(data.message || 'Could not delete event.', 'error');
        return;
      }
      showToast('Event deleted', 'success');
      if (selectedEventId === id) {
        setSelectedEventId(null);
        setGroups([]);
        setMembersByGroup({});
      }
      await loadEvents();
    } catch {
      showToast('Could not delete event.', 'error');
    }
  };

  // ---------------------------------------------------------------------
  // Select event
  // ---------------------------------------------------------------------
  const selectEvent = (id: number) => {
    setSelectedEventId(id);
    setGroupForm({ group_name: '', group_leaders: '' });
    loadGroups(id);
  };

  const closeEventPanel = () => {
    setSelectedEventId(null);
    setGroups([]);
    setMembersByGroup({});
  };

  // ---------------------------------------------------------------------
  // Groups
  // ---------------------------------------------------------------------
  const submitGroupForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) return;
    if (!groupForm.group_name.trim()) {
      showToast('Group name is required.', 'error');
      return;
    }

    setAddingGroup(true);
    try {
      const res = await fetch(`/api/events/${selectedEventId}/groups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(groupForm),
      });
      const data = await res.json();
      if (!data.success) {
        showToast(data.message || 'Could not add group.', 'error');
        return;
      }
      showToast('Group added', 'success');
      setGroupForm({ group_name: '', group_leaders: '' });
      await loadGroups(selectedEventId);
      await loadEvents();
    } catch {
      showToast('Could not add group.', 'error');
    } finally {
      setAddingGroup(false);
    }
  };

  const deleteGroup = async (groupId: number) => {
    if (!selectedEventId) return;
    if (!confirm('Delete this group? Its members will be unassigned.')) return;

    try {
      const res = await fetch(`/api/events/${selectedEventId}/groups`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ group_id: groupId }),
      });
      const data = await res.json();
      if (!data.success) {
        showToast(data.message || 'Could not delete group.', 'error');
        return;
      }
      showToast('Group deleted', 'success');
      await loadGroups(selectedEventId);
      await loadEvents();
    } catch {
      showToast('Could not delete group.', 'error');
    }
  };

  // ---------------------------------------------------------------------
  // Members
  // ---------------------------------------------------------------------
  // A student can only belong to one group per event (enforced by the
  // table's primary key), so we surface which group each student is
  // currently in, anywhere in this event.
  const currentGroupByStudent = useMemo(() => {
    const map: Record<number, string> = {};
    for (const g of groups) {
      for (const m of membersByGroup[g.group_id] || []) {
        map[m.student_id] = g.group_name;
      }
    }
    return map;
  }, [groups, membersByGroup]);

  const getSuggestions = (groupId: number) => {
    const q = (searchByGroup[groupId] || '').trim().toLowerCase();
    if (!q) return [];
    const memberIds = (membersByGroup[groupId] || []).map((m) => m.student_id);
    return allStudents
      .filter((s) => {
        if (memberIds.includes(s.student_id)) return false;
        return (
          s.full_name?.toLowerCase().includes(q) || s.nickname?.toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  };

  const addMember = async (groupId: number, studentId: number) => {
    try {
      const res = await fetch(`/api/groups/${groupId}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ group_id: groupId, student_id: studentId }),
      });
      const data = await res.json();
      if (!data.success) {
        showToast(data.message || 'Could not add member.', 'error');
        return;
      }
      showToast('Member assigned', 'success');
      setSearchByGroup((prev) => ({ ...prev, [groupId]: '' }));
      if (selectedEventId) await loadGroups(selectedEventId);
    } catch {
      showToast('Could not add member.', 'error');
    }
  };

  const removeMember = async (groupId: number, studentId: number) => {
    try {
      const res = await fetch(`/api/groups/${groupId}/members`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ group_id: groupId, student_id: studentId }),
      });
      const data = await res.json();
      if (!data.success) {
        showToast(data.message || 'Could not remove member.', 'error');
        return;
      }
      showToast('Member removed', 'info');
      if (selectedEventId) await loadGroups(selectedEventId);
    } catch {
      showToast('Could not remove member.', 'error');
    }
  };

  const selectedEvent = events.find((e) => e.event_id === selectedEventId) || null;

  // ---------------------------------------------------------------------
  // UI
  // ---------------------------------------------------------------------
  return (
    <>
      <div className="page-shell events-page">
        <div className="container py-4">
          <div className="page-header d-flex flex-wrap justify-content-between align-items-end gap-3">
            <div>
              <h2>Events</h2>
              <p>Create events, build groups, and assign students.</p>
            </div>
            <button className="btn btn-primary" onClick={openNewEventForm}>
              + New Event
            </button>
          </div>

          {showEventForm && (
            <div className="card-modern p-3 p-md-4 mb-4">
              <h5 className="mb-3">{editingEventId ? 'Edit Event' : 'New Event'}</h5>
              <form onSubmit={submitEventForm}>
                <div className="row g-3">
                  <div className="col-md-6">
                    <label className="form-label small text-muted">Event name</label>
                    <input
                      className="form-control"
                      value={eventForm.event_name}
                      onChange={(e) => setEventForm({ ...eventForm, event_name: e.target.value })}
                      placeholder="e.g. Vacation Bible School"
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small text-muted">Date</label>
                    <input
                      type="date"
                      className="form-control"
                      value={eventForm.event_date}
                      onChange={(e) => setEventForm({ ...eventForm, event_date: e.target.value })}
                    />
                  </div>
                  <div className="col-12">
                    <label className="form-label small text-muted">Description (optional)</label>
                    <textarea
                      className="form-control"
                      rows={2}
                      value={eventForm.event_description}
                      onChange={(e) => setEventForm({ ...eventForm, event_description: e.target.value })}
                    />
                  </div>
                </div>
                <div className="d-flex gap-2 mt-3">
                  <button className="btn btn-primary" disabled={savingEvent}>
                    {savingEvent ? 'Saving…' : editingEventId ? 'Save Changes' : 'Create Event'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-link text-muted"
                    onClick={() => setShowEventForm(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          {loadingEvents && (
            <div className="row g-3 mb-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div className="col-md-6 col-lg-4" key={i}>
                  <div className="card-modern p-3">
                    <div className="skeleton-row mb-2" style={{ width: '70%' }} />
                    <div className="skeleton-row" style={{ width: '40%' }} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loadingEvents && events.length === 0 && (
            <div className="empty-state card-modern py-5 mb-4">
              No events yet. Create your first event to get started.
            </div>
          )}

          <div className="row g-3 mb-4">
            {events.map((ev) => {
              const isSelected = ev.event_id === selectedEventId;
              const hasGroups = ev.group_count > 0;
              return (
                <div className="col-md-6 col-lg-4" key={ev.event_id}>
                  <div
                    className="card-modern p-3 h-100 d-flex flex-column"
                    style={isSelected ? { borderColor: 'var(--brand)', boxShadow: '0 0 0 3px var(--brand-light)' } : {}}
                  >
                    <div className="d-flex justify-content-between align-items-start mb-1">
                      <h5 className="mb-0">{ev.event_name}</h5>
                      <span className="badge rounded-pill bg-secondary-subtle text-secondary">
                        {ev.group_count} group{ev.group_count === 1 ? '' : 's'}
                      </span>
                    </div>
                    <p className="text-muted small mb-1">
                      {new Date(ev.event_date).toLocaleDateString(undefined, {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </p>
                    {ev.event_description && (
                      <p className="small mb-3 flex-grow-1">{ev.event_description}</p>
                    )}

                    <div className="d-flex flex-wrap gap-2 mt-auto pt-2">
                      <button
                        className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-outline-primary'}`}
                        onClick={() => (isSelected ? closeEventPanel() : selectEvent(ev.event_id))}
                      >
                        {isSelected ? 'Managing…' : 'Manage Groups'}
                      </button>

                      {hasGroups ? (
                        <a href={`/events/${ev.event_id}/attendance`} className="btn btn-sm btn-outline-secondary">
                          Take Attendance
                        </a>
                      ) : (
                        <span
                          className="btn btn-sm btn-outline-secondary disabled"
                          title="Add a group first"
                          style={{ pointerEvents: 'none', opacity: 0.5 }}
                        >
                          Take Attendance
                        </span>
                      )}

                      <button className="btn btn-sm btn-link text-muted" onClick={() => openEditEventForm(ev)}>
                        Edit
                      </button>
                      <button className="btn btn-sm btn-link text-danger" onClick={() => deleteEvent(ev.event_id)}>
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {selectedEvent && (
            <div className="card-modern p-3 p-md-4">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h4 className="mb-0">Groups for &ldquo;{selectedEvent.event_name}&rdquo;</h4>
                <button className="btn btn-sm btn-link text-muted" onClick={closeEventPanel}>
                  Close
                </button>
              </div>

              <form onSubmit={submitGroupForm} className="row g-2 align-items-end mb-4">
                <div className="col-sm-5">
                  <label className="form-label small text-muted">Group name</label>
                  <input
                    className="form-control"
                    placeholder="e.g. Toddlers"
                    value={groupForm.group_name}
                    onChange={(e) => setGroupForm({ ...groupForm, group_name: e.target.value })}
                  />
                </div>
                <div className="col-sm-5">
                  <label className="form-label small text-muted">Leader (optional)</label>
                  <input
                    className="form-control"
                    placeholder="e.g. Sister Mary"
                    value={groupForm.group_leaders}
                    onChange={(e) => setGroupForm({ ...groupForm, group_leaders: e.target.value })}
                  />
                </div>
                <div className="col-sm-2">
                  <button className="btn btn-primary w-100" disabled={addingGroup}>
                    {addingGroup ? 'Adding…' : 'Add Group'}
                  </button>
                </div>
              </form>

              {loadingGroups && (
                <div className="row g-3">
                  {Array.from({ length: 2 }).map((_, i) => (
                    <div className="col-md-6" key={i}>
                      <div className="card-modern p-3">
                        <div className="skeleton-row" />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!loadingGroups && groups.length === 0 && (
                <div className="empty-state">No groups yet — add one above.</div>
              )}

              <div className="row g-3">
                {groups.map((g) => {
                  const members = membersByGroup[g.group_id] || [];
                  const suggestions = getSuggestions(g.group_id);
                  return (
                    <div className="col-md-6" key={g.group_id}>
                      <div className="card-modern p-3 h-100">
                        <div className="d-flex justify-content-between align-items-start mb-1">
                          <div>
                            <h6 className="mb-0">{g.group_name}</h6>
                            {g.group_leaders && (
                              <p className="text-muted small mb-0">Led by {g.group_leaders}</p>
                            )}
                          </div>
                          <button
                            className="btn btn-sm btn-link text-danger p-0"
                            onClick={() => deleteGroup(g.group_id)}
                          >
                            Delete
                          </button>
                        </div>

                        <div className="position-relative mt-2 mb-2">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Search a student to add…"
                            value={searchByGroup[g.group_id] || ''}
                            onChange={(e) =>
                              setSearchByGroup((prev) => ({ ...prev, [g.group_id]: e.target.value }))
                            }
                          />
                          {searchByGroup[g.group_id] && (
                            <div
                              className="position-absolute bg-white border rounded mt-1 shadow-sm"
                              style={{ width: '100%', maxHeight: 220, overflowY: 'auto', zIndex: 20 }}
                            >
                              {suggestions.length === 0 && (
                                <div className="p-2 small text-muted">No matching students</div>
                              )}
                              {suggestions.map((s) => {
                                const elsewhere = currentGroupByStudent[s.student_id];
                                return (
                                  <button
                                    type="button"
                                    key={s.student_id}
                                    className="d-block w-100 text-start p-2 border-bottom small btn btn-light rounded-0"
                                    onClick={() => addMember(g.group_id, s.student_id)}
                                  >
                                    <strong>{studentLabel(s)}</strong>
                                    {elsewhere && (
                                      <span className="text-muted"> — move from {elsewhere}</span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div>
                          {members.length === 0 && (
                            <p className="text-muted small mb-0">No members yet.</p>
                          )}
                          {members.map((m) => (
                            <div
                              key={m.student_id}
                              className="d-flex justify-content-between align-items-center px-2 py-1 mb-1 rounded"
                              style={{ background: 'var(--bg)' }}
                            >
                              <span className="small">{studentLabel(m)}</span>
                              <button
                                className="btn btn-sm btn-link text-muted p-0"
                                onClick={() => removeMember(g.group_id, m.student_id)}
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
