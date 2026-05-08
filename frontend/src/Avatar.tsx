const AVATAR_COLORS = [
  "#58a6ff", "#3fb950", "#e3b341", "#f85149",
  "#a78bfa", "#34d399", "#fb923c", "#60a5fa",
];

function colorForName(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) & 0xffff;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

type Props = {
  name: string;
  avatar?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
};

const sizes = { sm: 26, md: 36, lg: 72 };
const fontSizes = { sm: "0.75rem", md: "1rem", lg: "1.75rem" };

export function Avatar({ name, avatar, size = "md", className = "" }: Props) {
  const px = sizes[size];
  const display = name ? name[0].toUpperCase() : "?";
  const bg = colorForName(name || "?");

  const style: React.CSSProperties = {
    width: px,
    height: px,
    minWidth: px,
    borderRadius: "50%",
    fontSize: fontSizes[size],
    fontWeight: 700,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    userSelect: "none",
  };

  if (avatar) {
    return (
      <div style={style} className={className}>
        <img
          src={avatar}
          alt={name}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
          onError={(e) => {
            (e.currentTarget.parentElement as HTMLElement).setAttribute("data-fallback", "1");
            e.currentTarget.style.display = "none";
          }}
        />
      </div>
    );
  }

  return (
    <div style={{ ...style, background: bg, color: "#fff" }} className={className}>
      {display}
    </div>
  );
}
