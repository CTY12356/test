import { useRef, useState } from "react";
import type { AuthUser } from "./types";
import * as api from "./api";

type Props = {
  authUser: AuthUser;
  currentUrl: string;
  onUpload: (url: string) => void;
  label?: string;
  placeholder?: string;
  previewShape?: "rect" | "circle";
  showUrlInput?: boolean;
};

export function ImageUpload({
  authUser,
  currentUrl,
  onUpload,
  label = "图片",
  placeholder = "https://example.com/image.jpg",
  previewShape = "rect",
  showUrlInput = true,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  async function processFile(file: File) {
    if (!file.type.startsWith("image/")) {
      setUploadError("请选择图片文件（jpg / png / webp / gif）");
      return;
    }
    setUploadError(null);
    setUploading(true);
    try {
      const { url } = await api.uploadImage(authUser.token, file);
      onUpload(url);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "上传失败");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  }

  return (
    <div className="image-upload-widget">
      {/* Preview */}
      <div
        className={`image-upload-preview ${previewShape === "circle" ? "circle" : ""} ${dragOver ? "drag-over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        title="点击或拖拽图片到此处上传"
      >
        {currentUrl ? (
          <img src={currentUrl} alt={label}
            onError={(e) => { e.currentTarget.style.display = "none"; }} />
        ) : (
          <div className="upload-placeholder-content">
            <span className="upload-placeholder-icon">📷</span>
            <span className="upload-placeholder-text">{uploading ? "上传中…" : "点击或拖拽上传"}</span>
          </div>
        )}
        {uploading && <div className="upload-overlay"><div className="spinner" /></div>}
      </div>

      {/* Controls */}
      <div className="image-upload-controls">
        <input ref={inputRef} type="file" accept="image/*" className="sr-only" onChange={handleFileInput} />

        <button type="button" className="secondary" onClick={() => inputRef.current?.click()} disabled={uploading}>
          📁 从本机选择图片
        </button>

        {showUrlInput && (
          <div className="upload-url-row">
            <span className="muted upload-or">或输入图片链接</span>
            <input
              type="url"
              value={currentUrl}
              onChange={(e) => onUpload(e.target.value)}
              placeholder={placeholder}
            />
          </div>
        )}

        {uploadError && <div className="banner error" style={{ marginTop: "0.5rem" }}>{uploadError}</div>}
        <p className="muted" style={{ fontSize: "0.78rem", margin: "0.25rem 0 0" }}>支持 JPG / PNG / WebP / GIF，最大 8MB</p>
      </div>
    </div>
  );
}
