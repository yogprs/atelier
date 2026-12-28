/** Someone else, and what the signed-in user did with them. */
export interface Person {
  id: string;
  username: string;
  about: string | null;
  avatar: string | null;
  is_contact: boolean;
  is_blocked: boolean;
}

/** The signed-in user. The emails of other people are private. */
export interface OwnProfile {
  id: string;
  username: string;
  email: string;
  about: string | null;
  avatar: string | null;
  /** May look at reports and decide about them. */
  is_staff: boolean;
}
