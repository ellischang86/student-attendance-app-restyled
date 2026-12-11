'use client';

import { useEffect, useState } from 'react';


type ClassItem = {
  class_id?: number;
  class_name: string;
  description: string;
};

export default function ClassesPage() {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<ClassItem>({
    class_name: '',
    description: '',
  });
  const [editingId, setEditingId] = useState<number | null>(null);

  const fetchClasses = async () => {
    const res = await fetch('/api/classes');
    const data = await res.json();
    setClasses(data);
  };

  useEffect(() => {
    fetchClasses();
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const payload = {
      class_name: form.class_name,
      description: form.description,
    };

    if (editingId) {
      await fetch('/api/classes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ class_id: editingId, ...payload }),
      });
    } else {
      await fetch('/api/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    }

    setForm({ class_name: '', description: '' });
    setEditingId(null);
    fetchClasses();
  };

  const handleEdit = (item: ClassItem) => {
    setForm({
      class_name: item.class_name || '',
      description: item.description || '',
    });
    setEditingId(item.class_id || null);
  };

  const handleDelete = async (id: number) => {
    await fetch('/api/classes', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ class_id: id }),
    });

    if (editingId === id) {
      setEditingId(null);
      setForm({ class_name: '', description: '' });
    }

    fetchClasses();
  };

  const filteredClasses = classes.filter((item) => {
    const keyword = search.toLowerCase();
    return (
      item.class_name.toLowerCase().includes(keyword) ||
      item.description.toLowerCase().includes(keyword)
    );
  });

  return (
    <div className="page-shell classes-page">
      <div className="container py-4">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <div>
            <h2>Classes</h2>
            <p className="text-muted mb-0">Manage your class records from the classes table.</p>
          </div>
        </div>

        <details className="class-add-section card-modern mb-3" open={editingId !== null}>
          <summary className="student-section-summary">{editingId ? 'Edit class' : 'Quick add class'}</summary>
          <form onSubmit={handleSubmit} className="p-3 pt-0">
            <div className="row g-2">
              <div className="col-12 col-sm-5">
                <input
                  className="form-control"
                  placeholder="Class Name"
                  value={form.class_name}
                  onChange={(e) => setForm({ ...form, class_name: e.target.value })}
                  required
                />
              </div>
              <div className="col-12 col-sm-5">
                <input
                  className="form-control"
                  placeholder="Description"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="col-12 col-sm-2 d-grid">
                <button className="btn btn-primary">
                  {editingId ? 'Update Class' : 'Add Class'}
                </button>
              </div>
            </div>
          </form>
        </details>

        <div className="row mb-3">
          <div className="col-md-4">
            <input
              type="text"
              className="form-control"
              placeholder="Search by class name or description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="class-mobile-list">
          {filteredClasses.length === 0 ? (
            <div className="empty-state card-modern">No classes found.</div>
          ) : (
            filteredClasses.map((item, index) => (
              <article className="class-mobile-card card-modern" key={item.class_id}>
                <div>
                  <span className="class-mobile-number">{index + 1}</span>
                  <strong>{item.class_name}</strong>
                </div>
                <p>{item.description || 'No description'}</p>
                <div className="student-mobile-actions">
                  <button className="btn btn-sm btn-warning" onClick={() => handleEdit(item)}>Edit</button>
                  <button
                    className="btn btn-sm btn-danger"
                    onClick={() => item.class_id && handleDelete(item.class_id)}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))
          )}
        </div>

        <div className="class-desktop-table table-responsive">
          <table className="table table-bordered align-middle">
            <thead>
              <tr>
                <th style={{ width: '50px' }}>No</th>
                <th>Class Name</th>
                <th>Description</th>
                <th style={{ width: '150px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredClasses.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center py-4">
                    No classes found.
                  </td>
                </tr>
              ) : (
                filteredClasses.map((item, index) => (
                  <tr key={item.class_id}>
                    <td>{index + 1}</td>
                    <td>{item.class_name}</td>
                    <td>{item.description || '-'}</td>
                    <td>
                      <button
                        className="btn btn-sm btn-warning me-2"
                        onClick={() => handleEdit(item)}
                      >
                        Edit
                      </button>
                      <button
                        className="btn btn-sm btn-danger"
                        onClick={() => item.class_id && handleDelete(item.class_id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
