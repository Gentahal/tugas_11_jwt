import { FormEvent, useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';
import { Task, TaskPriority, TaskStatus, User } from '../types';

interface DashboardProps {
  user: User;
  onLogout: () => void;
}

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  done: 'Done',
};

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Rendah',
  medium: 'Sedang',
  high: 'Tinggi',
};

export function Dashboard({ user, onLogout }: DashboardProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | TaskStatus>('all');

  // Form state (Create & Edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [submitting, setSubmitting] = useState(false);

  async function loadTasks() {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getTasks();
      setTasks(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLogout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar tugas');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTasks();
  }, []);

  function resetForm() {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setStatus('todo');
    setPriority('medium');
  }

  function startEdit(task: Task) {
    setEditingId(task.id);
    setTitle(task.title);
    setDescription(task.description);
    setStatus(task.status);
    setPriority(task.priority);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (editingId) {
        const updated = await api.updateTask(editingId, {
          title,
          description,
          status,
          priority,
        });
        setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      } else {
        const created = await api.createTask({
          title,
          description,
          status,
          priority,
        });
        setTasks((prev) => [created, ...prev]);
      }
      resetForm();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLogout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal menyimpan tugas');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(task: Task, newStatus: TaskStatus) {
    try {
      const updated = await api.updateTask(task.id, { status: newStatus });
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLogout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status');
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Yakin ingin menghapus tugas ini?')) return;
    try {
      await api.deleteTask(id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
      if (editingId === id) resetForm();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLogout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Gagal menghapus tugas');
    }
  }

  const filteredTasks =
    filter === 'all' ? tasks : tasks.filter((t) => t.status === filter);

  return (
    <div className="dashboard">
      <header className="topbar">
        <div>
          <h1 className="topbar-title">TaskVault</h1>
          <p className="topbar-subtitle">
            Login sebagai <strong>{user.name}</strong> ({user.email})
          </p>
        </div>
        <button type="button" className="btn btn-outline" onClick={onLogout}>
          Logout
        </button>
      </header>

      <main className="main-grid">
        <section className="card">
          <h2>{editingId ? 'Edit Tugas' : 'Tambah Tugas Baru'}</h2>
          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit} className="form">
            <div className="field">
              <label htmlFor="task-title">Judul Tugas</label>
              <input
                id="task-title"
                type="text"
                placeholder="Contoh: Selesaikan laporan pekan 11"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="task-desc">Deskripsi</label>
              <textarea
                id="task-desc"
                rows={3}
                placeholder="Catatan tambahan (opsional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="row-2">
              <div className="field">
                <label htmlFor="task-status">Status</label>
                <select
                  id="task-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                >
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="done">Done</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="task-priority">Prioritas</label>
                <select
                  id="task-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                >
                  <option value="low">Rendah</option>
                  <option value="medium">Sedang</option>
                  <option value="high">Tinggi</option>
                </select>
              </div>
            </div>

            <div className="form-actions">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting}
              >
                {submitting
                  ? 'Menyimpan...'
                  : editingId
                    ? 'Simpan Perubahan'
                    : 'Tambah Tugas'}
              </button>
              {editingId && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={resetForm}
                >
                  Batal
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="card">
          <div className="list-header">
            <h2>Daftar Tugas ({filteredTasks.length})</h2>
            <div className="filter-group">
              {(['all', 'todo', 'in_progress', 'done'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  className={filter === item ? 'chip active' : 'chip'}
                  onClick={() => setFilter(item)}
                >
                  {item === 'all' ? 'Semua' : STATUS_LABELS[item]}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <p className="muted">Memuat tugas...</p>
          ) : filteredTasks.length === 0 ? (
            <div className="empty-state">
              <p>Belum ada tugas untuk ditampilkan.</p>
            </div>
          ) : (
            <ul className="task-list">
              {filteredTasks.map((task) => (
                <li key={task.id} className="task-item">
                  <div className="task-top">
                    <h3>{task.title}</h3>
                    <div className="badges">
                      <span className={`badge priority-${task.priority}`}>
                        {PRIORITY_LABELS[task.priority]}
                      </span>
                      <span className={`badge status-${task.status}`}>
                        {STATUS_LABELS[task.status]}
                      </span>
                    </div>
                  </div>

                  {task.description && (
                    <p className="task-desc">{task.description}</p>
                  )}

                  <div className="task-footer">
                    <select
                      aria-label="Ubah status"
                      value={task.status}
                      onChange={(e) =>
                        handleStatusChange(task, e.target.value as TaskStatus)
                      }
                      className="status-select"
                    >
                      <option value="todo">To Do</option>
                      <option value="in_progress">In Progress</option>
                      <option value="done">Done</option>
                    </select>

                    <div className="task-actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => startEdit(task)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => handleDelete(task.id)}
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
