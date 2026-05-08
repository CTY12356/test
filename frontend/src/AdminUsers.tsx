import { useState } from "react";
import type { AuthUser, CreateUserInput, ManagedUser, UserActivityEntry } from "./types";
import * as api from "./api";
import { Avatar } from "./Avatar";

type Props = {
  authUser: AuthUser;
  users: ManagedUser[];
  onUsersChange: () => void;
  error: string | null;
  setError: (e: string | null) => void;
};

const emptyUserForm = (): CreateUserInput => ({ username: "", password: "", role: "user" });

export function AdminUsers({ authUser, users, onUsersChange, error, setError }: Props) {
  const [searchQ, setSearchQ] = useState("");
  const [selectedUser, setSelectedUser] = useState<ManagedUser | null>(null);
  const [userForm, setUserForm] = useState<CreateUserInput>(emptyUserForm);
  const [activity, setActivity] = useState<UserActivityEntry[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  const filtered = users.filter((u) => {
    const q = searchQ.toLowerCase();
    return (
      u.username.toLowerCase().includes(q) ||
      (u.nickname ?? "").toLowerCase().includes(q)
    );
  });

  async function selectUser(u: ManagedUser) {
    setSelectedUser(u);
    setLoadingActivity(true);
    setError(null);
    try {
      const data = await api.fetchUserActivity(authUser.token, u.id);
      setActivity(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载用户活动失败");
    } finally {
      setLoadingActivity(false);
    }
  }

  async function onDeleteComment(movieId: number, commentId: number) {
    if (!window.confirm("确定删除此条评论？")) return;
    setError(null);
    try {
      await api.deleteComment(authUser.token, movieId, commentId);
      if (selectedUser) {
        const data = await api.fetchUserActivity(authUser.token, selectedUser.id);
        setActivity(data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "删除评论失败");
    }
  }

  async function onToggleStatus(u: ManagedUser) {
    if (u.id === authUser.userId) return;
    setError(null);
    try {
      await api.updateUserStatus(authUser.token, u.id, !u.disabled);
      onUsersChange();
      if (selectedUser?.id === u.id) setSelectedUser({ ...u, disabled: !u.disabled });
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
    }
  }

  async function onCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (userForm.username.trim().length < 3) { setError("用户名至少 3 个字符"); return; }
    if (userForm.password.length < 6) { setError("密码至少 6 位"); return; }
    try {
      await api.createUser(authUser.token, userForm);
      setUserForm(emptyUserForm());
      onUsersChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "创建用户失败");
    }
  }

  return (
    <div>
      {error && <div className="banner error">{error}</div>}

      {/* ── Add user form ── */}
      <section className="card" style={{ marginBottom: "1.25rem" }}>
        <p className="card-title">➕ 新增账号</p>
        <form onSubmit={onCreateUser}>
          <div className="form">
            <label>
              用户名 <span className="req">*</span>
              <input value={userForm.username}
                onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                placeholder="至少 3 个字符" required />
            </label>
            <label>
              初始密码 <span className="req">*</span>
              <input type="password" value={userForm.password}
                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                placeholder="至少 6 位" required />
            </label>
            <label>
              角色
              <select value={userForm.role}
                onChange={(e) => setUserForm({ ...userForm, role: e.target.value as CreateUserInput["role"] })}>
                <option value="user">普通用户</option>
                <option value="admin">管理员</option>
              </select>
            </label>
          </div>
          <div className="actions" style={{ marginTop: "0.75rem" }}>
            <button type="submit">新增账号</button>
          </div>
        </form>
      </section>

      <div className="admin-users-layout">
        {/* ── Left panel: user list ── */}
        <div className="user-list-panel card">
          <p className="card-title">👥 用户列表（{users.length}）</p>
          <div style={{ marginBottom: "0.75rem" }}>
            <input
              className="search"
              type="search"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="搜索用户名或昵称…"
              style={{ width: "100%" }}
            />
          </div>

          {filtered.length === 0 ? (
            <div className="state-box"><span className="state-icon">🔍</span><span>无匹配用户</span></div>
          ) : (
            <div className="user-list">
              {filtered.map((u) => (
                <div
                  key={u.id}
                  className={`user-list-item ${selectedUser?.id === u.id ? "selected" : ""}`}
                  onClick={() => void selectUser(u)}
                >
                  <Avatar name={u.nickname ?? u.username} avatar={u.avatar} size="sm" />
                  <div className="user-list-item-info">
                    <div className="user-list-item-name">{u.nickname ?? u.username}</div>
                    <div className="user-list-item-meta">
                      @{u.username}
                      {u.role === "admin" && <span className="badge admin-badge">管理员</span>}
                      {u.disabled && <span className="badge disabled-badge">已禁用</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`link ${u.disabled ? "" : "danger"}`}
                    onClick={(e) => { e.stopPropagation(); void onToggleStatus(u); }}
                    disabled={u.id === authUser.userId}
                    title={u.id === authUser.userId ? "不能操作自己的账号" : undefined}
                  >
                    {u.disabled ? "启用" : "禁用"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Right panel: activity ── */}
        <div className="user-activity-panel card">
          {!selectedUser ? (
            <div className="state-box">
              <span className="state-icon">👆</span>
              <span>点击左侧用户查看其评分与评论详情</span>
            </div>
          ) : loadingActivity ? (
            <div className="state-box">
              <div className="spinner" /><span>加载中…</span>
            </div>
          ) : (
            <>
              <div className="activity-header">
                <Avatar name={selectedUser.nickname ?? selectedUser.username} avatar={selectedUser.avatar} size="md" />
                <div>
                  <p className="card-title" style={{ margin: 0 }}>
                    {selectedUser.nickname ?? selectedUser.username} 的活动记录
                  </p>
                  <p className="muted" style={{ fontSize: "0.82rem", margin: 0 }}>
                    @{selectedUser.username} · 共涉及 {activity.length} 部影片
                  </p>
                </div>
              </div>

              {activity.length === 0 ? (
                <div className="state-box" style={{ marginTop: "1rem" }}>
                  <span className="state-icon">🎬</span>
                  <span>该用户暂无评分或评论记录</span>
                </div>
              ) : (
                <div className="activity-list">
                  {activity.map((entry) => (
                    <div key={entry.movieId} className="activity-entry">
                      <div className="activity-movie-header">
                        {entry.movieCover ? (
                          <img src={entry.movieCover} alt={entry.movieTitle} className="activity-movie-thumb" />
                        ) : (
                          <div className="activity-movie-thumb-placeholder">{entry.movieTitle[0]}</div>
                        )}
                        <div>
                          <div className="activity-movie-title">{entry.movieTitle}</div>
                        {entry.rating !== null ? (
                          <div className="activity-rating">
                            {(() => { const f = Math.round(entry.rating! / 2); return (
                              <span style={{ color: "var(--warning)" }}>{'★'.repeat(f)}{'☆'.repeat(5 - f)}</span>
                            ); })()}
                            <span className="muted" style={{ marginLeft: "0.4rem", fontSize: "0.82rem" }}>({entry.rating} 分)</span>
                          </div>
                        ) : (
                            <div className="muted" style={{ fontSize: "0.82rem" }}>未评分</div>
                          )}
                        </div>
                      </div>

                      {entry.comments.length > 0 && (
                        <div className="activity-comments">
                          <p className="activity-comments-label">评论（{entry.comments.length}）</p>
                          {entry.comments.map((c) => (
                            <div key={c.id} className="activity-comment">
                              <p className="activity-comment-content">{c.content}</p>
                              <div className="activity-comment-footer">
                                <span className="muted" style={{ fontSize: "0.78rem" }}>
                                  {new Date(c.created_at).toLocaleString("zh-CN")}
                                </span>
                                <button
                                  type="button"
                                  className="link danger"
                                  onClick={() => void onDeleteComment(entry.movieId, c.id)}
                                >
                                  删除此评论
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
