export interface UploadedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  uploadedAt: Date;
  status: 'uploading' | 'completed' | 'error';
}

export interface AppError {
  id: string;
  message: string;
  type: 'session' | 'upload' | 'generation' | 'network';
  timestamp: Date;
}

export interface AppState {
  session: {
    id: string | null;
    isValid: boolean;
    expiresAt: Date | null;
    fileCount: number;
    maxFiles: number;
  };
  uploads: {
    files: UploadedFile[];
    isUploading: boolean;
    progress: { [filename: string]: number };
  };
  generation: {
    isGenerating: boolean;
    progress: string;
    downloadUrl: string | null;
    projectStructure: string | null;
  };
  errors: AppError[];
}

export type AppAction =
    | { type: 'SET_SESSION'; payload: { id: string; expiresAt: Date; fileCount: number; maxFiles: number } }
    | { type: 'CLEAR_SESSION' }
    | { type: 'UPDATE_SESSION_FILE_COUNT'; payload: number }
    | { type: 'ADD_UPLOAD_FILE'; payload: UploadedFile }
    | { type: 'UPDATE_UPLOAD_PROGRESS'; payload: { filename: string; progress: number } }
    | { type: 'SET_UPLOADING'; payload: boolean }
    | { type: 'REMOVE_UPLOAD_FILE'; payload: string }
    | { type: 'CLEAR_UPLOAD_FILES' }
    | { type: 'SET_GENERATING'; payload: boolean }
    | { type: 'SET_GENERATION_PROGRESS'; payload: string }
    | { type: 'SET_DOWNLOAD_URL'; payload: string | null }
    | { type: 'SET_PROJECT_STRUCTURE'; payload: string | null }
    | { type: 'ADD_ERROR'; payload: AppError }
    | { type: 'REMOVE_ERROR'; payload: string }
    | { type: 'CLEAR_ERRORS' };
