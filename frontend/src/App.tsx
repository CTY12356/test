import { useCallback, useEffect, useMemo, useState } from "react";
import type { AuthUser, LoginInput, ManagedUser, Movie, RegisterInput } from "./types";
import * as api from "./api";
import { Avatar } from "./Avatar";
import { MovieGrid } from "./MovieGrid";
import { MovieDetail } from "./MovieDetail";
import { ProfileModal } from "./ProfileModal";
import { AdminMovies } from "./AdminMovies";
import { AdminUsers } from "./AdminUsers";
import { RankingPage } from "./RankingPage";

const AUTH_KEY = "movie_manager_auth";

type View = "browse" | "ranking" | "admin";
type AdminTab = "movies" | "users";

export function App() {
  // ── Auth ──────────────────────────────────────────────────
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => {
    try { return JSON.parse(localStorage.getItem(AUTH_KEY) ?? "null") as AuthUser | null; }
    catch { return null; }
  });
  const [authChecking, setAuthChecking] = useState(true);
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [loginForm, setLoginForm] = useState<LoginInput>({ username: "", password: "" });
  const [registerForm, setRegisterForm] = useState<RegisterInput>({ username: "", nickname: "", password: "", confirm: "" });

  // ── Navigation ────────────────────────────────────────────
  const [view, setView] = useState<View>("browse");
  const [adminTab, setAdminTab] = useState<AdminTab>("movies");
  const [selectedMovieId, setSelectedMovieId] = useState<number | null>(null);
  const [showProfile, setShowProfile] = useState(false);

  // ── Data ─────────────────────────────────────────────────
  const [movies, setMovies] = useState<Movie[]>([]);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = authUser?.role === "admin";
  const displayName = authUser ? (authUser.nickname || authUser.username) : "";

  const selectedMovie = useMemo(
    () => (selectedMovieId !== null ? movies.find((m) => m.id === selectedMovieId) ?? null : null),
    [movies, selectedMovieId]
  );

  // ── Load data ─────────────────────────────────────────────
  const load = useCallback(async () => {
    if (!authUser) { setMovies([]); setUsers([]); setLoading(false); return; }
    setError(null);
    try {
      const list = await api.fetchMovies(authUser.token);
      setMovies(list);
      if (authUser.role === "admin") {
        setUsers(await api.fetchUsers(authUser.token));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [authUser]);

  // Persist auth to localStorage
  useEffect(() => {
    if (authUser) localStorage.setItem(AUTH_KEY, JSON.stringify(authUser));
    else localStorage.removeItem(AUTH_KEY);
  }, [authUser]);

  // Verify token on mount
  useEffect(() => {
    if (!authUser) { setAuthChecking(false); return; }
    void (async () => {
      try { setAuthUser(await api.me(authUser.token)); }
      catch { setAuthUser(null); }
      finally { setAuthChecking(false); }
    })();
  }, [authUser?.token]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (authChecking) return;
    setLoading(true);
    void load();
  }, [authChecking, load]);

  // ── Auth handlers ─────────────────────────────────────────
  async function onLogin(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    try {
      setAuthUser(await api.login(loginForm));
      setLoginForm({ username: "", password: "" });
    } catch (e) { setError(e instanceof Error ? e.message : "登录失败"); }
  }

  async function onRegister(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    if (registerForm.username.trim().length < 3) { setError("用户名至少 3 个字符"); return; }
    if (registerForm.password.length < 6) { setError("密码至少 6 位"); return; }
    if (registerForm.password !== registerForm.confirm) { setError("两次密码不一致"); return; }
    try {
      setAuthUser(await api.register(registerForm));
      setRegisterForm({ username: "", nickname: "", password: "", confirm: "" });
    } catch (e) { setError(e instanceof Error ? e.message : "注册失败"); }
  }

  async function onLogout() {
    try { if (authUser) await api.logout(authUser.token); } catch { /* ignore */ }
    setAuthUser(null);
    setMovies([]); setUsers([]);
    setView("browse"); setSelectedMovieId(null);
    setError(null); setLoading(false);
  }

  // ── Movie browse handlers ─────────────────────────────────
  async function onRate(movieId: number, rating: string) {
    if (!authUser) return;
    await api.updateMovieRating(authUser.token, movieId, rating);
    await load();
  }

  async function onComment(movieId: number, content: string) {
    if (!authUser) return;
    await api.addMovieComment(authUser.token, movieId, content);
    await load();
  }

  async function onDeleteMovieFromDetail(id: number) {
    if (!authUser || !isAdmin || !window.confirm("确定删除这部影片？")) return;
    setError(null);
    try {
      await api.deleteMovie(authUser.token, id);
      setSelectedMovieId(null);
      await load();
      setView("browse");
    } catch (e) { setError(e instanceof Error ? e.message : "删除失败"); }
  }

  // ── Profile handler ───────────────────────────────────────
  async function onSaveProfile(input: { nickname: string; avatar: string }) {
    if (!authUser) return;
    const updated = await api.updateProfile(authUser.token, input);
    setAuthUser(updated);
  }

  // ════════════════════════════════════════════════════════════
  return (
    <>
      {/* ── Navbar ── */}
      <nav className="navbar">
        <div className="navbar-inner">
          <div className="navbar-brand">
            <span className="brand-icon">🎬</span>
            电影管理系统
          </div>
          {authUser && (
            <div className="navbar-user">
              <div className="nav-tabs">
                <button type="button"
                  className={`nav-tab ${view === "browse" ? "active" : ""}`}
                  onClick={() => { setView("browse"); setSelectedMovieId(null); }}>
                  🎞️ 影片
                </button>
                <button type="button"
                  className={`nav-tab ${view === "ranking" ? "active" : ""}`}
                  onClick={() => { setView("ranking"); setSelectedMovieId(null); }}>
                  🏆 排行榜
                </button>
                {isAdmin && (
                  <button type="button"
                    className={`nav-tab ${view === "admin" ? "active" : ""}`}
                    onClick={() => { setView("admin"); setSelectedMovieId(null); }}>
                    ⚙️ 管理
                  </button>
                )}
              </div>
              <button type="button" className="profile-btn" onClick={() => setShowProfile(true)} title="编辑资料">
                <Avatar name={displayName} avatar={authUser.avatar || undefined} size="sm" />
                <span className="profile-name">{displayName}</span>
                <span className={`role-tag ${isAdmin ? "admin" : ""}`}>
                  {isAdmin ? "管理员" : "用户"}
                </span>
              </button>
              <button type="button" className="secondary logout-btn" onClick={() => void onLogout()}>
                退出
              </button>
            </div>
          )}
        </div>
      </nav>

      {/* ── Profile modal ── */}
      {showProfile && authUser && (
        <ProfileModal authUser={authUser} onSave={onSaveProfile} onClose={() => setShowProfile(false)} />
      )}

      {/* ── Auth page ── */}
      {authChecking ? (
        <div className="auth-wrap">
          <div className="state-box"><div className="spinner" /><span>验证中…</span></div>
        </div>
      ) : !authUser ? (
        <div className="auth-wrap">
          <div className="auth-card">
            <div className="auth-logo">
              <span className="auth-logo-icon">🎬</span>
              <h1>电影管理系统</h1>
              <p>登录或注册以继续</p>
            </div>
            <div className="auth-tabs">
              <button type="button" className={`auth-tab ${authTab === "login" ? "active" : ""}`}
                onClick={() => { setAuthTab("login"); setError(null); }}>登录</button>
              <button type="button" className={`auth-tab ${authTab === "register" ? "active" : ""}`}
                onClick={() => { setAuthTab("register"); setError(null); }}>注册</button>
            </div>

            {authTab === "login" ? (
              <>
                <form className="login-form" onSubmit={onLogin}>
                  <label>用户名<input value={loginForm.username} onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })} placeholder="请输入用户名" required autoFocus /></label>
                  <label>密码<input type="password" value={loginForm.password} onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })} placeholder="请输入密码" required /></label>
                  <div className="actions">
                    <button type="submit">登录</button>
                    <button type="button" className="secondary" onClick={() => { setAuthTab("register"); setError(null); }}>去注册</button>
                  </div>
                </form>
                <div className="auth-hint">内置账号：普通用户 <b>user / 123456</b>，管理员 <b>admin / admin123</b></div>
              </>
            ) : (
              <form className="login-form" onSubmit={onRegister}>
                <label>用户名 <span className="req">*</span><input value={registerForm.username} onChange={(e) => setRegisterForm({ ...registerForm, username: e.target.value })} placeholder="3+ 字符" required autoFocus /></label>
                <label>昵称（选填）<input value={registerForm.nickname} onChange={(e) => setRegisterForm({ ...registerForm, nickname: e.target.value })} placeholder="显示名称，默认与用户名相同" maxLength={30} /></label>
                <label>密码 <span className="req">*</span><input type="password" value={registerForm.password} onChange={(e) => setRegisterForm({ ...registerForm, password: e.target.value })} placeholder="至少 6 位" required /></label>
                <label>确认密码 <span className="req">*</span><input type="password" value={registerForm.confirm} onChange={(e) => setRegisterForm({ ...registerForm, confirm: e.target.value })} placeholder="再次输入密码" required /></label>
                <div className="actions">
                  <button type="submit">注册并登录</button>
                  <button type="button" className="secondary" onClick={() => { setAuthTab("login"); setError(null); }}>去登录</button>
                </div>
              </form>
            )}
            {error && <div className="banner error" style={{ marginTop: "1rem" }}>{error}</div>}
          </div>
        </div>

      ) : (
        <div className="layout">
          {/* ── Browse: movie grid or detail ── */}
          {view === "browse" && (
            selectedMovieId !== null && selectedMovie ? (
              <MovieDetail
                movie={selectedMovie}
                authUser={authUser}
                isAdmin={isAdmin}
                onBack={() => setSelectedMovieId(null)}
                onEdit={() => { setView("admin"); setAdminTab("movies"); setSelectedMovieId(null); }}
                onDelete={() => void onDeleteMovieFromDetail(selectedMovie.id)}
                onRate={onRate}
                onComment={onComment}
                error={error}
              />
            ) : loading ? (
              <div className="state-box" style={{ marginTop: "4rem" }}>
                <div className="spinner" /><span>加载中…</span>
              </div>
            ) : (
              <MovieGrid movies={movies} onSelect={(m) => setSelectedMovieId(m.id)} />
            )
          )}

          {/* ── Ranking page ── */}
          {view === "ranking" && (
            <RankingPage
              movies={movies}
              authUser={authUser}
              onSelect={(m) => { setSelectedMovieId(m.id); setView("browse"); }}
            />
          )}

          {/* ── Admin panel ── */}
          {view === "admin" && isAdmin && (
            <div className="admin-wrap">
              {/* Admin sub-tab navigation */}
              <div className="admin-subnav">
                <button
                  type="button"
                  className={`admin-subtab ${adminTab === "movies" ? "active" : ""}`}
                  onClick={() => { setAdminTab("movies"); setError(null); }}>
                  🎬 影片信息管理
                </button>
                <button
                  type="button"
                  className={`admin-subtab ${adminTab === "users" ? "active" : ""}`}
                  onClick={() => { setAdminTab("users"); setError(null); }}>
                  👥 用户信息管理
                </button>
              </div>

              {/* ── Movie management ── */}
              {adminTab === "movies" && (
                <AdminMovies
                  authUser={authUser}
                  movies={movies}
                  onMoviesChange={() => { void load(); }}
                  error={error}
                  setError={setError}
                />
              )}

              {/* ── User management ── */}
              {adminTab === "users" && (
                <AdminUsers
                  authUser={authUser}
                  users={users}
                  onUsersChange={() => { void load(); }}
                  error={error}
                  setError={setError}
                />
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
