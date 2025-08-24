import axios from 'axios';
import type { AxiosInstance, AxiosResponse } from 'axios';
import { isAxiosError, getErrorMessage } from '../types/error';
import type { ProjectState } from '../types/session';

export interface SessionResponse {
  sessionId: string;
  expiresAt: number;
  createdAt: number;
  maxFiles: number;
  downloadUrl: string;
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
  downloadUrl?: string;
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

export interface GenerateProjectResponse {
  message: string;
  status: 'generating' | 'completed' | 'failed';
  sessionId: string;
  downloadUrl?: string;
  projectName?: string;
}

export interface ProjectStatusResponse {
  status: 'generating' | 'completed' | 'failed';
  message: string;
  downloadUrl?: string;
  projectName?: string;
  error?: string;
}

class ApiClient {
  private client: AxiosInstance;
  private baseURL: string;
  private sessionCreationPromise: Promise<SessionResponse> | null = null;
  private sessionValidationPromises: Map<string, Promise<SessionValidationResponse>> = new Map();
  private pollingControllers: Map<string, AbortController> = new Map();
  
  private readonly maxRetries = 3;
  private readonly defaultTimeout = 60000;
  private readonly defaultPollingInterval = 2000;
  private readonly maxPollingDuration = 300000;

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

  private async delay(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new Error('Operation cancelled'));
        return;
      }

      const timeout = setTimeout(resolve, ms);
      
      const cleanup = () => {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', cleanup);
      };

      if (signal) {
        signal.addEventListener('abort', () => {
          cleanup();
          reject(new Error('Operation cancelled'));
        });
      }

