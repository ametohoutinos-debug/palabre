export type Kind = "text" | "image" | "document" | "voice";
export type MsgStatus = "sent" | "delivered" | "read";

export interface PublicProfile {
  id: string;
  name: string;
  about: string;
  phone: string;
  photoUrl: string | null;
  readReceiptsEnabled?: boolean;
  presenceEnabled?: boolean;
}

export interface MemberView extends PublicProfile {
  role: "admin" | "member";
  online: boolean;
  typing: boolean;
}

export interface LastMessage {
  id: string;
  kind: Kind;
  body: string | null;
  senderId: string;
  createdAt: string;
  status: MsgStatus;
  mediaName: string | null;
}

export interface ConversationView {
  id: string;
  type: "private" | "group";
  title: string | null;
  photoUrl: string | null;
  members: MemberView[];
  lastMessage: LastMessage | null;
  unread: number;
  updatedAt: string;
}

export interface MessageView {
  id: string;
  conversationId: string;
  senderId: string;
  kind: Kind;
  body: string | null;
  mediaUrl: string | null;
  mediaName: string | null;
  mediaSize: number | null;
  durationMs: number | null;
  expiresAt: string | null;
  reactions?: string | null;
  pollVotes?: string | null;
  pinnedAt?: string | null;
  status: MsgStatus;
  createdAt: string;
}

export interface SyncResponse {
  me: PublicProfile;
  conversations: ConversationView[];
  messages: MessageView[];
  blocked: PublicProfile[];
}
