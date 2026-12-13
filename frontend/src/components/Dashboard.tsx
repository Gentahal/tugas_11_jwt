import { FormEvent, useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';
import {
  AiTaskDraftResponse,
  Task,
  TaskPriority,
  TaskStatus,
  User,
} from '../types';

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

  // AI Draft Assistant state (Human-in-the-Loop)
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiDraftMeta, setAiDraftMeta] = useState<
    AiTaskDraftResponse['meta'] | null
  >(null);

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
    setAiDraftMeta(null);
  }

  function startEdit(task: Task) {
    setEditingId(task.id);
    setTitle(task.title);
    setDescription(task.description);
    setStatus(task.status);
    setPriority(task.priority);
    setAiDraftMeta(null);
    setAiError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleGenerateAiDraft(e: FormEvent) {
    e.preventDefault();
    setAiError(null);
    setError(null);

    const trimmed = aiPrompt.trim();
    if (trimmed.length < 5) {
      setAiError('Masukkan catatan minimal 5 karakter agar AI dapat membuat draf.');
      return;
    }

    setAiLoading(true);
    try {
      const result = await api.generateTaskDraft(trimmed);
      // Prinsip Human-in-the-Loop:
      // Hasil AI HANYA mengisi form sebagai draf, TIDAK langsung disimpan ke database.
      setEditingId(null);
      setTitle(result.draft.title);
      setDescription(result.draft.description);
      setPriority(result.draft.priority);
      setStatus(result.draft.status);
      setAiDraftMeta(result.meta);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLogout();
        return;
      }
      setAiError(
        err instanceof Error
          ? err.message
          : 'Gagal menghasilkan draf tugas dari layanan AI',
      );
    } finally {
      setAiLoading(false);
    }
  }

  function handleDiscardDraft() {
    resetForm();
    setAiError(null);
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
        setAiPrompt('');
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
          {!editingId && (
            <div className="ai-box">
              <div className="ai-header">
                <div>
                  <span className="ai-badge">AI Assistant</span>
                  <h3>Buat Draf Tugas dari Catatan Bebas</h3>
                </div>
              </div>
              <p className="ai-hint">
                Tulis catatan bebas, lalu AI akan menyusunnya menjadi draf form.
                Data <strong>tidak</strong> disimpan otomatis sebelum Anda konfirmasi.
              </p>

              {aiError && <div className="alert alert-error">{aiError}</div>}

              <form onSubmit={handleGenerateAiDraft} className="ai-form">
                <textarea
                  id="ai-prompt"
                  rows={3}
                  placeholder="Contoh: Besok sore harus kumpulkan laporan praktikum keamanan web lengkap dengan screenshot, sangat mendesak"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  disabled={aiLoading}
                />
                <button
                  type="submit"
                  className="btn btn-ai"
                  disabled={aiLoading}
                >
                  {aiLoading ? 'Menyusun draf dengan AI...' : 'Buat Draf dengan AI'}
                </button>
              </form>
            </div>
          )}

          <h2>{editingId ? 'Edit Tugas' : 'Tambah Tugas Baru'}</h2>
          {error && <div className="alert alert-error">{error}</div>}

          {aiDraftMeta && !editingId && (
            <div className="ai-draft-banner">
              <div className="ai-draft-banner-title">
                Draf dari AI (Belum Tersimpan di Database)
              </div>
              <p>
                Periksa atau ubah judul, deskripsi, status, dan prioritas di bawah,
                lalu klik <strong>Konfirmasi &amp; Simpan Tugas</strong> untuk
                menyimpan secara sadar.
              </p>
              <div className="ai-draft-meta">
                Model: <code>{aiDraftMeta.model}</code> • Normalisasi:{' '}
                <strong>{aiDraftMeta.normalized ? 'Aktif' : 'Tidak'}</strong>
              </div>
              {aiDraftMeta.usedFallback && aiDraftMeta.fallbackReasons.length > 0 && (
                <div className="ai-draft-warning">
                  <strong>Normalisasi Fallback Diterapkan:</strong>
                  <ul>
                    {aiDraftMeta.fallbackReasons.map((reason, idx) => (
                      <li key={idx}>{reason}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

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
                    : aiDraftMeta
                      ? 'Konfirmasi & Simpan Tugas'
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
              {!editingId && aiDraftMeta && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handleDiscardDraft}
                >
                  Buang Draf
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
