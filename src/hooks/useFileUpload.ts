import { useState, useCallback, useRef } from 'react';
import { apiClient } from '../services/api';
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

export const useFileUpload = (): UseFileUploadReturn => {
  const [uploadedFiles, setUploadedFiles] = useState<FileInfo[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadingRef = useRef<string | null>(null); // 현재 로딩 중인 세션 ID

  const uploadFile = async (sessionId: string, file: File): Promise<FileInfo> => {
    setIsUploading(true);
    setError(null);

    try {
      const response = await apiClient.uploadFile(sessionId, file);

      const fileInfo: FileInfo = {
        fileId: response.fileId,
        filename: response.filename,
        s3Key: response.s3Key,
        size: response.size,
        lastModified: response.uploadedAt,
        contentType: response.contentType
      };

      setUploadedFiles(prev => [...prev, fileInfo]);
      return fileInfo;
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err) || 'File upload failed';
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsUploading(false);
    }
  };

  const deleteFile = async (sessionId: string, fileId: string): Promise<void> => {
    try {
      await apiClient.deleteFile(sessionId, fileId);
      setUploadedFiles(prev => prev.filter(file => file.fileId !== fileId));
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err) || 'File deletion failed';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  };

  const loadFiles = useCallback(async (sessionId: string): Promise<void> => {
    if (!sessionId) {
      console.log('[FileUpload] No session ID provided for loading files');
      return;
    }

    // 이미 같은 세션에 대해 로딩 중이면 중단
    if (loadingRef.current === sessionId) {
      console.log('[FileUpload] Already loading files for this session:', sessionId);
      return;
    }

    // 이전 로딩 중단
    if (loadingRef.current) {
      console.log('[FileUpload] Cancelling previous file loading for session:', loadingRef.current);
    }

    loadingRef.current = sessionId;
    setIsLoadingFiles(true);
    setError(null);

    try {
      console.log('[FileUpload] Loading files for session:', sessionId);

      // 10초 타임아웃 설정
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('File loading timeout')), 10000);
      });

      const loadPromise = apiClient.listFiles(sessionId);
      const response = await Promise.race([loadPromise, timeoutPromise]);

      // 로딩이 완료될 때까지 세션이 바뀌지 않았는지 확인
      if (loadingRef.current !== sessionId) {
        console.log('[FileUpload] Session changed during loading, ignoring result');
        return;
      }

      console.log('[FileUpload] Files loaded successfully:', {
        sessionId: response.sessionId,
        totalFiles: response.totalFiles,
        files: response.files.map(f => ({ fileId: f.fileId, filename: f.filename, size: f.size }))
      });

      setUploadedFiles(response.files);

      if (response.files.length > 0) {
        console.log(`[FileUpload] Restored ${response.files.length} files from session`);
      } else {
        console.log('[FileUpload] No files found in session');
      }
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err) || 'Failed to load files';
      console.error('[FileUpload] Failed to load files:', errorMessage);

      // 세션이 바뀌지 않았을 때만 에러 처리
      if (loadingRef.current === sessionId) {
        // 파일 로드 실패는 치명적이지 않으므로 빈 배열로 초기화
        setUploadedFiles([]);
        setError(null); // 에러를 표시하지 않고 조용히 처리
      }
    } finally {
      // 현재 세션에 대한 로딩만 완료 처리
      if (loadingRef.current === sessionId) {
        setIsLoadingFiles(false);
        loadingRef.current = null;
      }
    }
  }, []);

  // 파일 목록 초기화 함수
  const resetFiles = useCallback(() => {
    console.log('[FileUpload] Resetting files');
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
