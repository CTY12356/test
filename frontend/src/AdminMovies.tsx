import { useState } from "react";
import type { AuthUser, Movie, MovieInput } from "./types";
import * as api from "./api";
import { ImageUpload } from "./ImageUpload";

type Props = {
  authUser: AuthUser;
  movies: Movie[];
  onMoviesChange: () => void;
  error: string | null;
  setError: (e: string | null) => void;
};

const emptyForm = (): MovieInput => ({
  title: "", director: "", year: "", genre: "", cover: "", notes: "",
});

function movieToForm(m: Movie): MovieInput {
  return {
    title: m.title, director: m.director,
    year: m.year === null ? "" : String(m.year),
    genre: m.genre, cover: m.cover, notes: m.notes,
  };
}

export function AdminMovies({ authUser, movies, onMoviesChange, error, setError }: Props) {
  const [form, setForm] = useState<MovieInput>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.title.trim()) { setError("请填写标题"); return; }
    try {
      if (editingId !== null) await api.updateMovie(authUser.token, editingId, form);
      else await api.createMovie(authUser.token, form);
      setForm(emptyForm()); setEditingId(null);
      onMoviesChange();
    } catch (err) { setError(err instanceof Error ? err.message : "保存失败"); }
  }

  function startEdit(m: Movie) {
    setEditingId(m.id);
    setForm(movieToForm(m));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onDelete(id: number) {
    if (!window.confirm("确定删除这部影片？此操作不可撤销。")) return;
    setError(null);
    try {
      await api.deleteMovie(authUser.token, id);
      if (editingId === id) { setEditingId(null); setForm(emptyForm()); }
      onMoviesChange();
    } catch (err) { setError(err instanceof Error ? err.message : "删除失败"); }
  }

  return (
    <div>
      {error && <div className="banner error">{error}</div>}

      {/* ── Movie form ── */}
      <section className="card">
        <p className="card-title">{editingId !== null ? "✏️ 编辑影片信息" : "➕ 添加新影片"}</p>
        <form onSubmit={onSubmit}>
          <div className="form">
            <label>
              标题 <span className="req">*</span>
              <input value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="例如：花样年华" required />
            </label>
            <label>
              导演
              <input value={form.director}
                onChange={(e) => setForm({ ...form, director: e.target.value })}
                placeholder="王家卫" />
            </label>
            <label>
              年份
              <input type="number" min={1888} max={2100} value={form.year}
                onChange={(e) => setForm({ ...form, year: e.target.value })}
                placeholder="2000" />
            </label>
            <label>
              类型
              <input value={form.genre}
                onChange={(e) => setForm({ ...form, genre: e.target.value })}
                placeholder="剧情 / 科幻" />
            </label>
            <label className="full">
              备注
              <textarea rows={2} value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="可选" />
            </label>
          </div>

          <div className="cover-upload-section">
            <p className="cover-upload-label">电影封面</p>
            <ImageUpload
              authUser={authUser}
              currentUrl={form.cover}
              onUpload={(url) => setForm({ ...form, cover: url })}
              label="封面"
              previewShape="rect"
              showUrlInput={false}
            />
          </div>

          <div className="actions" style={{ marginTop: "1.25rem" }}>
            <button type="submit">{editingId !== null ? "保存修改" : "添加影片"}</button>
            {editingId !== null && (
              <button type="button" className="secondary"
                onClick={() => { setEditingId(null); setForm(emptyForm()); }}>
                取消编辑
              </button>
            )}
          </div>
        </form>
      </section>

      {/* ── Movie table ── */}
      <section className="card" style={{ marginTop: "1.25rem" }}>
        <p className="card-title">🎬 影片列表（{movies.length}）</p>
        {movies.length === 0 ? (
          <div className="state-box"><span className="state-icon">🎬</span><span>暂无影片</span></div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>封面</th>
                  <th>标题</th>
                  <th>导演</th>
                  <th>年份</th>
                  <th>类型</th>
                  <th>综合评分</th>
                  <th>评论</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {movies.map((m) => (
                  <tr key={m.id} className={editingId === m.id ? "editing-row" : ""}>
                    <td>
                      {m.cover ? (
                        <img src={m.cover} alt={m.title} className="table-cover-thumb" />
                      ) : (
                        <div className="table-cover-placeholder">
                          {m.title[0]}
                        </div>
                      )}
                    </td>
                    <td className="title">{m.title}</td>
                    <td>{m.director || <span className="muted">—</span>}</td>
                    <td>{m.year ?? <span className="muted">—</span>}</td>
                    <td>{m.genre ? <span className="genre-tag">{m.genre}</span> : <span className="muted">—</span>}</td>
                    <td>
                      {m.rating !== null ? (
                        <span style={{ color: "var(--warning)", fontWeight: 600 }}>
                          ★ {m.rating} <span style={{ color: "var(--muted)", fontWeight: 400, fontSize: "0.8rem" }}>({m.rating_count}人)</span>
                        </span>
                      ) : <span className="muted">暂无</span>}
                    </td>
                    <td><span className="muted">{m.comment_count} 条</span></td>
                    <td className="row-actions">
                      <button type="button" className="link" onClick={() => startEdit(m)}>编辑</button>
                      <button type="button" className="link danger" onClick={() => void onDelete(m.id)}>删除</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
