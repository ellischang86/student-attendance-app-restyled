'use client';

import { FormEvent, useEffect, useState } from 'react';

type UserRole = 'admin' | 'teacher';

type ManagedUser = {
  user_id: number;
  username: string;
  full_name: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string | null;
};

type UserForm = {
  username: string;
  full_name: string;
  role: UserRole;
  password: string;
  is_active: boolean;
};

async function fetchUsers(): Promise<ManagedUser[]> {
  const response = await fetch('/api/users', { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || 'Could not load users.');
  }
  return data.users;
}

const EMPTY_FORM: UserForm = {
  username: '',
  full_name: '',
  role: 'teacher',
  password: '',
  is_active: true,
};

export default function UsersPage() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [form, setForm] = useState<UserForm>(EMPTY_FORM);
  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadUsers = async () => {
    setUsers(await fetchUsers());
  };

  useEffect(() => {
    let active = true;
    fetchUsers()
      .then((loadedUsers) => {
        if (active) setUsers(loadedUsers);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load users.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingUserId(null);
  };

  const startEditing = (user: ManagedUser) => {
    setError('');
    setNotice('');
    setEditingUserId(user.user_id);
    setForm({
      username: user.username,
      full_name: user.full_name ?? '',
      role: user.role,
      password: '',
      is_active: user.is_active,
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    try {
      const payload: Record<string, unknown> = {
        username: form.username,
        full_name: form.full_name,
        role: form.role,
      };
      if (editingUserId === null || form.password) payload.password = form.password;
      if (editingUserId !== null) payload.is_active = form.is_active;

      const response = await fetch(
        editingUserId === null ? '/api/users' : `/api/users/${editingUserId}`,
        {
          method: editingUserId === null ? 'POST' : 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Could not save user.');
      }

      await loadUsers();
      setNotice(editingUserId === null ? 'User created.' : 'User updated.');
      resetForm();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save user.');
    } finally {
      setSaving(false);
    }
  };

  const deleteUser = async (user: ManagedUser) => {
    if (!window.confirm(`Delete the account "${user.username}"? This cannot be undone.`)) return;

    setDeletingUserId(user.user_id);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/users/${user.user_id}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Could not delete user.');
      }

      await loadUsers();
      setNotice('User deleted.');
      if (editingUserId === user.user_id) resetForm();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete user.');
    } finally {
      setDeletingUserId(null);
    }
  };

  return (
    <main className="container-fluid py-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h1 className="h3 mb-1">User management</h1>
          <p className="text-muted mb-0">Manage who can sign in and their access level.</p>
        </div>
        <span className="badge text-bg-secondary">{users.length} user{users.length === 1 ? '' : 's'}</span>
      </div>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {notice && <div className="alert alert-success" role="status">{notice}</div>}

      <section className="card shadow-sm mb-4" aria-labelledby="user-form-heading">
        <div className="card-body">
          <h2 id="user-form-heading" className="h5 mb-3">
            {editingUserId === null ? 'Add user' : 'Update user'}
          </h2>
          <form onSubmit={handleSubmit}>
            <div className="row g-3">
              <div className="col-12 col-md-6">
                <label className="form-label" htmlFor="user-username">Username</label>
                <input
                  id="user-username"
                  className="form-control"
                  autoComplete="off"
                  required
                  minLength={3}
                  maxLength={50}
                  pattern="[A-Za-z0-9._-]{3,50}"
                  title="Use 3–50 letters, numbers, dots, underscores, or hyphens."
                  value={form.username}
                  onChange={(event) => setForm({ ...form, username: event.target.value })}
                />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label" htmlFor="user-full-name">Full name</label>
                <input
                  id="user-full-name"
                  className="form-control"
                  maxLength={100}
                  value={form.full_name}
                  onChange={(event) => setForm({ ...form, full_name: event.target.value })}
                />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label" htmlFor="user-role">Access role</label>
                <select
                  id="user-role"
                  className="form-select"
                  value={form.role}
                  onChange={(event) => {
                    if (event.target.value === 'admin' || event.target.value === 'teacher') {
                      setForm({ ...form, role: event.target.value });
                    }
                  }}
                >
                  <option value="teacher">Attendance only</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label" htmlFor="user-password">
                  {editingUserId === null ? 'Initial password' : 'Reset password'}
                </label>
                <input
                  id="user-password"
                  type="password"
                  className="form-control"
                  autoComplete="new-password"
                  required={editingUserId === null}
                  minLength={12}
                  maxLength={72}
                  value={form.password}
                  onChange={(event) => setForm({ ...form, password: event.target.value })}
                  placeholder={editingUserId === null ? '' : 'Leave blank to keep current password'}
                />
                <div className="form-text">Use at least 12 characters. Passwords are never shown after saving.</div>
              </div>
              {editingUserId !== null && (
                <div className="col-12">
                  <div className="form-check">
                    <input
                      id="user-active"
                      type="checkbox"
                      className="form-check-input"
                      checked={form.is_active}
                      onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
                    />
                    <label className="form-check-label" htmlFor="user-active">Account is active</label>
                  </div>
                </div>
              )}
              <div className="col-12 d-flex gap-2">
                <button className="btn btn-primary" type="submit" disabled={saving}>
                  {saving ? 'Saving…' : editingUserId === null ? 'Create user' : 'Save changes'}
                </button>
                {editingUserId !== null && (
                  <button className="btn btn-outline-secondary" type="button" onClick={resetForm} disabled={saving}>
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </section>

      <section className="card shadow-sm" aria-labelledby="users-list-heading">
        <div className="card-body pb-0">
          <h2 id="users-list-heading" className="h5 mb-3">Users</h2>
        </div>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th scope="col">Username</th>
                <th scope="col">Full name</th>
                <th scope="col">Role</th>
                <th scope="col">Status</th>
                <th scope="col" className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="text-center py-4">Loading users…</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-4">No users found.</td></tr>
              ) : users.map((user) => (
                <tr key={user.user_id}>
                  <td>{user.username}</td>
                  <td>{user.full_name || '—'}</td>
                  <td>{user.role === 'admin' ? 'Administrator' : 'Attendance only'}</td>
                  <td>
                    <span className={`badge ${user.is_active ? 'text-bg-success' : 'text-bg-secondary'}`}>
                      {user.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="text-end text-nowrap">
                    <button className="btn btn-sm btn-outline-primary me-2" onClick={() => startEditing(user)}>
                      Edit
                    </button>
                    <button
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => void deleteUser(user)}
                      disabled={deletingUserId === user.user_id}
                    >
                      {deletingUserId === user.user_id ? 'Deleting…' : 'Delete'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
