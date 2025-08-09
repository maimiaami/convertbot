import axios from 'axios';
import type { AxiosInstance, AxiosResponse } from 'axios';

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

export interface ApiError {
  error: string;
  method?: string;
  path?: string;
}

class ApiClient {
  private client: AxiosInstance;
  private baseURL: string;

  constructor() {
    this.baseURL = 'https://e20lez8qwh.execute-api.ap-northeast-2.amazonaws.com';

    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: 30000,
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
        (error) => {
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
        (error) => {
          console.error('[API] Response error:', error.response?.data || error.message);

          // 특정 에러 처리
          if (error.response?.status === 410) {
            console.log('[API] Session expired');
          } else if (error.response?.status === 404) {
            console.log('[API] Session not found');
          }

          return Promise.reject(error);
        }
    );
  }

  // 새 세션 생성
  async createSession(): Promise<SessionResponse> {
    try {
      const response = await this.client.post<SessionResponse>('/api/session');
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.error || 'Failed to create session');
    }
  }

  // 세션 유효성 검증
  async validateSession(sessionId: string): Promise<SessionValidationResponse> {
    try {
      const response = await this.client.get<SessionValidationResponse>(`/api/session/${sessionId}`);
      return response.data;
    } catch (error: any) {
      if (error.response?.status === 410) {
        throw new Error('Session expired');
      } else if (error.response?.status === 404) {
        throw new Error('Session not found');
      }
      throw new Error(error.response?.data?.error || 'Failed to validate session');
    }
  }

  // 세션 삭제
  async deleteSession(sessionId: string): Promise<void> {
    try {
      await this.client.delete(`/api/session/${sessionId}`);
    } catch (error: any) {
      throw new Error(error.response?.data?.error || 'Failed to delete session');
    }
  }
}

// 싱글톤 인스턴스 export
export const apiClient = new ApiClient();
export default ApiClient;
