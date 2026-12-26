import { z } from "zod";

export const templateEnum = z.enum(["security", "minimal", "studio", "news"]);
export const watermarkPosEnum = z.enum(["top-left", "top-right", "bottom-left", "bottom-right"]);
export const aspectModeEnum = z.enum(["auto", "portrait", "landscape"]);

export const viewerPermissionsSchema = z.object({
  allowFlip: z.boolean().default(false),
  allowTorch: z.boolean().default(false),
  allowMicControl: z.boolean().default(false),
  allowVideoControl: z.boolean().default(false),
  allowLockScreen: z.boolean().default(false),
});

export type ViewerPermissions = z.infer<typeof viewerPermissionsSchema>;

export const createRoomSchema = z.object({
  title: z.string().trim().min(1).max(60).default("Security Camera"),
  displayName: z.string().trim().min(1).max(40).default("Camera Host"),
  password: z.string().max(100).optional().nullable(),
  viewerPermissions: viewerPermissionsSchema.optional(),
  template: templateEnum.optional(),
  watermarkText: z.string().trim().max(40).optional().nullable(),
  watermarkLogo: z.string().max(250_000).optional().nullable(),
  watermarkPos: watermarkPosEnum.optional(),
  thumbnailUrl: z.string().max(350_000).optional().nullable(),
  aspectMode: aspectModeEnum.optional(),
});

export const patchRoomSchema = z.object({
  action: z.enum(["end", "resume", "rotate_token", "customize"]).default("end"),
  hostId: z.string().min(4).max(64).optional(),
  title: z.string().trim().min(1).max(60).optional(),
  password: z.string().max(100).optional().nullable(),
  viewerPermissions: viewerPermissionsSchema.optional(),
  template: templateEnum.optional(),
  watermarkText: z.string().trim().max(40).optional().nullable(),
  watermarkLogo: z.string().max(250_000).optional().nullable(),
  watermarkPos: watermarkPosEnum.optional(),
  thumbnailUrl: z.string().max(350_000).optional().nullable(),
  aspectMode: aspectModeEnum.optional(),
});

export const joinRoomSchema = z.object({
  participantId: z.string().min(4).max(64),
  displayName: z.string().trim().min(1).max(40).default("Viewer"),
  role: z.enum(["host", "viewer"]),
  token: z.string().max(64).optional(),
  password: z.string().max(100).optional(),
});

export const signalSchema = z.object({
  senderId: z.string().min(4).max(64),
  targetId: z.string().min(4).max(64),
  type: z.enum([
    "offer",
    "answer",
    "ice",
    "call_request",
    "call_accept",
    "call_decline",
    "call_end",
    "remote_control",
    "reconnect_request",
  ]),
  payload: z.record(z.unknown()),
});

export const chatSchema = z.object({
  senderName: z.string().trim().min(1).max(40),
  content: z.string().trim().min(1).max(1000),
});

export const registerSchema = z.object({
  email: z.string().trim().email().max(120),
  name: z.string().trim().min(1).max(50),
  password: z.string().min(6).max(100),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(120),
  password: z.string().min(1).max(100),
});

export const saveCameraSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  shareToken: z.string().max(64).optional().nullable(),
  title: z.string().trim().min(1).max(60),
  thumbnailUrl: z.string().max(350_000).optional().nullable(),
});

export const statusBulkSchema = z.object({
  codes: z.array(z.string().trim().min(4).max(12)).max(50),
});
