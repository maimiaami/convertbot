import { useState, useCallback, useRef } from 'react';
import { apiClient, type UploadFileResponse, type ListFilesResponse } from '../services/api';
import type { FileInfo } from '../services/api';
import { getErrorMessage } from '../types/error';

interface UseFileUploadReturn {
  uploadedFiles: FileInfo[];
  isUploading: boolean;
  isLoadingFiles: boolean;
  uploadFile: (sessionId: string, file: File) => Promise<FileInfo>;
  deleteFile: (sessionId: string, fileId: string) => Promise<void>;
  loadFiles: (sessionId: string) => Promise<void>;
  resetFiles: () => void;
  error: string | null;
}

interface LogDetails {
  sessionId?: string;
  totalFiles?: number;
  files?: Array<{
    fileId: string;
    filename: string;
    size: number;
  }>;
}

export const useFileUpload = (): UseFileUploadReturn => {
  const [uploadedFiles, setUploadedFiles] = useState<FileInfo[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadingRef = useRef<string | null>(null);

  const handleError = (err: unknown, fallbackMessage: string, shouldSetError = true): Error => {
    const errorMessage = getErrorMessage(err) || fallbackMessage;
    if (shouldSetError) {
      setError(errorMessage);
    }
    return new Error(errorMessage);
  };

  const clearError = () => setError(null);

  const withLoadingState = async <T>(
    setter: (loading: boolean) => void,
    operation: () => Promise<T>
  ): Promise<T> => {
    setter(true);
    clearError();
    try {
      return await operation();
    } finally {
      setter(false);
    }
  };

  const convertResponseToFileInfo = (response: UploadFileResponse): FileInfo => ({
    fileId: response.fileId,
    filename: response.filename,
    s3Key: response.s3Key,
    size: response.size,
    lastModified: response.uploadedAt,
    contentType: response.contentType
  });

  const createTimeoutPromise = (ms: number): Promise<never> => {
    return new Promise((_, reject) => {
      setTimeout(() => reject(new Error('File loading timeout')), ms);
    });
  };

  const isCurrentSession = (sessionId: string): boolean => {
    return loadingRef.current === sessionId;
  };

  const logFileOperation = (operation: string, sessionId: string, details?: LogDetails | string) => {
    console.log(`[FileUpload] ${operation}:`, sessionId, details || '');
  };

  const uploadFile = async (sessionId: string, file: File): Promise<FileInfo> => {
    return withLoadingState(setIsUploading, async () => {
      try {
        const response = await apiClient.uploadFile(sessionId, file);
        const fileInfo = convertResponseToFileInfo(response);
        
        setUploadedFiles(prev => [...prev, fileInfo]);
        return fileInfo;
      } catch (err) {
        throw handleError(err, 'File upload failed');
      }
    });
  };

  const deleteFile = async (sessionId: string, fileId: string): Promise<void> => {
    try {
      await apiClient.deleteFile(sessionId, fileId);
      setUploadedFiles(prev => prev.filter(file => file.fileId !== fileId));
    } catch (err) {
      throw handleError(err, 'File deletion failed');
    }
  };

  const loadFiles = useCallback(async (sessionId: string): Promise<void> => {
    if (!sessionId) {
      logFileOperation('No session ID provided for loading files', '');
      return;
    }

    if (isCurrentSession(sessionId)) {
      logFileOperation('Already loading files for this session', sessionId);
      return;
    }

    if (loadingRef.current) {
      logFileOperation('Cancelling previous file loading for session', loadingRef.current);
    }

    loadingRef.current = sessionId;
    setIsLoadingFiles(true);
    clearError();

    try {
      logFileOperation('Loading files for session', sessionId);

      const timeoutPromise = createTimeoutPromise(10000);
      const loadPromise = apiClient.listFiles(sessionId);
      const response: ListFilesResponse = await Promise.race([loadPromise, timeoutPromise]);

      if (!isCurrentSession(sessionId)) {
        logFileOperation('Session changed during loading, ignoring result', sessionId);
        return;
      }

      const logDetails: LogDetails = {
        sessionId: response.sessionId,
        totalFiles: response.totalFiles,
        files: response.files.map(f => ({ 
          fileId: f.fileId, 
          filename: f.filename, 
          size: f.size 
        }))
      };

      logFileOperation('Files loaded successfully', sessionId, logDetails);

      setUploadedFiles(response.files);

      const fileCountMessage = response.files.length > 0 
        ? `Restored ${response.files.length} files from session`
        : 'No files found in session';
      
      logFileOperation(fileCountMessage, sessionId);

    } catch (err) {
      const errorMessage = getErrorMessage(err) || 'Failed to load files';
      console.error('[FileUpload] Failed to load files:', errorMessage);

      if (isCurrentSession(sessionId)) {
        setUploadedFiles([]);
        setError(null);
      }
    } finally {
      if (isCurrentSession(sessionId)) {
        setIsLoadingFiles(false);
        loadingRef.current = null;
      }
    }
  }, []);

  const resetFiles = useCallback(() => {
    logFileOperation('Resetting files', '');
    setUploadedFiles([]);
    setError(null);
    setIsLoadingFiles(false);
    loadingRef.current = null;
  }, []);

  return {
    uploadedFiles,
    isUploading,
    isLoadingFiles,
    uploadFile,
    deleteFile,
    loadFiles,
    resetFiles,
    error
  };
};
