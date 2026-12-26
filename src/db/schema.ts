import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)]
);

export const rooms = sqliteTable("rooms", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  hostId: text("host_id").notNull(),
  ownerId: text("owner_id"),
  shareToken: text("share_token").notNull().default(""),
  passwordHash: text("password_hash"),
  viewerPermissions: text("viewer_permissions")
    .notNull()
    .default(
      '{"allowFlip":false,"allowTorch":false,"allowMicControl":false,"allowVideoControl":false,"allowLockScreen":false}'
    ),
  template: text("template", { enum: ["security", "minimal", "studio", "news"] })
    .notNull()
    .default("minimal"),
  watermarkText: text("watermark_text"),
  watermarkLogo: text("watermark_logo"),
  watermarkPos: text("watermark_pos", {
    enum: ["top-left", "top-right", "bottom-left", "bottom-right"],
  })
    .notNull()
    .default("top-left"),
  thumbnailUrl: text("thumbnail_url"),
  aspectMode: text("aspect_mode", { enum: ["auto", "portrait", "landscape"] })
    .notNull()
    .default("auto"),
  status: text("status", { enum: ["live", "ended"] }).notNull().default("live"),
  createdAt: integer("created_at").notNull(),
});

export const participants = sqliteTable(
  "participants",
  {
    id: text("id").primaryKey(),
    roomId: text("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    role: text("role", { enum: ["host", "viewer"] }).notNull(),
    lastSeenAt: integer("last_seen_at").notNull(),
  },
  (t) => [index("participants_room_idx").on(t.roomId)]
);

export const signals = sqliteTable(
  "signals",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    roomId: text("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    senderId: text("sender_id").notNull(),
    targetId: text("target_id").notNull(),
    type: text("type", {
      enum: [
        "offer",
        "answer",
        "ice",
        "call_request",
        "call_accept",
        "call_decline",
        "call_end",
        "remote_control",
        "reconnect_request",
      ],
    }).notNull(),
    payload: text("payload").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("signals_target_idx").on(t.roomId, t.targetId, t.id)]
);

export const messages = sqliteTable(
  "messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    roomId: text("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    senderName: text("sender_name").notNull(),
    content: text("content").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("messages_room_idx").on(t.roomId, t.id)]
);

export const savedCameras = sqliteTable(
  "saved_cameras",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roomCode: text("room_code").notNull(),
    shareToken: text("share_token"),
    title: text("title").notNull(),
    thumbnailUrl: text("thumbnail_url"),
    lastWatchedAt: integer("last_watched_at").notNull(),
  },
  (t) => [index("saved_cameras_user_idx").on(t.userId, t.roomCode)]
);
