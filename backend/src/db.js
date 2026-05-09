import mysql from "mysql2/promise";

// ── Connection pool ────────────────────────────────────────────────────────
let _pool = null;

function getPool() {
  if (!_pool) {
    _pool = mysql.createPool({
      host:              process.env.DB_HOST     || "localhost",
      port:              Number(process.env.DB_PORT || 3306),
      user:              process.env.DB_USER     || "root",
      password:          process.env.DB_PASS     || "",
      database:          process.env.DB_NAME     || "movie_manager",
      waitForConnections: true,
      connectionLimit:   10,
      timezone:          "+00:00",
      decimalNumbers:    true,
    });
  }
  return _pool;
}

// ── Database initialisation (create tables if absent) ─────────────────────
export async function initDatabase() {
  const db = getPool();

  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id            INT AUTO_INCREMENT PRIMARY KEY,
      username      VARCHAR(50)  NOT NULL UNIQUE,
      nickname      VARCHAR(50)   NOT NULL DEFAULT '',
      avatar        VARCHAR(2000) NOT NULL DEFAULT '',
      role          ENUM('user','admin') NOT NULL DEFAULT 'user',
      password_hash VARCHAR(512) NOT NULL,
      password_salt VARCHAR(128) NOT NULL,
      disabled      TINYINT(1)   NOT NULL DEFAULT 0,
      created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS movies (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      title      VARCHAR(200) NOT NULL,
      director   VARCHAR(100) NOT NULL DEFAULT '',
      year       SMALLINT     DEFAULT NULL,
      genre      VARCHAR(100) NOT NULL DEFAULT '',
      cover      VARCHAR(2000) NOT NULL DEFAULT '',
      notes      TEXT,
      created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Migrate existing movies that have no genre → classify as "其他"
  await db.query(`UPDATE movies SET genre = '其他' WHERE genre = ''`);

  await db.query(`
    CREATE TABLE IF NOT EXISTS ratings (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      movie_id   INT           NOT NULL,
      user_id    INT           NOT NULL,
      rating     DECIMAL(3,1)  NOT NULL,
      updated_at DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_movie_user (movie_id, user_id),
      CONSTRAINT fk_rating_movie FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE,
      CONSTRAINT fk_rating_user  FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS comments (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      movie_id   INT      NOT NULL,
      user_id    INT      NOT NULL,
      content    TEXT     NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_comment_movie FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE,
      CONSTRAINT fk_comment_user  FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

// ── Internal helper ────────────────────────────────────────────────────────
// Fetch one or all movies with aggregated stats + comments (avatars live).
async function fetchMovies(movieId = null) {
  const db = getPool();

  // ① Movie rows with aggregate stats
  let rows;
  if (movieId !== null) {
    [rows] = await db.query(
      `SELECT m.*,
              ROUND(AVG(r.rating), 1)    AS rating,
              COUNT(DISTINCT r.id)       AS rating_count,
              COUNT(DISTINCT c.id)       AS comment_count
       FROM movies m
       LEFT JOIN ratings  r ON r.movie_id = m.id
       LEFT JOIN comments c ON c.movie_id = m.id
       WHERE m.id = ?
       GROUP BY m.id`,
      [movieId]
    );
  } else {
    [rows] = await db.query(
      `SELECT m.*,
              ROUND(AVG(r.rating), 1)    AS rating,
              COUNT(DISTINCT r.id)       AS rating_count,
              COUNT(DISTINCT c.id)       AS comment_count
       FROM movies m
       LEFT JOIN ratings  r ON r.movie_id = m.id
       LEFT JOIN comments c ON c.movie_id = m.id
       GROUP BY m.id
       ORDER BY m.id DESC`
    );
  }

  if (rows.length === 0) return movieId !== null ? null : [];

  // ② Comments with current user nickname + avatar
  const ids = rows.map((m) => m.id);
  const [comments] = await db.query(
    `SELECT c.id, c.movie_id, c.user_id, c.content, c.created_at,
            COALESCE(NULLIF(TRIM(u.nickname), ''), u.username) AS username,
            COALESCE(u.avatar, '')                             AS avatar
     FROM comments c
     JOIN users u ON u.id = c.user_id
     WHERE c.movie_id IN (?)
     ORDER BY c.created_at DESC`,
    [ids]
  );

  // ③ Group comments by movie
  const byMovie = new Map(rows.map((m) => [m.id, []]));
  for (const c of comments) {
    byMovie.get(c.movie_id).push({
      id:         c.id,
      userId:     c.user_id,
      username:   c.username,
      avatar:     c.avatar || null,
      content:    c.content,
      created_at: toISO(c.created_at),
    });
  }

  // ④ Build result
  const result = rows.map((m) => ({
    id:            m.id,
    title:         m.title,
    director:      m.director || "",
    year:          m.year,
    genre:         m.genre || "",
    cover:         m.cover || "",
    notes:         m.notes || "",
    rating:        m.rating !== null ? Number(m.rating) : null,
    rating_count:  Number(m.rating_count) || 0,
    comment_count: Number(m.comment_count) || 0,
    comments:      byMovie.get(m.id) || [],
    created_at:    toISO(m.created_at),
  }));

  return movieId !== null ? (result[0] ?? null) : result;
}

function toISO(v) {
  if (!v) return new Date().toISOString();
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

// ── Movie store ────────────────────────────────────────────────────────────
export function createMovieStore() {
  return {
    async list() {
      return fetchMovies();
    },

    async get(id) {
      return fetchMovies(id);
    },

    async create(data) {
      const db = getPool();
      const [result] = await db.query(
        `INSERT INTO movies (title, director, year, genre, cover, notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [data.title, data.director || "", data.year ?? null,
         data.genre || "", data.cover || "", data.notes || ""]
      );
      return fetchMovies(result.insertId);
    },

    async update(id, data) {
      const db = getPool();
      await db.query(
        `UPDATE movies SET title=?, director=?, year=?, genre=?, cover=?, notes=?
         WHERE id=?`,
        [data.title, data.director || "", data.year ?? null,
         data.genre || "", data.cover || "", data.notes || "", id]
      );
      return fetchMovies(id);
    },

    async upsertRating(movieId, userId, rating) {
      const db = getPool();
      await db.query(
        `INSERT INTO ratings (movie_id, user_id, rating)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE rating = VALUES(rating),
                                  updated_at = CURRENT_TIMESTAMP`,
        [movieId, userId, rating]
      );
      return fetchMovies(movieId);
    },

    async addComment(movieId, { userId, content }) {
      const db = getPool();
      await db.query(
        `INSERT INTO comments (movie_id, user_id, content) VALUES (?, ?, ?)`,
        [movieId, userId, content]
      );
      return fetchMovies(movieId);
    },

    async remove(id) {
      const db = getPool();
      const [result] = await db.query(`DELETE FROM movies WHERE id = ?`, [id]);
      return result.affectedRows > 0;
    },

    async deleteComment(movieId, commentId) {
      const db = getPool();
      const [result] = await db.query(
        `DELETE FROM comments WHERE id = ? AND movie_id = ?`,
        [commentId, movieId]
      );
      return result.affectedRows > 0;
    },

    async getUserActivity(userId) {
      const db = getPool();

      // Ratings by this user
      const [ratingRows] = await db.query(
        `SELECT m.id AS movieId, m.title AS movieTitle, m.cover AS movieCover,
                r.rating
         FROM ratings r
         JOIN movies m ON m.id = r.movie_id
         WHERE r.user_id = ?`,
        [userId]
      );

      // Comments by this user
      const [commentRows] = await db.query(
        `SELECT c.id, c.movie_id AS movieId, c.content, c.created_at,
                m.title AS movieTitle, m.cover AS movieCover
         FROM comments c
         JOIN movies m ON m.id = c.movie_id
         WHERE c.user_id = ?
         ORDER BY c.created_at DESC`,
        [userId]
      );

      // Merge by movie
      const map = new Map();

      for (const r of ratingRows) {
        map.set(r.movieId, {
          movieId:    r.movieId,
          movieTitle: r.movieTitle,
          movieCover: r.movieCover || "",
          rating:     Number(r.rating),
          comments:   [],
        });
      }

      for (const c of commentRows) {
        if (!map.has(c.movieId)) {
          map.set(c.movieId, {
            movieId:    c.movieId,
            movieTitle: c.movieTitle,
            movieCover: c.movieCover || "",
            rating:     null,
            comments:   [],
          });
        }
        map.get(c.movieId).comments.push({
          id:         c.id,
          content:    c.content,
          created_at: toISO(c.created_at),
        });
      }

      return [...map.values()];
    },
  };
}

