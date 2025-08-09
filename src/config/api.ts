import axios from 'axios';
import type { AxiosInstance, AxiosResponse } from 'axios';
import { isAxiosError, getErrorMessage } from '../types/error';

// API 응답 타입 정의
export interface SessionResponse {
  sessionId: string;
  expiresAt: number;
  createdAt: number;
  maxFiles: number;
}

export interface SessionValidationResponse {
  sessionId: string;
  valid: boolean;
  expiresAt: number;
  fileCount: number;
  maxFiles: number;
}

// 파일 업로드 관련 타입들
export interface UploadFileRequest {
  filename: string;
  content: string; // base64 encoded
}

export interface UploadFileResponse {
  fileId: string;
  filename: string;
  s3Key: string;
  size: number;
  contentType: string;
  uploadedAt: string;
  sessionId: string;
  newFileCount: number;
}

export interface FileInfo {
  fileId: string;
  filename: string;
  s3Key: string;
  size: number;
  lastModified: string;
  contentType: string;
}

export interface ListFilesResponse {
  sessionId: string;
  files: FileInfo[];
  totalFiles: number;
}

export interface ApiError {
  error: string;
  method?: string;
  path?: string;
}

class ApiClient {
  private client: AxiosInstance;
  private baseURL: string;

  constructor() {
    // 환경 변수에서 API URL과 타임아웃 가져오기
    this.baseURL = import.meta.env.VITE_API_BASE_URL || 'https://e20lez8qwh.execute-api.ap-northeast-2.amazonaws.com';
    // 타임아웃을 60초로 증가 (세션 생성 시 충분한 대기 시간 확보)
    const timeout = Number(import.meta.env.VITE_API_TIMEOUT) || 60000;

    console.log(`[API] Initializing API client with URL: ${this.baseURL}, timeout: ${timeout}ms`);

    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: timeout,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // 요청 인터셉터
    this.client.interceptors.request.use(
        (config) => {
          console.log(`[API] ${config.method?.toUpperCase()} ${config.url}`);
          return config;
        },
        (error: unknown) => {
          console.error('[API] Request error:', error);
          return Promise.reject(error);
        }
    );

    // 응답 인터셉터
    this.client.interceptors.response.use(
        (response: AxiosResponse) => {
          console.log(`[API] Response ${response.status}:`, response.data);
          return response;
        },
        (error: unknown) => {
          const errorMessage = getErrorMessage(error);
          console.error('[API] Response error:', errorMessage);

          // 특정 에러 처리
          if (isAxiosError(error)) {
            if (error.response?.status === 410) {
              console.log('[API] Session expired');
            } else if (error.response?.status === 404) {
              console.log('[API] Session not found');
            }
          }

          return Promise.reject(error);
        }
    );
  }

  // 새 세션 생성 (재시도 로직 추가)
  async createSession(): Promise<SessionResponse> {
    const maxRetries = 3;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`[API] Creating session - attempt ${attempt}/${maxRetries}`);
        const response = await this.client.post<SessionResponse>('/api/session');
        console.log(`[API] Session created successfully on attempt ${attempt}`);
        return response.data;
      } catch (error: unknown) {
        lastError = error;
        const errorMessage = getErrorMessage(error);
        console.error(`[API] Session creation attempt ${attempt} failed:`, errorMessage);

        if (attempt < maxRetries) {
          // 지수 백오프: 1초, 2초, 4초 대기
          const delayMs = Math.pow(2, attempt - 1) * 1000;
          console.log(`[API] Retrying in ${delayMs}ms...`);
          await new Promise(resolve => setTimeout(resolve, delayMs));
        }
      }
    }

    throw new Error(getErrorMessage(lastError) || 'Failed to create session after multiple attempts');
  }

  // 세션 유효성 검증
  async validateSession(sessionId: string): Promise<SessionValidationResponse> {
    try {
      const response = await this.client.get<SessionValidationResponse>(`/api/session/${sessionId}`);
      return response.data;
    } catch (error: unknown) {
      if (isAxiosError(error)) {
        if (error.response?.status === 410) {
          throw new Error('Session expired');
        } else if (error.response?.status === 404) {
          throw new Error('Session not found');
        }
      }
      throw new Error(getErrorMessage(error) || 'Failed to validate session');
    }
  }

  // 세션 삭제
  async deleteSession(sessionId: string): Promise<void> {
    try {
      await this.client.delete(`/api/session/${sessionId}`);
    } catch (error: unknown) {
      throw new Error(getErrorMessage(error) || 'Failed to delete session');
    }
  }

  // 파일 업로드
  async uploadFile(sessionId: string, file: File): Promise<UploadFileResponse> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const base64Content = reader.result as string;
          const base64Data = base64Content.split(',')[1]; // "data:*/*;base64," 부분 제거

          const requestBody: UploadFileRequest = {
            filename: file.name,
            content: base64Data
          };

          const response = await this.client.post<UploadFileResponse>(
              `/api/session/${sessionId}/files`,
              requestBody
          );

          resolve(response.data);
        } catch (error: unknown) {
          reject(new Error(getErrorMessage(error)));
        }
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  }

  // 파일 목록 조회
  async listFiles(sessionId: string): Promise<ListFilesResponse> {
    const response = await this.client.get<ListFilesResponse>(`/api/session/${sessionId}/files`);
    return response.data;
  }

  // 파일 삭제
  async deleteFile(sessionId: string, fileId: string): Promise<void> {
    await this.client.delete(`/api/session/${sessionId}/files/${fileId}`);
  }

  // 현재 설정 확인용 (디버깅)
  getConfig() {
    return {
      baseURL: this.baseURL,
      fullURL: this.client.defaults.baseURL,
      timeout: this.client.defaults.timeout
    };
  }
}

// 싱글톤 인스턴스 export
export const apiClient = new ApiClient();
export default ApiClient;
