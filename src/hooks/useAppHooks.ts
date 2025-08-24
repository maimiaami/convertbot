import { useContext } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { AppContext } from '../contexts/AppContext';
import type { UploadedFile, AppError, SessionState } from '../contexts/AppContext';
import type { ProjectState } from '../types/session';

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};

export const useAppState = () => {
  const { state, dispatch } = useAppContext();

  const createErrorWithId = (
    message: string, 
    type: AppError['type'] = 'network'
  ): AppError => ({
    id: uuidv4(),
    message,
    type,
    timestamp: new Date(),
  });

  const createUploadFileWithMetadata = (
    file: Omit<UploadedFile, 'id' | 'uploadedAt'>
  ): UploadedFile => ({
    ...file,
    id: uuidv4(),
    uploadedAt: new Date(),
  });

  const setSession = (
    id: string,
    expiresAt: Date,
    fileCount: number = 0,
    maxFiles: number = 20,
    projectState?: ProjectState,
    projectData?: SessionState['projectData'],
    downloadUrl?: string
  ) => {
    dispatch({
      type: 'SET_SESSION',
      payload: { id, expiresAt, fileCount, maxFiles, projectState, projectData, downloadUrl }
    });
  };

  const clearSession = () => {
    dispatch({ type: 'CLEAR_SESSION' });
  };

  const updateSessionFileCount = (count: number) => {
    dispatch({ type: 'UPDATE_SESSION_FILE_COUNT', payload: count });
  };

  const updateProjectState = (
    projectState: ProjectState, 
    projectData?: SessionState['projectData']
  ) => {
    dispatch({ 
      type: 'UPDATE_PROJECT_STATE', 
      payload: { projectState, projectData } 
    });
  };

  const addUploadFile = (file: Omit<UploadedFile, 'id' | 'uploadedAt'>) => {
    const uploadFile = createUploadFileWithMetadata(file);
    dispatch({ type: 'ADD_UPLOAD_FILE', payload: uploadFile });
    return uploadFile;
  };

  const updateUploadProgress = (filename: string, progress: number) => {
    dispatch({ 
      type: 'UPDATE_UPLOAD_PROGRESS', 
      payload: { filename, progress } 
    });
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

  const addError = (message: string, type: AppError['type'] = 'network') => {
    const error = createErrorWithId(message, type);
    dispatch({ type: 'ADD_ERROR', payload: error });
    return error;
  };

  const removeError = (errorId: string) => {
    dispatch({ type: 'REMOVE_ERROR', payload: errorId });
  };

  const clearErrors = () => {
    dispatch({ type: 'CLEAR_ERRORS' });
  };

  const addErrorLegacy = (message: string) => {
    const error = createErrorWithId(message, 'system');
    dispatch({ type: 'ADD_ERROR', payload: error });
    return error;
  };

  const sessionActions = {
    setSession,
    clearSession,
    updateSessionFileCount,
    updateProjectState,
  };

  const uploadActions = {
    addUploadFile,
    updateUploadProgress,
    setUploading,
    removeUploadFile,
    clearUploadFiles,
  };

  const generationActions = {
    setGenerating,
    setGenerationProgress,
    setDownloadUrl,
    setProjectStructure,
  };

  const errorActions = {
    addError,
    removeError,
    clearErrors,
  };

  const legacyActions = {
    updateFileCount: updateSessionFileCount,
    addErrorLegacy,
  };

  return {
    state,
    ...sessionActions,
    ...uploadActions,
    ...generationActions,
    ...errorActions,
    ...legacyActions,
  };
};
