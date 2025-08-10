import axios from 'axios';
import type { AxiosInstance, AxiosResponse } from 'axios';
import { isAxiosError, getErrorMessage } from '../types/error';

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

export interface UploadFileRequest {
  filename: string;
  content: string;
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
  private readonly maxRetries = 3;
  private readonly defaultTimeout = 60000;

  constructor() {
    this.baseURL = import.meta.env.VITE_API_BASE_URL || 
      'https://e20lez8qwh.execute-api.ap-northeast-2.amazonaws.com';
    const timeout = Number(import.meta.env.VITE_API_TIMEOUT) || this.defaultTimeout;

    console.log(`[API] Initializing API client with URL: ${this.baseURL}, timeout: ${timeout}ms`);

    this.client = this.createHttpClient(timeout);
  }

  private createHttpClient(timeout: number): AxiosInstance {
    const client = axios.create({
      baseURL: this.baseURL,
      timeout,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors(client);
    return client;
  }

  private setupInterceptors(client: AxiosInstance): void {
    client.interceptors.request.use(
      (config) => {
        console.log(`[API] ${config.method?.toUpperCase()} ${config.url}`);
        return config;
      },
      (error) => {
        console.error('[API] Request error:', error);
        return Promise.reject(error);
      }
    );

    client.interceptors.response.use(
      (response: AxiosResponse) => {
        console.log(`[API] Response ${response.status}:`, response.data);
        return response;
      },
      (error) => {
        const errorMessage = getErrorMessage(error);
        console.error('[API] Response error:', errorMessage);
        this.handleResponseError(error);
        return Promise.reject(error);
      }
    );
  }

  private handleResponseError(error: unknown): void {
    if (isAxiosError(error)) {
      switch (error.response?.status) {
        case 410:
          console.log('[API] Session expired');
          break;
        case 404:
          console.log('[API] Session not found');
          break;
      }
    }
  }

  private async withRetry<T>(operation: () => Promise<T>, operationName: string): Promise<T> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        console.log(`[API] ${operationName} - attempt ${attempt}/${this.maxRetries}`);
        const result = await operation();
        console.log(`[API] ${operationName} successful on attempt ${attempt}`);
        return result;
      } catch (error) {
        lastError = error;
        const errorMessage = getErrorMessage(error);
        console.error(`[API] ${operationName} attempt ${attempt} failed:`, errorMessage);

        if (attempt < this.maxRetries) {
          const delayMs = Math.pow(2, attempt - 1) * 1000;
          console.log(`[API] Retrying in ${delayMs}ms...`);
          await this.delay(delayMs);
        }
      }
    }

    throw new Error(
      getErrorMessage(lastError) || `Failed to ${operationName.toLowerCase()} after multiple attempts`
    );
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private handleApiError(error: unknown, fallbackMessage: string): Error {
    if (isAxiosError(error)) {
      switch (error.response?.status) {
        case 410:
          return new Error('Session expired');
        case 404:
          return new Error('Session not found');
        default:
          return new Error(getErrorMessage(error) || fallbackMessage);
      }
    }
    return new Error(getErrorMessage(error) || fallbackMessage);
  }

  private readFileAsBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      
      reader.onload = () => {
        const base64Content = reader.result as string;
        const base64Data = base64Content.split(',')[1];
        resolve(base64Data);
      };
      
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  }

  async createSession(): Promise<SessionResponse> {
    return this.withRetry(
      () => this.client.post<SessionResponse>('/api/session').then(response => response.data),
      'Creating session'
    );
  }

  async validateSession(sessionId: string): Promise<SessionValidationResponse> {
    try {
      const response = await this.client.get<SessionValidationResponse>(`/api/session/${sessionId}`);
      return response.data;
    } catch (error) {
      throw this.handleApiError(error, 'Failed to validate session');
    }
  }

  async deleteSession(sessionId: string): Promise<void> {
    try {
      await this.client.delete(`/api/session/${sessionId}`);
    } catch (error) {
      throw this.handleApiError(error, 'Failed to delete session');
    }
  }

  async uploadFile(sessionId: string, file: File): Promise<UploadFileResponse> {
    try {
      const base64Data = await this.readFileAsBase64(file);
      
      const requestBody: UploadFileRequest = {
        filename: file.name,
        content: base64Data
      };

      const response = await this.client.post<UploadFileResponse>(
        `/api/session/${sessionId}/files`,
        requestBody
      );

      return response.data;
    } catch (error) {
      throw this.handleApiError(error, 'Failed to upload file');
    }
  }

  async listFiles(sessionId: string): Promise<ListFilesResponse> {
    try {
      const response = await this.client.get<ListFilesResponse>(`/api/session/${sessionId}/files`);
      return response.data;
    } catch (error) {
      throw this.handleApiError(error, 'Failed to list files');
    }
  }

  async deleteFile(sessionId: string, fileId: string): Promise<void> {
    try {
      await this.client.delete(`/api/session/${sessionId}/files/${fileId}`);
    } catch (error) {
      throw this.handleApiError(error, 'Failed to delete file');
    }
  }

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
