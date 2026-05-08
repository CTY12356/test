import { useMemo, useState } from "react";
import type { Movie } from "./types";

type Props = {
  movies: Movie[];
  onSelect: (movie: Movie) => void;
};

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
        {movie.genre && <span className="genre-tag">{movie.genre}</span>}
      </div>
    </article>
  );
}

export function MovieGrid({ movies, onSelect }: Props) {
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return movies;
    return movies.filter(
      (m) =>
        m.title.toLowerCase().includes(s) ||
        m.director.toLowerCase().includes(s) ||
        m.genre.toLowerCase().includes(s) ||
        String(m.year ?? "").includes(s)
    );
  }, [movies, q]);

  return (
    <div>
      <div className="toolbar" style={{ marginTop: "1.5rem" }}>
        <p className="card-title" style={{ margin: 0 }}>🎞️ 全部影片（{movies.length}）</p>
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
          <span>{movies.length === 0 ? "暂无影片，管理员可在后台添加" : "没有匹配的搜索结果"}</span>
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
