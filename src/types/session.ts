export type ProjectState = 'setup' | 'generating' | 'completed' | 'failed';

export interface SessionData {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  isValid: boolean;
  fileCount: number;
  maxFiles: number;
  projectState: ProjectState; // 추가된 프로젝트 상태
  projectData?: {
    name: string;
    springBootVersion: string;
    description: string;
    group: string;
    artifact: string;
    projectStructure?: string;
  };
  downloadUrl: string;
}

export interface RouteParams {
  sessionId: string;
}
