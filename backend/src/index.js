import express from "express";
import cors from "cors";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import multer, { diskStorage, MulterError } from "multer";
import { initDatabase, createMovieStore, createUserStore } from "./db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.join(__dirname, "..", "data", "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

// ── File upload ────────────────────────────────────────────────────────────
const storage = diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, "") || ".jpg";
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("只支持图片文件（jpg / png / webp / gif）"));
  },
});

// ── App & in-memory session store ─────────────────────────────────────────
const app = express();
const PORT = process.env.PORT ?? 3001;
const sessions = new Map();

app.use(cors({ origin: true }));
app.use(express.json());
app.use("/uploads", express.static(uploadsDir));

// ── Stores (populated after DB init) ──────────────────────────────────────
let store;
let userStore;

// ── Helpers ────────────────────────────────────────────────────────────────
function normalizeBody(b) {
  return {
    title:    String(b.title    ?? "").trim(),
    director: String(b.director ?? "").trim(),
    year:     b.year === "" || b.year === null || b.year === undefined ? null : Number(b.year),
    genre:    String(b.genre    ?? "").trim(),
    cover:    String(b.cover    ?? "").trim().slice(0, 1000),
    notes:    String(b.notes    ?? "").trim(),
  };
}

function validateMovie(m) {
  if (!m.title) return "标题不能为空";
  if (m.year !== null && (Number.isNaN(m.year) || m.year < 1888 || m.year > 2100)) {
    return "年份需在 1888–2100 之间或留空";
  }
  return null;
}

function safeUser(user) {
  return {
    id:         user.id,
    username:   user.username,
    nickname:   String(user.nickname ?? "").trim(),
    avatar:     String(user.avatar   ?? "").trim(),
    role:       user.role,
    disabled:   Boolean(user.disabled),
    created_at: user.created_at,
  };
}

function authResponse(user, token) {
  return {
    token,
    role:     user.role,
    username: user.username,
    userId:   user.id,
    nickname: String(user.nickname ?? "").trim(),
    avatar:   String(user.avatar   ?? "").trim(),
  };
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, 120000, 64, "sha512").toString("hex");
  return { hash, salt };
}

function verifyPassword(password, hash, salt) {
  const candidate = crypto.pbkdf2Sync(password, salt, 120000, 64, "sha512").toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(candidate, "hex"));
}

function revokeUserSessions(userId) {
  for (const [token, session] of sessions.entries()) {
    if (session.userId === userId) sessions.delete(token);
  }
}

// ── Middleware ─────────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  const auth = req.header("authorization");
  if (!auth?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "请先登录" });
  }
  const token = auth.slice(7).trim();
  const session = sessions.get(token);
  if (!session) return res.status(401).json({ error: "登录已失效，请重新登录" });

  // Async check: we can't make requireAuth async easily, so we use a mini async IIFE
  (async () => {
    const user = await userStore.getById(session.userId);
    if (!user || user.disabled) {
      sessions.delete(token);
      return res.status(401).json({ error: "登录已失效，请重新登录" });
    }
    req.token = token;
    req.user  = { ...session, role: user.role, username: user.username };
    next();
  })().catch((err) => {
    console.error("requireAuth error:", err);
    res.status(500).json({ error: "服务器内部错误" });
  });
}

function requireRole(role) {
  return (req, res, next) => {
    requireAuth(req, res, () => {
      if (req.user.role !== role) {
        return res.status(403).json({ error: "当前账号无权限执行该操作" });
      }
      next();
    });
  };
}

// ── Routes ─────────────────────────────────────────────────────────────────
app.get("/api/health", (_req, res) => res.json({ ok: true }));

