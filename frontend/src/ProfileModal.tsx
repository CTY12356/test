import { useState } from "react";
import type { AuthUser, ProfileInput } from "./types";
import { Avatar } from "./Avatar";
import { ImageUpload } from "./ImageUpload";

type Props = {
  authUser: AuthUser;
  onSave: (input: ProfileInput) => Promise<void>;
  onClose: () => void;
};

export function ProfileModal({ authUser, onSave, onClose }: Props) {
  const [form, setForm] = useState<ProfileInput>({
    nickname: authUser.nickname || authUser.username,
    avatar: authUser.avatar || "",
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const displayName = form.nickname.trim() || authUser.username;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSave({ nickname: form.nickname.trim(), avatar: form.avatar.trim() });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal modal-wide" role="dialog" aria-modal="true">
        <div className="modal-header">
          <h2>编辑个人资料</h2>
          <button type="button" className="modal-close" onClick={onClose}>✕</button>
        </div>

        <form className="modal-body" onSubmit={handleSubmit}>
          <div className="profile-avatar-preview">
            <Avatar name={displayName} avatar={form.avatar.trim() || undefined} size="lg" />
            <div>
              <p className="profile-display-name">{displayName}</p>
              <p className="muted" style={{ fontSize: "0.82rem" }}>@{authUser.username}</p>
            </div>
          </div>

          <label>
            昵称
            <input
              value={form.nickname}
              onChange={(e) => setForm({ ...form, nickname: e.target.value })}
              placeholder={authUser.username}
              maxLength={30}
            />
          </label>

          <div style={{ marginTop: "0.75rem" }}>
            <label style={{ marginBottom: "0.5rem", display: "block" }}>头像</label>
            <ImageUpload
              authUser={authUser}
              currentUrl={form.avatar}
              onUpload={(url) => setForm({ ...form, avatar: url })}
              label="头像"
              previewShape="circle"
              showUrlInput={false}
            />
          </div>

          {error && <div className="banner error">{error}</div>}

          <div className="actions">
            <button type="submit" disabled={saving}>{saving ? "保存中…" : "保存"}</button>
            <button type="button" className="secondary" onClick={onClose}>取消</button>
          </div>
        </form>
      </div>
    </div>
  );
}
