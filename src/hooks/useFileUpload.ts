import { useState } from 'react';
import { apiClient } from '../services/api';
import type { FileInfo } from '../services/api';
import { getErrorMessage } from '../types/error';

interface UseFileUploadReturn {
  uploadedFiles: FileInfo[];
  isUploading: boolean;
  uploadFile: (sessionId: string, file: File) => Promise<FileInfo>;
  deleteFile: (sessionId: string, fileId: string) => Promise<void>;
  loadFiles: (sessionId: string) => Promise<void>;
  resetFiles: () => void;
  error: string | null;
}

export const useFileUpload = (): UseFileUploadReturn => {
  const [uploadedFiles, setUploadedFiles] = useState<FileInfo[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const loadFiles = async (sessionId: string): Promise<void> => {
    try {
      const response = await apiClient.listFiles(sessionId);
      setUploadedFiles(response.files);
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err) || 'Failed to load files';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  };

  // 파일 목록 초기화 함수
  const resetFiles = () => {
    setUploadedFiles([]);
    setError(null);
  };

  return {
    uploadedFiles,
    isUploading,
    uploadFile,
    deleteFile,
    loadFiles,
    resetFiles,
    error
  };
};