// ── User store ─────────────────────────────────────────────────────────────
export function createUserStore() {
  return {
    async list() {
      const db = getPool();
      const [rows] = await db.query(
        `SELECT * FROM users ORDER BY id ASC`
      );
      return rows.map(normalizeUser);
    },

    async getById(id) {
      const db = getPool();
      const [rows] = await db.query(`SELECT * FROM users WHERE id = ?`, [id]);
      return rows.length ? normalizeUser(rows[0]) : null;
    },

    async getByUsername(username) {
      const db = getPool();
      const [rows] = await db.query(
        `SELECT * FROM users WHERE LOWER(username) = LOWER(?)`, [username]
      );
      return rows.length ? normalizeUser(rows[0]) : null;
    },

    async create(user) {
      const db = getPool();
      const [result] = await db.query(
        `INSERT INTO users (username, nickname, avatar, role, password_hash, password_salt, disabled)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [user.username, user.nickname || user.username,
         user.avatar || "", user.role || "user",
         user.password_hash, user.password_salt,
         user.disabled ? 1 : 0]
      );
      const [rows] = await db.query(`SELECT * FROM users WHERE id = ?`, [result.insertId]);
      return normalizeUser(rows[0]);
    },

    async update(id, patch) {
      const db = getPool();
      const fields = [];
      const values = [];

      if (patch.nickname  !== undefined) { fields.push("nickname = ?");      values.push(patch.nickname); }
      if (patch.avatar    !== undefined) { fields.push("avatar = ?");        values.push(patch.avatar); }
      if (patch.disabled  !== undefined) { fields.push("disabled = ?");      values.push(patch.disabled ? 1 : 0); }
      if (patch.password_hash !== undefined) {
        fields.push("password_hash = ?", "password_salt = ?");
        values.push(patch.password_hash, patch.password_salt);
      }

      if (fields.length === 0) {
        const [rows] = await db.query(`SELECT * FROM users WHERE id = ?`, [id]);
        return rows.length ? normalizeUser(rows[0]) : null;
      }

      values.push(id);
      await db.query(`UPDATE users SET ${fields.join(", ")} WHERE id = ?`, values);
      const [rows] = await db.query(`SELECT * FROM users WHERE id = ?`, [id]);
      return rows.length ? normalizeUser(rows[0]) : null;
    },

    async countEnabledAdmins() {
      const db = getPool();
      const [[{ cnt }]] = await db.query(
        `SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND disabled = 0`
      );
      return Number(cnt);
    },
  };
}

function normalizeUser(row) {
  return {
    id:            row.id,
    username:      row.username,
    nickname:      row.nickname || "",
    avatar:        row.avatar   || "",
    role:          row.role,
    password_hash: row.password_hash,
    password_salt: row.password_salt,
    disabled:      Boolean(row.disabled),
    created_at:    toISO(row.created_at),
  };
}