      setTimeout(() => {
        cleanup();
        resolve();
      }, ms);
    });
  }

  private async withRetry<T>(
    operation: () => Promise<T>, 
    operationName: string,
    maxRetries: number = this.maxRetries
  ): Promise<T> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`[API] ${operationName} - attempt ${attempt}/${maxRetries}`);
        const result = await operation();
        console.log(`[API] ${operationName} successful on attempt ${attempt}`);
        return result;
      } catch (error) {
        lastError = error;
        const errorMessage = getErrorMessage(error);
        console.error(`[API] ${operationName} attempt ${attempt} failed:`, errorMessage);

        if (attempt < maxRetries) {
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

  private async withDuplicationPrevention<T>(
    promiseMap: Map<string, Promise<T>>,
    key: string,
    operation: () => Promise<T>,
    operationName: string
  ): Promise<T> {
    if (promiseMap.has(key)) {
      console.log(`[API] ${operationName} already in progress for:`, key, 'returning existing promise');
      return promiseMap.get(key)!;
    }

    const promise = operation();
    promiseMap.set(key, promise);

    try {
      return await promise;
    } finally {
      promiseMap.delete(key);
    }
  }

  async createSession(): Promise<SessionResponse> {
    if (this.sessionCreationPromise) {
      console.log('[API] Session creation already in progress, returning existing promise');
      return this.sessionCreationPromise;
    }

    this.sessionCreationPromise = this.withRetry(
      () => this.client.post<SessionResponse>('/api/session').then(response => response.data),
      'Creating session'
    );

    try {
      return await this.sessionCreationPromise;
    } finally {
      this.sessionCreationPromise = null;
    }
  }

  async validateSession(sessionId: string): Promise<SessionValidationResponse> {
    return this.withDuplicationPrevention(
      this.sessionValidationPromises,
      sessionId,
      async () => {
        try {
          console.log('[API] Validating session:', sessionId);
          const response = await this.client.get<SessionValidationResponse>(`/api/session/${sessionId}`);
          console.log('[API] Session validation successful:', sessionId);
          return response.data;
        } catch (error) {
          console.error('[API] Session validation failed:', sessionId, getErrorMessage(error));
          throw this.handleApiError(error, 'Failed to validate session');
        }
      },
      'Session validation'
    );
  }

  async updateSessionState(
    sessionId: string,
    request: UpdateSessionStateRequest
  ): Promise<void> {
    console.log('[API] Updating session state:', sessionId, request.projectState);

    try {
      await this.client.patch(`/api/session/${sessionId}/state`, request);
      console.log('[API] Session state updated successfully');
    } catch (error) {
      console.error('[API] Failed to update session state:', getErrorMessage(error));
      throw this.handleApiError(error, 'Failed to update session state');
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

  async generateProject(sessionId: string): Promise<GenerateProjectResponse> {
    try {
      console.log('[API] Starting project generation:', sessionId);
      const response = await this.client.post<GenerateProjectResponse>(`/api/session/${sessionId}/generate`);
      console.log('[API] Project generation started:', response.data);
      return response.data;
    } catch (error) {
      console.error('[API] Failed to start project generation:', getErrorMessage(error));
      throw this.handleApiError(error, 'Failed to start project generation');
    }
  }

  async waitForProjectCompletion(
    sessionId: string,
    onStatusUpdate?: (status: ProjectStatusResponse) => void,
    pollingInterval: number = this.defaultPollingInterval,
    maxDuration: number = this.maxPollingDuration
  ): Promise<ProjectStatusResponse> {
    this.stopPolling(sessionId);

    const controller = new AbortController();
    this.pollingControllers.set(sessionId, controller);

    const startTime = Date.now();

    try {
      while (!controller.signal.aborted) {
        if (Date.now() - startTime > maxDuration) {
          throw new Error('Project generation timeout');
        }

        try {
          const sessionData = await this.validateSession(sessionId);
          
          const status: ProjectStatusResponse = {
            status: sessionData.projectState as 'generating' | 'completed' | 'failed',
            message: `Project is ${sessionData.projectState}`,
            downloadUrl: sessionData.downloadUrl,
            projectName: sessionData.projectData?.name
          };

          if (onStatusUpdate) {
            onStatusUpdate(status);
          }

          console.log(`[API] Project status for ${sessionId}:`, status.status);

          if (status.status === 'completed') {
            console.log(`[API] Project generation completed successfully for ${sessionId}`);
            return status;
          }

          if (status.status === 'failed') {
            console.log(`[API] Project generation failed for ${sessionId}`);
            throw new Error('Project generation failed');
          }

          await this.delay(pollingInterval, controller.signal);

        } catch (error) {
          if (error instanceof Error && error.message === 'Operation cancelled') {
            throw error;
          }

          console.error('[API] Error during status check:', getErrorMessage(error));
          
          if (isAxiosError(error) && (error.response?.status === 404 || error.response?.status === 410)) {
            throw new Error('Session no longer valid');
          }

          await this.delay(pollingInterval, controller.signal);
        }
      }

      throw new Error('Polling was cancelled');

    } finally {
      this.pollingControllers.delete(sessionId);
    }
  }

  stopPolling(sessionId: string): void {
    const controller = this.pollingControllers.get(sessionId);
    if (controller) {
      console.log(`[API] Stopping polling for session: ${sessionId}`);
      controller.abort();
      this.pollingControllers.delete(sessionId);
    }
  }

  stopAllPolling(): void {
    console.log(`[API] Stopping all active polling (${this.pollingControllers.size} sessions)`);
    for (const [sessionId, controller] of this.pollingControllers) {
      controller.abort();
      console.log(`[API] Stopped polling for session: ${sessionId}`);
    }
    this.pollingControllers.clear();
  }

  async generateProjectAndWait(
    sessionId: string,
    onStatusUpdate?: (status: ProjectStatusResponse) => void,
    pollingInterval?: number,
    maxDuration?: number
  ): Promise<ProjectStatusResponse> {
    const generateResponse = await this.generateProject(sessionId);
    
    if (generateResponse.status === 'completed') {
      return {
        status: 'completed',
        message: generateResponse.message,
        downloadUrl: generateResponse.downloadUrl,
        projectName: generateResponse.projectName
      };
    }

    if (generateResponse.status === 'failed') {
      throw new Error(generateResponse.message || 'Project generation failed');
    }

    return await this.waitForProjectCompletion(
      sessionId,
      onStatusUpdate,
      pollingInterval,
      maxDuration
    );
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
