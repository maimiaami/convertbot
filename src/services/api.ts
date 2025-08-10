import axios from 'axios';
import type { AxiosInstance, AxiosResponse } from 'axios';
import { isAxiosError, getErrorMessage } from '../types/error';
import type { ProjectState } from '../types/session';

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
  projectState: ProjectState;
  projectData?: {
    name: string;
    springBootVersion: string;
    description: string;
    group: string;
    artifact: string;
    projectStructure?: string;
  };
  downloadUrl?: string; // 🔄 추가된 필드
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

export interface UpdateSessionStateRequest {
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

// 🆕 새로 추가된 타입
export interface GenerateProjectResponse {
  message: string;
  status: 'generating' | 'completed' | 'failed';
  sessionId: string;
  downloadUrl?: string;
  projectName?: string;
}

class ApiClient {
  private client: AxiosInstance;
  private baseURL: string;
  private sessionCreationPromise: Promise<SessionResponse> | null = null; // 세션 생성 중복 방지용
  private sessionValidationPromises: Map<string, Promise<SessionValidationResponse>> = new Map(); // 세션 검증 중복 방지용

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

  // 새 세션 생성 (중복 호출 방지)
  async createSession(): Promise<SessionResponse> {
    // 이미 세션 생성 중이면 기존 Promise 반환
    if (this.sessionCreationPromise) {
      console.log('[API] Session creation already in progress, returning existing promise');
      return this.sessionCreationPromise;
    }

    // 새로운 세션 생성 Promise 생성
    this.sessionCreationPromise = this.performSessionCreation();

    try {
      const result = await this.sessionCreationPromise;
      return result;
    } finally {
      // 완료 후 Promise 초기화 (성공/실패 관계없이)
      this.sessionCreationPromise = null;
    }
  }

  // 실제 세션 생성 로직 (재시도 포함)
  private async performSessionCreation(): Promise<SessionResponse> {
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

  // 세션 유효성 검증 (중복 호출 방지)
  async validateSession(sessionId: string): Promise<SessionValidationResponse> {
    // 이미 같은 세션에 대해 검증 중이면 기존 Promise 반환
    if (this.sessionValidationPromises.has(sessionId)) {
      console.log('[API] Session validation already in progress for:', sessionId, 'returning existing promise');
      return this.sessionValidationPromises.get(sessionId)!;
    }

    // 새로운 세션 검증 Promise 생성
    const validationPromise = this.performSessionValidation(sessionId);
    this.sessionValidationPromises.set(sessionId, validationPromise);

    try {
      const result = await validationPromise;
      return result;
    } finally {
      // 완료 후 Promise 제거 (성공/실패 관계없이)
      this.sessionValidationPromises.delete(sessionId);
    }
  }

  // 실제 세션 검증 로직
  private async performSessionValidation(sessionId: string): Promise<SessionValidationResponse> {
    try {
      console.log('[API] Validating session:', sessionId);
      const response = await this.client.get<SessionValidationResponse>(`/api/session/${sessionId}`);
      console.log('[API] Session validation successful:', sessionId);
      return response.data;
    } catch (error: unknown) {
      console.error('[API] Session validation failed:', sessionId, getErrorMessage(error));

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

  // 세션 상태 업데이트
  async updateSessionState(
      sessionId: string,
      request: UpdateSessionStateRequest
  ): Promise<void> {
    console.log('[API] Updating session state:', sessionId, request.projectState);

    try {
      await this.client.patch(`/api/session/${sessionId}/state`, request);
      console.log('[API] Session state updated successfully');
    } catch (error: unknown) {
      console.error('[API] Failed to update session state:', getErrorMessage(error));
      throw new Error(`Failed to update session state: ${getErrorMessage(error)}`);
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

  // 🆕 새로 추가된 메서드
  async generateProject(sessionId: string): Promise<GenerateProjectResponse> {
    try {
      console.log('[API] Starting project generation:', sessionId);
      const response = await this.client.post<GenerateProjectResponse>(`/api/session/${sessionId}/generate`);
      console.log('[API] Project generation started:', response.data);
      return response.data;
    } catch (error: unknown) {
      console.error('[API] Failed to start project generation:', getErrorMessage(error));
      throw new Error(`Failed to start project generation: ${getErrorMessage(error)}`);
    }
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

export const apiClient = new ApiClient();
export default ApiClient;
