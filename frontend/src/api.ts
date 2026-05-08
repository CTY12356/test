import type {
  AuthUser, CreateUserInput, LoginInput, ManagedUser,
  Movie, MovieInput, ProfileInput, RegisterInput, UserActivityEntry,
} from "./types";

async function parseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (j.error) msg = j.error;
    } catch { /* ignore */ }
    throw new Error(msg);
  }
  return text ? (JSON.parse(text) as T) : (undefined as T);
}

type AuthedFetchOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  token: string;
  body?: unknown;
};

async function authedFetch(url: string, options: AuthedFetchOptions): Promise<Response> {
  const headers: Record<string, string> = { Authorization: `Bearer ${options.token}` };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  return fetch(url, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

export async function register(input: RegisterInput): Promise<AuthUser> {
  const res = await fetch("/api/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseJson<AuthUser>(res);
}

export async function login(input: LoginInput): Promise<AuthUser> {
  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseJson<AuthUser>(res);
}

export async function me(token: string): Promise<AuthUser> {
  const res = await authedFetch("/api/me", { token });
  return parseJson<AuthUser>(res);
}

export async function logout(token: string): Promise<void> {
  const res = await authedFetch("/api/logout", { method: "POST", token });
  if (!res.ok) await parseJson(res);
}

export async function updateProfile(token: string, input: ProfileInput): Promise<AuthUser> {
  const res = await authedFetch("/api/profile", { method: "PATCH", token, body: input });
  return parseJson<AuthUser>(res);
}

export async function fetchMovies(token: string): Promise<Movie[]> {
  const res = await authedFetch("/api/movies", { token });
  return parseJson<Movie[]>(res);
}

export async function createMovie(token: string, input: MovieInput): Promise<Movie> {
  const res = await authedFetch("/api/movies", { method: "POST", token, body: toPayload(input) });
  return parseJson<Movie>(res);
}

export async function updateMovie(token: string, id: number, input: MovieInput): Promise<Movie> {
  const res = await authedFetch(`/api/movies/${id}`, { method: "PATCH", token, body: toPayload(input) });
  return parseJson<Movie>(res);
}

export async function updateMovieRating(token: string, id: number, rating: string): Promise<Movie> {
  const res = await authedFetch(`/api/movies/${id}/rating`, {
    method: "PATCH", token,
    body: { rating: Number(rating) },
  });
  return parseJson<Movie>(res);
}

export async function addMovieComment(token: string, id: number, content: string): Promise<Movie> {
  const res = await authedFetch(`/api/movies/${id}/comments`, {
    method: "POST", token,
    body: { content },
  });
  return parseJson<Movie>(res);
}

export async function deleteMovie(token: string, id: number): Promise<void> {
  const res = await authedFetch(`/api/movies/${id}`, { method: "DELETE", token });
  if (!res.ok) await parseJson(res);
}

export async function fetchUsers(token: string): Promise<ManagedUser[]> {
  const res = await authedFetch("/api/users", { token });
  return parseJson<ManagedUser[]>(res);
}

export async function createUser(token: string, input: CreateUserInput): Promise<ManagedUser> {
  const res = await authedFetch("/api/users", { method: "POST", token, body: input });
  return parseJson<ManagedUser>(res);
}

export async function uploadImage(token: string, file: File): Promise<{ url: string }> {
  const body = new FormData();
  body.append("image", file);
  const res = await fetch("/api/upload/image", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body,
  });
  return parseJson<{ url: string }>(res);
}

export async function deleteComment(token: string, movieId: number, commentId: number): Promise<void> {
  const res = await authedFetch(`/api/movies/${movieId}/comments/${commentId}`, {
    method: "DELETE", token,
  });
  if (!res.ok) await parseJson(res);
}

export async function fetchUserActivity(token: string, userId: number): Promise<UserActivityEntry[]> {
  const res = await authedFetch(`/api/users/${userId}/activity`, { token });
  return parseJson<UserActivityEntry[]>(res);
}

export async function updateUserStatus(token: string, id: number, disabled: boolean): Promise<ManagedUser> {
  const res = await authedFetch(`/api/users/${id}/status`, { method: "PATCH", token, body: { disabled } });
  return parseJson<ManagedUser>(res);
}

function toPayload(input: MovieInput) {
  return {
    title: input.title.trim(),
    director: input.director.trim(),
    year: input.year.trim() === "" ? null : Number(input.year),
    genre: input.genre.trim(),
    cover: input.cover.trim(),
    notes: input.notes.trim(),
  };
}
