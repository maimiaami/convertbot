import { useAppContext } from './useAppContext';
import type { UploadedFile, AppError } from '../types/app';
import { v4 as uuidv4 } from 'uuid';

export const useAppState = () => {
  const { state, dispatch } = useAppContext();

  // Session 관련 액션들
  const setSession = (id: string, expiresAt: Date, fileCount: number = 0, maxFiles: number = 20) => {
    dispatch({
      type: 'SET_SESSION',
      payload: { id, expiresAt, fileCount, maxFiles }
    });
  };

  const clearSession = () => {
    dispatch({ type: 'CLEAR_SESSION' });
  };

  const updateSessionFileCount = (count: number) => {
    dispatch({ type: 'UPDATE_SESSION_FILE_COUNT', payload: count });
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

  return {
    // State
    state,

    // Session actions
    setSession,
    clearSession,
    updateSessionFileCount,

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
  };
};
