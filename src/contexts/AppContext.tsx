import React, { createContext, useReducer } from 'react';
import type { ProjectState } from '../types/session';

// 파일 업로드 관련 타입들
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

// 상태 타입 정의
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

// 액션 타입 정의
export type AppAction =
// Session 관련 액션들
    | {
  type: 'SET_SESSION';
  payload: {
    id: string;
    expiresAt: Date;
    fileCount: number;
    maxFiles: number;
    projectState?: ProjectState;
    projectData?: SessionState['projectData'];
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
    // Upload 관련 액션들
    | { type: 'ADD_UPLOAD_FILE'; payload: UploadedFile }
    | { type: 'UPDATE_UPLOAD_PROGRESS'; payload: { filename: string; progress: number } }
    | { type: 'SET_UPLOADING'; payload: boolean }
    | { type: 'REMOVE_UPLOAD_FILE'; payload: string }
    | { type: 'CLEAR_UPLOAD_FILES' }
    // Generation 관련 액션들
    | { type: 'SET_GENERATING'; payload: boolean }
    | { type: 'SET_GENERATION_PROGRESS'; payload: string }
    | { type: 'SET_DOWNLOAD_URL'; payload: string | null }
    | { type: 'SET_PROJECT_STRUCTURE'; payload: string | null }
    // Error 관련 액션들
    | { type: 'ADD_ERROR'; payload: AppError }
    | { type: 'REMOVE_ERROR'; payload: string }
    | { type: 'CLEAR_ERRORS' };

// 초기 상태
const initialState: AppState = {
  session: {
    id: null,
    expiresAt: null,
    isValid: false,
    fileCount: 0,
    maxFiles: 20,
    projectState: 'setup',
  },
  uploadedFiles: [],
  isUploading: false,
  isGenerating: false,
  generationProgress: '',
  downloadUrl: null,
  projectStructure: null,
  errors: [],
};

// 리듀서
const appReducer = (state: AppState, action: AppAction): AppState => {
  switch (action.type) {
      // Session 관련 액션들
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
        },
      };

    case 'CLEAR_SESSION':
      return {
        ...state,
        session: {
          id: null,
          expiresAt: null,
          isValid: false,
          fileCount: 0,
          maxFiles: 20,
          projectState: 'setup',
        },
        uploadedFiles: [],
        isUploading: false,
        isGenerating: false,
        generationProgress: '',
        downloadUrl: null,
        projectStructure: null,
      };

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

      // Upload 관련 액션들
    case 'ADD_UPLOAD_FILE':
      return {
        ...state,
        uploadedFiles: [...state.uploadedFiles, action.payload],
      };

    case 'UPDATE_UPLOAD_PROGRESS':
      return {
        ...state,
        uploadedFiles: state.uploadedFiles.map(file =>
            file.filename === action.payload.filename
                ? { ...file, progress: action.payload.progress }
                : file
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

      // Generation 관련 액션들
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

      // Error 관련 액션들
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

// 컨텍스트 타입 정의
interface AppContextType {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
}

// 컨텍스트 생성
const AppContext = createContext<AppContextType | undefined>(undefined);

// 프로바이더 컴포넌트
export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(appReducer, initialState);

  return (
      <AppContext.Provider value={{ state, dispatch }}>
        {children}
      </AppContext.Provider>
  );
};

// Context 접근 훅과 상태 관리 훅들을 별도 파일로 분리하기 위한 export
export { AppContext };
