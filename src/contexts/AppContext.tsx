import React, { createContext, useReducer } from 'react';
import type { ProjectState } from '../types/session';

export interface UploadedFile {
  id: string;
  filename: string;
  size: number;
  uploadedAt: Date;
  progress?: number;
}

export interface AppError {
  id: string;
  message: string;
  type: 'network' | 'validation' | 'system';
  timestamp: Date;
}

export interface SessionState {
  id: string | null;
  expiresAt: Date | null;
  isValid: boolean;
  fileCount: number;
  maxFiles: number;
  projectState: ProjectState;
  projectData?: {
    name: string;
    springBootVersion: string;
    description: string;
    group: string;
    artifact: string;
    projectStructure?: string;
  };
  downloadUrl: string | null;
}

export interface AppState {
  session: SessionState;
  uploadedFiles: UploadedFile[];
  isUploading: boolean;
  isGenerating: boolean;
  generationProgress: string;
  downloadUrl: string | null;
  projectStructure: string | null;
  errors: AppError[];
}

export type AppAction =
  | {
    type: 'SET_SESSION';
    payload: {
      id: string;
      expiresAt: Date;
      fileCount: number;
      maxFiles: number;
      projectState?: ProjectState;
      projectData?: SessionState['projectData'];
      downloadUrl?: string;
    }
  }
  | { type: 'CLEAR_SESSION' }
  | { type: 'UPDATE_SESSION_FILE_COUNT'; payload: number }
  | {
    type: 'UPDATE_PROJECT_STATE';
    payload: {
      projectState: ProjectState;
      projectData?: SessionState['projectData'];
    }
  }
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

const createInitialSession = (): SessionState => ({
  id: null,
  expiresAt: null,
  isValid: false,
  fileCount: 0,
  maxFiles: 20,
  projectState: 'setup',
  downloadUrl: null
});

const createCleanState = (currentState: AppState): AppState => ({
  ...currentState,
  session: createInitialSession(),
  uploadedFiles: [],
  isUploading: false,
  isGenerating: false,
  generationProgress: '',
  downloadUrl: null,
  projectStructure: null,
});

const updateFileProgress = (files: UploadedFile[], filename: string, progress: number): UploadedFile[] =>
  files.map(file =>
    file.filename === filename ? { ...file, progress } : file
  );

const initialState: AppState = {
  session: createInitialSession(),
  uploadedFiles: [],
  isUploading: false,
  isGenerating: false,
  generationProgress: '',
  downloadUrl: null,
  projectStructure: null,
  errors: [],
};

const appReducer = (state: AppState, action: AppAction): AppState => {
  switch (action.type) {
    case 'SET_SESSION':
      return {
        ...state,
        session: {
          id: action.payload.id,
          expiresAt: action.payload.expiresAt,
          isValid: true,
          fileCount: action.payload.fileCount,
          maxFiles: action.payload.maxFiles,
          projectState: action.payload.projectState || 'setup',
          projectData: action.payload.projectData,
          downloadUrl: action.payload.downloadUrl || null
        },
      };

    case 'CLEAR_SESSION':
      return createCleanState(state);

    case 'UPDATE_SESSION_FILE_COUNT':
      return {
        ...state,
        session: {
          ...state.session,
          fileCount: action.payload,
        },
      };

    case 'UPDATE_PROJECT_STATE':
      return {
        ...state,
        session: {
          ...state.session,
          projectState: action.payload.projectState,
          projectData: action.payload.projectData || state.session.projectData,
        },
      };

    case 'ADD_UPLOAD_FILE':
      return {
        ...state,
        uploadedFiles: [...state.uploadedFiles, action.payload],
      };

    case 'UPDATE_UPLOAD_PROGRESS':
      return {
        ...state,
        uploadedFiles: updateFileProgress(
          state.uploadedFiles,
          action.payload.filename,
          action.payload.progress
        ),
      };

    case 'SET_UPLOADING':
      return {
        ...state,
        isUploading: action.payload,
      };

    case 'REMOVE_UPLOAD_FILE':
      return {
        ...state,
        uploadedFiles: state.uploadedFiles.filter(file => file.id !== action.payload),
      };

    case 'CLEAR_UPLOAD_FILES':
      return {
        ...state,
        uploadedFiles: [],
      };

    case 'SET_GENERATING':
      return {
        ...state,
        isGenerating: action.payload,
      };

    case 'SET_GENERATION_PROGRESS':
      return {
        ...state,
        generationProgress: action.payload,
      };

    case 'SET_DOWNLOAD_URL':
      return {
        ...state,
        downloadUrl: action.payload,
      };

    case 'SET_PROJECT_STRUCTURE':
      return {
        ...state,
        projectStructure: action.payload,
      };

    case 'ADD_ERROR':
      return {
        ...state,
        errors: [...state.errors, action.payload],
      };

    case 'REMOVE_ERROR':
      return {
        ...state,
        errors: state.errors.filter(error => error.id !== action.payload),
      };

    case 'CLEAR_ERRORS':
      return {
        ...state,
        errors: [],
      };

    default:
      return state;
  }
};

interface AppContextType {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(appReducer, initialState);

  return (
    <AppContext.Provider value={{ state, dispatch }}>
      {children}
    </AppContext.Provider>
  );
};

export { AppContext };
