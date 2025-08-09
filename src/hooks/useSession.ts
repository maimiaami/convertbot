import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SessionData } from '../types/session';
import { isValidSessionId } from '../utils/sessionUtils';
import { useAppState } from './useAppState';
import { apiClient } from '../services/api';
import { getErrorMessage } from '../types/error';

export const useSession = (sessionId?: string) => {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const initializationRef = useRef(false); // 중복 초기화 방지

  const { state, setSession, clearSession, addError } = useAppState();
  const session = state.session;

  // 새 세션 생성 (API 연동)
  const createNewSession = async (): Promise<string> => {
    try {
      console.log('[Session] Creating new session via API...');
      const response = await apiClient.createSession();

      const expiresAt = new Date(response.expiresAt * 1000); // Unix timestamp를 Date로 변환

      // Context에 세션 설정
      setSession(response.sessionId, expiresAt, 0, response.maxFiles);

      // 로컬 스토리지에도 저장 (백업용)
      const sessionData: SessionData = {
        id: response.sessionId,
        createdAt: new Date(response.createdAt * 1000),
        expiresAt,
        isValid: true,
        fileCount: 0,
        maxFiles: response.maxFiles
      };
      localStorage.setItem(`session_${response.sessionId}`, JSON.stringify(sessionData));

      console.log('[Session] New session created:', response.sessionId);
      return response.sessionId;
    } catch (err: unknown) {
      const errorMessage = `Failed to create new session: ${getErrorMessage(err)}`;
      console.error('[Session]', errorMessage);
      setError(errorMessage);
      addError(errorMessage, 'session');
      throw err;
    }
  };

  // 기존 세션 검증 (API 연동)
  const validateSession = async (sessionId: string): Promise<boolean> => {
    try {
      if (!isValidSessionId(sessionId)) {
        console.log('[Session] Invalid session ID format:', sessionId);
        return false;
      }

      console.log('[Session] Validating session via API:', sessionId);
      const response = await apiClient.validateSession(sessionId);

      if (!response.valid) {
        console.log('[Session] Session is not valid');
        return false;
      }

      const expiresAt = new Date(response.expiresAt * 1000);

      // Context에 세션 설정
      setSession(response.sessionId, expiresAt, response.fileCount, response.maxFiles);

      // 로컬 스토리지에도 업데이트
      const sessionData: SessionData = {
        id: response.sessionId,
        createdAt: new Date(), // API에서 createdAt이 없으면 현재 시간
        expiresAt,
        isValid: response.valid,
        fileCount: response.fileCount,
        maxFiles: response.maxFiles
      };
      localStorage.setItem(`session_${sessionId}`, JSON.stringify(sessionData));

      console.log('[Session] Session validated successfully');
      return true;
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err);
      console.error('[Session] Session validation failed:', errorMessage);

      if (errorMessage.includes('expired')) {
        console.log('[Session] Session expired, will create new session');
        clearSession();
        localStorage.removeItem(`session_${sessionId}`);
      }

      return false;
    }
  };

  // 세션 초기화 (한 번만 실행되도록 개선)
  useEffect(() => {
    if (initializationRef.current) return; // 이미 초기화 중이면 중단
    initializationRef.current = true;

    const initializeSession = async () => {
      setIsLoading(true);
      setError(null);

      try {
        if (!sessionId) {
          console.log('[Session] No sessionId provided, creating new session');
          const newSessionId = await createNewSession();
          navigate(`/CSV2Spring/${newSessionId}`, { replace: true });
          return;
        }

        console.log('[Session] Validating existing session:', sessionId);
        const isValid = await validateSession(sessionId);

        if (!isValid) {
          console.log('[Session] Session invalid, creating new session');
          const newSessionId = await createNewSession();
          navigate(`/CSV2Spring/${newSessionId}`, { replace: true });
          return;
        }

        console.log('[Session] Session initialization completed');
      } catch (err: unknown) {
        const errorMessage = getErrorMessage(err);
        console.error('Session initialization error:', errorMessage);
        // 에러 발생 시에도 새 세션 생성 시도
        try {
          const newSessionId = await createNewSession();
          navigate(`/CSV2Spring/${newSessionId}`, { replace: true });
        } catch (createErr: unknown) {
          console.error('Failed to create fallback session:', getErrorMessage(createErr));
          setError('Unable to create session. Please check your connection.');
        }
      } finally {
        setIsLoading(false);
      }
    };

    initializeSession();
  }, [sessionId, navigate]); // sessionId가 변경될 때만 실행

  // 세션 만료 체크 (간격을 30초로 증가)
  useEffect(() => {
    if (!session.id || !session.expiresAt) return;

    const checkExpiry = () => {
      const now = new Date();
      const timeUntilExpiry = new Date(session.expiresAt!).getTime() - now.getTime();

      // 만료 10분 전부터 경고 로그
      if (timeUntilExpiry <= 10 * 60 * 1000 && timeUntilExpiry > 0) {
        console.log(`[Session] Warning: Session expires in ${Math.round(timeUntilExpiry / 1000 / 60)} minutes`);
      }

      if (timeUntilExpiry <= 0) {
        console.log('[Session] Session expired locally, creating new session');
        clearSession();
        setError('Session expired');
        addError('Session expired', 'session');

        // 새 세션 생성 및 리다이렉트
        createNewSession().then((newSessionId) => {
          navigate(`/CSV2Spring/${newSessionId}`, { replace: true });
        }).catch((err: unknown) => {
          console.error('Failed to create new session after expiry:', getErrorMessage(err));
        });
      }
    };

    // 30초마다 체크 (기존 5초에서 증가)
    const interval = setInterval(checkExpiry, 30000);
    return () => clearInterval(interval);
  }, [session.id, session.expiresAt, navigate, clearSession, addError]);

  // SessionData 형태로 반환 (기존 코드 호환성)
  const sessionData: SessionData | null = session.id ? {
    id: session.id,
    createdAt: new Date(), // 임시값
    expiresAt: session.expiresAt!,
    isValid: session.isValid,
    fileCount: session.fileCount,
    maxFiles: session.maxFiles
  } : null;

  return {
    session: sessionData,
    isLoading,
    error,
    createNewSession,
    validateSession
  };
};
