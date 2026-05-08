import type { AuthUser, Movie } from "./types";

type Props = {
  movies: Movie[];
  authUser: AuthUser;
  onSelect: (m: Movie) => void;
};

function RatingStars({ rating }: { rating: number }) {
  const filled = Math.round(rating / 2);
  return (
    <span className="rank-stars">
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={i <= filled ? "rank-star on" : "rank-star"}>★</span>
      ))}
    </span>
  );
}

const MEDAL: Record<number, string> = { 1: "🥇", 2: "🥈", 3: "🥉" };

export function RankingPage({ movies, onSelect }: Props) {
  const ranked = [...movies].sort((a, b) => {
    if (a.rating === null && b.rating === null) return 0;
    if (a.rating === null) return 1;
    if (b.rating === null) return -1;
    if (b.rating !== a.rating) return b.rating - a.rating;
    return b.rating_count - a.rating_count;
  });

  const rated   = ranked.filter((m) => m.rating !== null);
  const unrated = ranked.filter((m) => m.rating === null);

  return (
    <div className="ranking-page">
      <div className="ranking-header">
        <h1 className="ranking-title">🏆 电影评分排行榜</h1>
        <p className="ranking-subtitle">
          共 {movies.length} 部影片 · 已有 {rated.length} 部获得评分
        </p>
      </div>

      {movies.length === 0 ? (
        <div className="state-box" style={{ marginTop: "3rem" }}>
          <span className="state-icon">🎬</span>
          <span>暂无影片</span>
        </div>
      ) : (
        <>
          {/* ── Rated movies ── */}
          <div className="ranking-list">
            {rated.map((movie, idx) => {
              const rank = idx + 1;
              return (
                <div
                  key={movie.id}
                  className={`ranking-item ${rank <= 3 ? `top-${rank}` : ""}`}
                  onClick={() => onSelect(movie)}
                >
                  {/* Rank badge */}
                  <div className="rank-badge">
                    {MEDAL[rank] ? (
                      <span className="rank-medal">{MEDAL[rank]}</span>
                    ) : (
                      <span className="rank-number">{rank}</span>
                    )}
                  </div>

                  {/* Cover */}
                  <div className="rank-cover">
                    {movie.cover ? (
                      <img src={movie.cover} alt={movie.title}
                        onError={(e) => { e.currentTarget.style.display = "none"; }} />
                    ) : (
                      <div className="rank-cover-placeholder">{movie.title[0]}</div>
                    )}
                  </div>

                  {/* Info */}
                  <div className="rank-info">
                    <div className="rank-title">{movie.title}</div>
                    <div className="rank-meta">
                      {movie.director && <span>{movie.director}</span>}
                      {movie.director && movie.year && <span className="rank-dot">·</span>}
                      {movie.year && <span>{movie.year}</span>}
                      {movie.genre && (
                        <>
                          <span className="rank-dot">·</span>
                          <span className="genre-tag">{movie.genre}</span>
                        </>
                      )}
                    </div>
                    {movie.comment_count > 0 && (
                      <div className="rank-comments">💬 {movie.comment_count} 条评论</div>
                    )}
                  </div>

                  {/* Score */}
                  <div className="rank-score-block">
                    <div className="rank-score">{movie.rating!.toFixed(1)}</div>
                    <RatingStars rating={movie.rating!} />
                    <div className="rank-count">{movie.rating_count} 人评分</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── Unrated movies ── */}
          {unrated.length > 0 && (
            <div className="ranking-unrated-section">
              <p className="ranking-unrated-label">暂无评分</p>
              <div className="ranking-unrated-list">
                {unrated.map((movie) => (
                  <div key={movie.id} className="ranking-unrated-item" onClick={() => onSelect(movie)}>
                    <div className="rank-cover rank-cover-sm">
                      {movie.cover ? (
                        <img src={movie.cover} alt={movie.title}
                          onError={(e) => { e.currentTarget.style.display = "none"; }} />
                      ) : (
                        <div className="rank-cover-placeholder">{movie.title[0]}</div>
                      )}
                    </div>
                    <div className="rank-info">
                      <div className="rank-title">{movie.title}</div>
                      <div className="rank-meta">
                        {movie.director && <span>{movie.director}</span>}
                        {movie.director && movie.year && <span className="rank-dot">·</span>}
                        {movie.year && <span>{movie.year}</span>}
                      </div>
                    </div>
                    <span className="muted" style={{ fontSize: "0.82rem" }}>暂无评分</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
