import { useMemo, useState } from "react";
import type { Movie } from "./types";
import { GENRES } from "./genres";

type Props = {
  movies: Movie[];
  onSelect: (movie: Movie) => void;
};

/** Parse comma-separated genre string → trimmed, non-empty array */
export function parseGenres(genre: string): string[] {
  return genre.split(",").map((g) => g.trim()).filter(Boolean);
}

function CoverPlaceholder({ title }: { title: string }) {
  return (
    <div className="cover-placeholder">
      <span className="cover-placeholder-letter">{title ? title[0] : "?"}</span>
    </div>
  );
}

function RatingBadge({ rating }: { rating: number | null }) {
  if (rating === null) return null;
  return <div className="card-rating-badge">★ {rating}</div>;
}

function MovieCard({ movie, onClick }: { movie: Movie; onClick: () => void }) {
  const genres = parseGenres(movie.genre);
  return (
    <article className="movie-card" onClick={onClick} role="button" tabIndex={0}
      onKeyDown={(e) => e.key === "Enter" && onClick()}>
      <div className="movie-card-cover">
        {movie.cover ? (
          <img src={movie.cover} alt={movie.title} loading="lazy"
            onError={(e) => { e.currentTarget.style.display = "none"; }} />
        ) : (
          <CoverPlaceholder title={movie.title} />
        )}
        <RatingBadge rating={movie.rating} />
        {movie.comment_count > 0 && (
          <div className="card-comment-badge">💬 {movie.comment_count}</div>
        )}
      </div>
      <div className="movie-card-body">
        <h3 className="movie-card-title">{movie.title}</h3>
        <p className="movie-card-meta">
          {[movie.director, movie.year ? String(movie.year) : ""].filter(Boolean).join(" · ") || "—"}
        </p>
        {genres.length > 0 && (
          <div className="genre-tags">
            {genres.map((g) => (
              <span key={g} className="genre-tag">{g}</span>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

export function MovieGrid({ movies, onSelect }: Props) {
  const [q, setQ] = useState("");
  const [activeGenre, setActiveGenre] = useState<string>("");

  // Genres that actually appear in the movie list, in canonical order
  const presentGenres = useMemo(() => {
    const set = new Set<string>();
    for (const m of movies) {
      for (const g of parseGenres(m.genre)) set.add(g);
    }
    return GENRES.filter((g) => set.has(g));
  }, [movies]);

  // Count per genre (before text search, so counts stay stable while typing)
  const genreCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of movies) {
      for (const g of parseGenres(m.genre)) {
        map.set(g, (map.get(g) ?? 0) + 1);
      }
    }
    return map;
  }, [movies]);

  const filtered = useMemo(() => {
    let list = movies;

    if (activeGenre) {
      list = list.filter((m) => parseGenres(m.genre).includes(activeGenre));
    }

    const s = q.trim().toLowerCase();
    if (s) {
      list = list.filter(
        (m) =>
          m.title.toLowerCase().includes(s) ||
          m.director.toLowerCase().includes(s) ||
          m.genre.toLowerCase().includes(s) ||
          String(m.year ?? "").includes(s)
      );
    }

    return list;
  }, [movies, activeGenre, q]);

  return (
    <div>
      {/* ── Genre filter bar ── */}
      {presentGenres.length > 0 && (
        <div className="genre-filter-bar">
          <button
            className={`genre-filter-btn${activeGenre === "" ? " active" : ""}`}
            onClick={() => setActiveGenre("")}
          >
            全部
            <span className="genre-filter-count">{movies.length}</span>
          </button>
          {presentGenres.map((g) => (
            <button
              key={g}
              className={`genre-filter-btn${activeGenre === g ? " active" : ""}`}
              onClick={() => setActiveGenre(activeGenre === g ? "" : g)}
            >
              {g}
              <span className="genre-filter-count">{genreCounts.get(g) ?? 0}</span>
            </button>
          ))}
        </div>
      )}

      {/* ── Toolbar ── */}
      <div className="toolbar" style={{ marginTop: "1rem" }}>
        <p className="card-title" style={{ margin: 0 }}>
          🎞️ {activeGenre ? `${activeGenre}（${filtered.length}）` : `全部影片（${movies.length}）`}
        </p>
        <div className="search-wrap">
          <input
            className="search"
            type="search"
            placeholder="搜索标题、导演、类型、年份…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="搜索影片"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="state-box">
          <span className="state-icon">{movies.length === 0 ? "🎬" : "🔍"}</span>
          <span>{movies.length === 0 ? "暂无影片，管理员可在后台添加" : "没有匹配的结果"}</span>
        </div>
      ) : (
        <div className="movie-grid">
          {filtered.map((m) => (
            <MovieCard key={m.id} movie={m} onClick={() => onSelect(m)} />
          ))}
        </div>
      )}
    </div>
  );
}