// ── Auth ───────────────────────────────────────────────────────────────────
app.post("/api/register", async (req, res) => {
  try {
    const username = String(req.body?.username ?? "").trim();
    const nickname = String(req.body?.nickname ?? "").trim().slice(0, 30);
    const password = String(req.body?.password ?? "");
    const confirm  = String(req.body?.confirm  ?? "");

    if (username.length < 3) return res.status(400).json({ error: "用户名至少 3 个字符" });
    if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]+$/.test(username))
      return res.status(400).json({ error: "用户名只能含字母、数字、下划线或中文" });
    if (password.length < 6) return res.status(400).json({ error: "密码至少 6 位" });
    if (password !== confirm) return res.status(400).json({ error: "两次密码不一致" });

    if (await userStore.getByUsername(username))
      return res.status(400).json({ error: "用户名已被注册" });

    const { hash, salt } = hashPassword(password);
    const created = await userStore.create({
      username,
      nickname: nickname || username,
      avatar:   "",
      role:     "user",
      password_hash: hash,
      password_salt: salt,
      disabled: false,
    });

    const token = crypto.randomUUID();
    sessions.set(token, { userId: created.id, username: created.username, role: created.role });
    return res.status(201).json(authResponse(created, token));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

app.post("/api/login", async (req, res) => {
  try {
    const username = String(req.body?.username ?? "").trim();
    const password = String(req.body?.password ?? "");

    const user = await userStore.getByUsername(username);
    if (!user || !verifyPassword(password, user.password_hash, user.password_salt))
      return res.status(401).json({ error: "用户名或密码错误" });
    if (user.disabled) return res.status(403).json({ error: "账号已禁用，请联系管理员" });

    const token = crypto.randomUUID();
    sessions.set(token, { userId: user.id, username: user.username, role: user.role });
    return res.json(authResponse(user, token));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

app.get("/api/me", requireAuth, async (req, res) => {
  try {
    const latest = await userStore.getById(req.user.userId);
    if (!latest || latest.disabled) {
      sessions.delete(req.token);
      return res.status(401).json({ error: "登录已失效，请重新登录" });
    }
    return res.json(authResponse(latest, req.token));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

app.patch("/api/profile", requireAuth, async (req, res) => {
  try {
    const nickname = String(req.body?.nickname ?? "").trim().slice(0, 30);
    const avatar   = String(req.body?.avatar   ?? "").trim().slice(0, 1000);
    const updated  = await userStore.update(req.user.userId, { nickname, avatar });
    if (!updated) return res.status(404).json({ error: "用户不存在" });
    return res.json(authResponse(updated, req.token));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

app.post("/api/logout", requireAuth, (req, res) => {
  sessions.delete(req.token);
  return res.status(204).end();
});

// ── Movies ─────────────────────────────────────────────────────────────────
app.get("/api/movies", requireAuth, async (_req, res) => {
  try {
    return res.json(await store.list());
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

app.get("/api/movies/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) return res.status(400).json({ error: "无效的 ID" });
    const row = await store.get(id);
    if (!row) return res.status(404).json({ error: "未找到影片" });
    return res.json(row);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

app.post("/api/movies", requireRole("admin"), async (req, res) => {
  try {
    const body = normalizeBody(req.body);
    const err  = validateMovie(body);
    if (err) return res.status(400).json({ error: err });
    return res.status(201).json(await store.create(body));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

app.patch("/api/movies/:id", requireRole("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) return res.status(400).json({ error: "无效的 ID" });

    const existing = await store.get(id);
    if (!existing) return res.status(404).json({ error: "未找到影片" });

    const merged = {
      title:    req.body.title    ?? existing.title,
      director: req.body.director ?? existing.director,
      year:     req.body.year    !== undefined ? req.body.year    : existing.year,
      genre:    req.body.genre   ?? existing.genre,
      cover:    req.body.cover   !== undefined ? req.body.cover   : existing.cover,
      notes:    req.body.notes   ?? existing.notes,
    };
    const normalized = normalizeBody(merged);
    const err = validateMovie(normalized);
    if (err) return res.status(400).json({ error: err });

    return res.json(await store.update(id, normalized));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

app.patch("/api/movies/:id/rating", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) return res.status(400).json({ error: "无效的 ID" });

    const rating = Number(req.body?.rating);
    if (Number.isNaN(rating) || rating < 0 || rating > 10)
      return res.status(400).json({ error: "评分需在 0–10 之间" });

    const existing = await store.get(id);
    if (!existing) return res.status(404).json({ error: "未找到影片" });

    return res.json(await store.upsertRating(id, req.user.userId, rating));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

app.post("/api/movies/:id/comments", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) return res.status(400).json({ error: "无效的 ID" });

    const existing = await store.get(id);
    if (!existing) return res.status(404).json({ error: "未找到影片" });

    const content = String(req.body?.content ?? "").trim();
    if (!content) return res.status(400).json({ error: "评论内容不能为空" });
    if (content.length > 500) return res.status(400).json({ error: "评论最多 500 个字符" });

    return res.status(201).json(await store.addComment(id, {
      userId: req.user.userId,
      content,
    }));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

app.delete("/api/movies/:id", requireRole("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) return res.status(400).json({ error: "无效的 ID" });
    const removed = await store.remove(id);
    if (!removed) return res.status(404).json({ error: "未找到影片" });
    return res.status(204).end();
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

// ── Image upload ───────────────────────────────────────────────────────────
app.post("/api/upload/image", requireAuth, (req, res) => {
  upload.single("image")(req, res, (err) => {
    if (err instanceof MulterError)
      return res.status(400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "文件不能超过 8MB" : err.message });
    if (err) return res.status(400).json({ error: String(err.message ?? err) });
    if (!req.file) return res.status(400).json({ error: "未收到文件" });
    return res.json({ url: `/uploads/${req.file.filename}` });
  });
});

// ── Comment management ─────────────────────────────────────────────────────
app.delete("/api/movies/:movieId/comments/:commentId", requireRole("admin"), async (req, res) => {
  try {
    const movieId   = Number(req.params.movieId);
    const commentId = Number(req.params.commentId);
    if (Number.isNaN(movieId) || Number.isNaN(commentId))
      return res.status(400).json({ error: "无效的 ID" });
    const ok = await store.deleteComment(movieId, commentId);
    if (!ok) return res.status(404).json({ error: "评论不存在" });
    return res.status(204).end();
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

// ── User management ────────────────────────────────────────────────────────
app.get("/api/users/:id/activity", requireRole("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) return res.status(400).json({ error: "无效的用户 ID" });
    const user = await userStore.getById(id);
    if (!user) return res.status(404).json({ error: "用户不存在" });
    return res.json(await store.getUserActivity(id));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

app.get("/api/users", requireRole("admin"), async (_req, res) => {
  try {
    return res.json((await userStore.list()).map(safeUser));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

app.post("/api/users", requireRole("admin"), async (req, res) => {
  try {
    const username = String(req.body?.username ?? "").trim();
    const password = String(req.body?.password ?? "");
    const role     = req.body?.role === "admin" ? "admin" : "user";

    if (username.length < 3) return res.status(400).json({ error: "用户名至少 3 个字符" });
    if (password.length < 6) return res.status(400).json({ error: "密码至少 6 位" });
    if (await userStore.getByUsername(username))
      return res.status(400).json({ error: "用户名已存在" });

    const { hash, salt } = hashPassword(password);
    const created = await userStore.create({
      username, role, password_hash: hash, password_salt: salt, disabled: false,
    });
    return res.status(201).json(safeUser(created));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

app.patch("/api/users/:id/status", requireRole("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) return res.status(400).json({ error: "无效的用户 ID" });

    const target = await userStore.getById(id);
    if (!target) return res.status(404).json({ error: "用户不存在" });

    const disabled = Boolean(req.body?.disabled);
    if (target.id === req.user.userId && disabled)
      return res.status(400).json({ error: "不能禁用当前登录账号" });

    if (target.role === "admin" && !target.disabled && disabled) {
      const enabledAdmins = await userStore.countEnabledAdmins();
      if (enabledAdmins <= 1)
        return res.status(400).json({ error: "至少保留一个启用中的管理员" });
    }

    const updated = await userStore.update(id, { disabled });
    if (!updated) return res.status(404).json({ error: "用户不存在" });
    if (disabled) revokeUserSessions(id);
    return res.json(safeUser(updated));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "服务器内部错误" });
  }
});

// ── Bootstrap & startup ────────────────────────────────────────────────────
async function ensureBootstrapUsers() {
  const defaults = [
    { username: "user",  password: "123456",   role: "user"  },
    { username: "admin", password: "admin123", role: "admin" },
  ];
  for (const seed of defaults) {
    if (await userStore.getByUsername(seed.username)) continue;
    const { hash, salt } = hashPassword(seed.password);
    await userStore.create({
      username: seed.username,
      role:     seed.role,
      password_hash: hash,
      password_salt: salt,
      disabled: false,
    });
  }
}

// Top-level await – only works in ESM (type: "module")
await initDatabase();
store     = createMovieStore();
userStore = createUserStore();
await ensureBootstrapUsers();

app.listen(PORT, () => {
  console.log(`Movie API listening on http://localhost:${PORT}`);
  console.log(`DB: ${process.env.DB_NAME || "movie_manager"} @ ${process.env.DB_HOST || "localhost"}:${process.env.DB_PORT || 3306}`);
});
