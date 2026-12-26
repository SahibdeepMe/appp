import { z } from "zod";

export const createRoomSchema = z.object({
  title: z.string().trim().min(1).max(60).default("Security Camera"),
  displayName: z.string().trim().min(1).max(40).default("Camera Host"),
});

export const joinRoomSchema = z.object({
  participantId: z.string().min(4).max(64),
  displayName: z.string().trim().min(1).max(40).default("Viewer"),
  role: z.enum(["host", "viewer"]),
});

export const signalSchema = z.object({
  senderId: z.string().min(4).max(64),
  targetId: z.string().min(4).max(64),
  type: z.enum(["offer", "answer", "ice"]),
  payload: z.record(z.unknown()),
});

export const chatSchema = z.object({
  senderName: z.string().trim().min(1).max(40),
  content: z.string().trim().min(1).max(500),
});
