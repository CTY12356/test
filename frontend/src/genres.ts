export const GENRES = [
  "剧情",
  "喜剧",
  "动作",
  "科幻",
  "动画",
  "悬疑",
  "恐怖",
  "爱情",
  "纪录片",
  "奇幻",
  "冒险",
  "犯罪",
  "历史",
  "战争",
  "音乐",
  "传记",
  "其他",
] as const;

export type Genre = (typeof GENRES)[number];
