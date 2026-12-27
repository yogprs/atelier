import type { UserInfo } from "./general";

export interface BodyLogin {
  email: string;
  password: string;
}

/** What the server tells about a session. The tokens are in cookies. */
export interface WebSession {
  user: UserInfo;
  /** Seconds until the session has to be refreshed. */
  expires_in: number;
}

export interface BodyRegister {
  username: string;
  email: string;
  password: string;
}

export interface RegisterResponse {
  message?: string;
  token?: string;
  refresh_token?: string;
}
