export type Movie = {
  id: number;
  title: string;
  director: string;
  year: number | null;
  genre: string;
  cover: string;
  rating: number | null;
  rating_count: number;
  notes: string;
  comment_count: number;
  comments: MovieComment[];
  created_at: string;
};

export type MovieInput = {
  title: string;
  director: string;
  year: string;
  genre: string;
  cover: string;
  notes: string;
};

export type MovieComment = {
  id: number;
  userId: number;
  username: string;
  avatar: string | null;
  content: string;
  created_at: string;
};

export type UserRole = "user" | "admin";

export type AuthUser = {
  token: string;
  role: UserRole;
  username: string;
  userId: number;
  nickname: string;
  avatar: string;
};

export type LoginInput = {
  username: string;
  password: string;
};

export type RegisterInput = {
  username: string;
  nickname: string;
  password: string;
  confirm: string;
};

export type ProfileInput = {
  nickname: string;
  avatar: string;
};

export type ManagedUser = {
  id: number;
  username: string;
  nickname: string;
  avatar: string;
  role: UserRole;
  disabled: boolean;
  created_at: string;
};

export type CreateUserInput = {
  username: string;
  password: string;
  role: UserRole;
};

export type UserActivityEntry = {
  movieId: number;
  movieTitle: string;
  movieCover: string;
  rating: number | null;
  comments: { id: number; content: string; created_at: string }[];
};
