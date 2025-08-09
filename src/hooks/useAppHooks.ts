import { useContext } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { AppContext } from '../contexts/AppContext';
import type { UploadedFile, AppError, SessionState } from '../contexts/AppContext';
import type { ProjectState } from '../types/session';

// Context 접근 훅 (기존 useAppContext 기능)
export const useAppContext = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};

// 통합된 상태 관리 훅 (기존 useAppState 기능 + 추가 액션들)
export const useAppState = () => {
  const { state, dispatch } = useAppContext();

  // Session 관련 액션들
  const setSession = (
      id: string,
      expiresAt: Date,
      fileCount: number = 0,
      maxFiles: number = 20,
      projectState?: ProjectState,
      projectData?: SessionState['projectData']
  ) => {
    dispatch({
      type: 'SET_SESSION',
      payload: { id, expiresAt, fileCount, maxFiles, projectState, projectData }
    });
  };

  const clearSession = () => {
    dispatch({ type: 'CLEAR_SESSION' });
  };

  const updateSessionFileCount = (count: number) => {
    dispatch({ type: 'UPDATE_SESSION_FILE_COUNT', payload: count });
  };

  const updateProjectState = (projectState: ProjectState, projectData?: SessionState['projectData']) => {
    dispatch({ type: 'UPDATE_PROJECT_STATE', payload: { projectState, projectData } });
  };

  // Upload 관련 액션들
  const addUploadFile = (file: Omit<UploadedFile, 'id' | 'uploadedAt'>) => {
    const uploadFile: UploadedFile = {
      ...file,
      id: uuidv4(),
      uploadedAt: new Date(),
    };
    dispatch({ type: 'ADD_UPLOAD_FILE', payload: uploadFile });
    return uploadFile;
  };

  const updateUploadProgress = (filename: string, progress: number) => {
    dispatch({ type: 'UPDATE_UPLOAD_PROGRESS', payload: { filename, progress } });
  };

  const setUploading = (isUploading: boolean) => {
    dispatch({ type: 'SET_UPLOADING', payload: isUploading });
  };

  const removeUploadFile = (fileId: string) => {
    dispatch({ type: 'REMOVE_UPLOAD_FILE', payload: fileId });
  };

  const clearUploadFiles = () => {
    dispatch({ type: 'CLEAR_UPLOAD_FILES' });
  };

  // Generation 관련 액션들
  const setGenerating = (isGenerating: boolean) => {
    dispatch({ type: 'SET_GENERATING', payload: isGenerating });
  };

  const setGenerationProgress = (progress: string) => {
    dispatch({ type: 'SET_GENERATION_PROGRESS', payload: progress });
  };

  const setDownloadUrl = (url: string | null) => {
    dispatch({ type: 'SET_DOWNLOAD_URL', payload: url });
  };

  const setProjectStructure = (structure: string | null) => {
    dispatch({ type: 'SET_PROJECT_STRUCTURE', payload: structure });
  };

  // Error 관련 액션들
  const addError = (message: string, type: AppError['type'] = 'network') => {
    const error: AppError = {
      id: uuidv4(),
      message,
      type,
      timestamp: new Date(),
    };
    dispatch({ type: 'ADD_ERROR', payload: error });
    return error;
  };

  const removeError = (errorId: string) => {
    dispatch({ type: 'REMOVE_ERROR', payload: errorId });
  };

  const clearErrors = () => {
    dispatch({ type: 'CLEAR_ERRORS' });
  };

  // 기존 호환성을 위한 추가 함수들
  const addErrorLegacy = (message: string, _source: string) => {
    const error: AppError = {
      id: uuidv4(),
      message,
      type: 'system',
      timestamp: new Date(),
    };
    dispatch({ type: 'ADD_ERROR', payload: error });
    return error;
  };

  return {
    // State
    state,

    // Session actions
    setSession,
    clearSession,
    updateSessionFileCount,
    updateProjectState,

    // Upload actions
    addUploadFile,
    updateUploadProgress,
    setUploading,
    removeUploadFile,
    clearUploadFiles,

    // Generation actions
    setGenerating,
    setGenerationProgress,
    setDownloadUrl,
    setProjectStructure,

    // Error actions
    addError,
    removeError,
    clearErrors,

    // Legacy compatibility
    updateFileCount: updateSessionFileCount,
    addErrorLegacy,
  };
};
