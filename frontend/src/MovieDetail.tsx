import { useState } from "react";
import type { AuthUser, Movie } from "./types";
import { Avatar } from "./Avatar";

type Props = {
  movie: Movie;
  authUser: AuthUser;
  isAdmin: boolean;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onRate: (movieId: number, rating: string) => Promise<void>;
  onComment: (movieId: number, content: string) => Promise<void>;
  error: string | null;
};

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleString("zh-CN", {
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function RatingRow({ rating, count }: { rating: number | null; count: number }) {
  if (rating === null) return <span className="no-rating-lg">暂无评分</span>;
  const filled = Math.round(rating / 2);
  return (
    <div className="rating-row">
      <div className="stars-lg">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={i <= filled ? "star-lg on" : "star-lg"}>★</span>
        ))}
      </div>
      <span className="rating-score-lg">{rating}</span>
      <span className="rating-count-lg">{count} 人评分</span>
    </div>
  );
}

export function MovieDetail({ movie, authUser, isAdmin, onBack, onEdit, onDelete, onRate, onComment, error }: Props) {
  const [ratingVal, setRatingVal] = useState("");
  const [commentVal, setCommentVal] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleRate(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!ratingVal.trim()) { setLocalError("请输入评分"); return; }
    try {
      await onRate(movie.id, ratingVal);
      setRatingVal("");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "评分失败");
    }
  }

  async function handleComment(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!commentVal.trim()) { setLocalError("评论不能为空"); return; }
    try {
      await onComment(movie.id, commentVal);
      setCommentVal("");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "评论失败");
    }
  }

  const displayError = localError ?? error;

  return (
    <div className="detail-page">
      <button type="button" className="back-btn" onClick={onBack}>
        ← 返回列表
      </button>

      {/* Hero: cover + info */}
      <div className="detail-hero">
        <div className="detail-cover">
          {movie.cover ? (
            <img src={movie.cover} alt={movie.title}
              onError={(e) => { e.currentTarget.style.display = "none"; }} />
          ) : (
            <div className="cover-placeholder-lg">
              <span>{movie.title ? movie.title[0] : "?"}</span>
            </div>
          )}
        </div>

        <div className="detail-info">
          <h1 className="detail-title">{movie.title}</h1>

          <div className="detail-meta-list">
            {movie.director && (
              <div className="detail-meta-item">
                <span className="detail-meta-label">导演</span>
                <span>{movie.director}</span>
              </div>
            )}
            {movie.year && (
              <div className="detail-meta-item">
                <span className="detail-meta-label">年份</span>
                <span>{movie.year}</span>
              </div>
            )}
            {movie.genre && (
              <div className="detail-meta-item">
                <span className="detail-meta-label">类型</span>
                <span className="genre-tag">{movie.genre}</span>
              </div>
            )}
          </div>

          <RatingRow rating={movie.rating} count={movie.rating_count} />

          {movie.notes && <p className="detail-notes">{movie.notes}</p>}

          {isAdmin && (
            <div className="detail-admin-actions">
              <button type="button" onClick={onEdit}>✏️ 编辑信息</button>
              <button type="button" className="danger-btn" onClick={onDelete}>🗑️ 删除影片</button>
            </div>
          )}

          {/* Rating form */}
          <div className="detail-rate-section">
            <h4>我的评分</h4>
            <form className="rate-form" onSubmit={handleRate}>
              <input
                type="number" min={0} max={10} step="0.1"
                value={ratingVal}
                onChange={(e) => setRatingVal(e.target.value)}
                placeholder="输入 0–10"
              />
              <button type="submit">提交评分</button>
            </form>
            <p className="rate-hint">可重复评分，以最新一次为准</p>
          </div>
        </div>
      </div>

      {/* Comments section */}
      <div className="comments-section">
        <h2 className="comments-heading">评论区 <span className="comments-count">（{movie.comment_count}）</span></h2>

        <form className="comment-form" onSubmit={handleComment}>
          <Avatar name={authUser.nickname || authUser.username} avatar={authUser.avatar} size="md" />
          <div className="comment-form-right">
            <textarea
              value={commentVal}
              onChange={(e) => setCommentVal(e.target.value)}
              placeholder="说点什么…（可多次评论）"
              rows={3}
              maxLength={500}
            />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="char-count">{commentVal.length}/500</span>
              <button type="submit">发表评论</button>
            </div>
          </div>
        </form>

        {displayError && <div className="banner error">{displayError}</div>}

        <div className="comment-list-full">
          {movie.comments.length === 0 ? (
            <div className="state-box" style={{ padding: "2rem" }}>
              <span className="state-icon">💬</span>
              <span>还没有评论，来说第一句吧</span>
            </div>
          ) : (
            movie.comments.map((c) => (
              <div key={c.id} className="comment-full-item">
                <Avatar name={c.username} avatar={c.avatar ?? undefined} size="md" />
                <div className="comment-full-body">
                  <div className="comment-full-header">
                    <span className="comment-full-name">{c.username}</span>
                    <span className="comment-full-time">{formatDate(c.created_at)}</span>
                  </div>
                  <p className="comment-full-content">{c.content}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
