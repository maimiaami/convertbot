export interface SessionData {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  isValid: boolean;
  fileCount: number;
  maxFiles: number;
}

export interface RouteParams {
  sessionId: string;
}
