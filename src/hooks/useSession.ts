import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SessionData } from '../types/session';
import { isValidSessionId } from '../utils/sessionUtils';
import { useAppState } from './useAppHooks'; // 수정된 import
import { apiClient } from '../services/api';
import { getErrorMessage } from '../types/error';

export const useSession = (sessionId?: string) => {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const initializationRef = useRef(false); // 중복 초기화 방지
  const currentSessionIdRef = useRef<string | undefined>(sessionId); // 현재 세션 ID 추적

  const { state, setSession, clearSession, addError } = useAppState();
  const session = state.session;

  // sessionId 변경 감지
  useEffect(() => {
    if (currentSessionIdRef.current !== sessionId) {
      console.log('[Session] SessionId changed:', currentSessionIdRef.current, '->', sessionId);
      currentSessionIdRef.current = sessionId;

      // 현재 세션과 URL 세션이 같으면 초기화 건너뛰기
      if (session.id && session.id === sessionId && session.isValid) {
        console.log('[Session] URL sessionId matches current valid session, skipping initialization');
        setIsLoading(false);
        return;
      }

      initializationRef.current = false; // 새 세션 ID면 초기화 플래그 리셋
    }
  }, [sessionId, session.id, session.isValid]);

  // 새 세션 생성 (API 연동)
  const createNewSession = async (): Promise<string> => {
    try {
      console.log('[Session] Creating new session via API...');
      const response = await apiClient.createSession();

      const expiresAt = new Date(response.expiresAt * 1000); // Unix timestamp를 Date로 변환

      // Context에 세션 설정 (초기 프로젝트 상태 포함)
      setSession(
          response.sessionId,
          expiresAt,
          0,
          response.maxFiles,
          'setup', // 초기 상태
          {
            name: 'demo',
            springBootVersion: '4.0.0 (SNAPSHOT)',
            description: 'Demo project for Spring Boot',
            group: 'com.example',
            artifact: 'demo'
          }
      );

      console.log('[Session] New session created successfully:', response.sessionId);
      return response.sessionId;
    } catch (err: unknown) {
      const errorMessage = `Failed to create new session: ${getErrorMessage(err)}`;
      console.error('[Session]', errorMessage);
      setError(errorMessage);
      addError(errorMessage, 'network');
      throw err;
    }
  };

  // 기존 세션 검증 및 복원 (API 연동)
  const validateAndRestoreSession = async (sessionId: string): Promise<boolean> => {
    try {
      console.log('[Session] === Starting session validation ===');
      console.log('[Session] Target sessionId:', sessionId);
      console.log('[Session] SessionId format check...');

      if (!isValidSessionId(sessionId)) {
        console.log('[Session] ❌ Invalid session ID format:', sessionId);
        return false;
      }

      console.log('[Session] ✅ SessionId format is valid');
      console.log('[Session] Sending API validation request...');

      const response = await apiClient.validateSession(sessionId);

      console.log('[Session] API validation response:', {
        sessionId: response.sessionId,
        valid: response.valid,
        fileCount: response.fileCount,
        maxFiles: response.maxFiles,
        expiresAt: response.expiresAt,
        projectState: response.projectState,
        projectData: response.projectData
      });

      if (!response.valid) {
        console.log('[Session] ❌ Session is not valid according to API');
        return false;
      }

      console.log('[Session] ✅ Session is valid according to API');
      console.log('[Session] Restoring session state...');

      const expiresAt = new Date(response.expiresAt * 1000);

      // Context에 세션 설정 (프로젝트 상태 포함)
      setSession(
          response.sessionId,
          expiresAt,
          response.fileCount,
          response.maxFiles,
          response.projectState || 'setup',
          response.projectData || {
            name: 'demo',
            springBootVersion: '4.0.0 (SNAPSHOT)',
            description: 'Demo project for Spring Boot',
            group: 'com.example',
            artifact: 'demo'
          }
      );

      console.log('[Session] ✅ Session restored successfully:', {
        sessionId: response.sessionId,
        fileCount: response.fileCount,
        maxFiles: response.maxFiles,
        expiresAt: expiresAt.toISOString(),
        projectState: response.projectState,
        hasProjectData: !!response.projectData
      });

      return true;
    } catch (err: unknown) {
      const errorMessage = getErrorMessage(err);
      console.log('[Session] === Session validation failed ===');
      console.error('[Session] Error details:', errorMessage);

      if (errorMessage.includes('expired')) {
        console.log('[Session] Reason: Session expired');
        clearSession();
      } else if (errorMessage.includes('not found')) {
        console.log('[Session] Reason: Session not found');
      } else {
        console.log('[Session] Reason: Other error -', errorMessage);
      }

      return false;
    }
  };

  // 세션 초기화 (URL 기반 세션 복원 포함)
  useEffect(() => {
    if (initializationRef.current) {
      console.log('[Session] Initialization already in progress, skipping...');
      return;
    }

    // 현재 세션과 URL 세션이 같으면 초기화 건너뛰기
    if (session.id && session.id === sessionId && session.isValid) {
      console.log('[Session] Current session matches URL sessionId and is valid, skipping initialization');
      setIsLoading(false);
      return;
    }

    initializationRef.current = true;

    const initializeSession = async () => {
      console.log('[Session] ============ SESSION INITIALIZATION START ============');
      console.log('[Session] URL sessionId:', sessionId);
      console.log('[Session] Current app session:', session.id || 'None');

      setIsLoading(true);
      setError(null);

      try {
        // URL에 세션 ID가 있는 경우
        if (sessionId) {
          console.log('[Session] URL contains sessionId, attempting restoration...');

          const isValid = await validateAndRestoreSession(sessionId);

          if (isValid) {
            console.log('[Session] ✅ Successfully restored session from URL');
            return;
          } else {
            console.log('[Session] ❌ Failed to restore session, creating new one');
            const newSessionId = await createNewSession();
            console.log('[Session] Redirecting to new session:', newSessionId);
            navigate(`/CSV2Spring/${newSessionId}`, { replace: true });
            return;
          }
        }

        // URL에 세션 ID가 없는 경우 - 기존 세션이 있으면 유지
        if (session.id && session.isValid) {
          console.log('[Session] No URL sessionId but current session is valid, redirecting to current session');
          navigate(`/CSV2Spring/${session.id}`, { replace: true });
          return;
        }

        // 세션이 없으면 새로 생성
        console.log('[Session] No sessionId in URL and no valid session, creating new session...');
        const newSessionId = await createNewSession();
        console.log('[Session] Redirecting to new session:', newSessionId);
        navigate(`/CSV2Spring/${newSessionId}`, { replace: true });

      } catch (err: unknown) {
        const errorMessage = getErrorMessage(err);
        console.error('[Session] ❌ Session initialization error:', errorMessage);

        // 에러 발생 시에도 새 세션 생성 시도
        try {
          console.log('[Session] Attempting fallback session creation...');
          const newSessionId = await createNewSession();
          navigate(`/CSV2Spring/${newSessionId}`, { replace: true });
        } catch (createErr: unknown) {
          console.error('[Session] ❌ Fallback session creation failed:', getErrorMessage(createErr));
          setError('Unable to create session. Please check your connection.');
        }
      } finally {
        console.log('[Session] ============ SESSION INITIALIZATION END ============');
        setIsLoading(false);
      }
    };

    initializeSession();
  }, [sessionId, navigate]);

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
        addError('Session expired', 'network');

        // 새 세션 생성 및 리다이렉트
        createNewSession().then((newSessionId) => {
          navigate(`/CSV2Spring/${newSessionId}`, { replace: true });
        }).catch((err: unknown) => {
          console.error('Failed to create new session after expiry:', getErrorMessage(err));
        });
      }
    };

    // 30초마다 체크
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
    maxFiles: session.maxFiles,
    projectState: session.projectState || 'setup',
    projectData: session.projectData
  } : null;

  return {
    session: sessionData,
    isLoading,
    error,
    createNewSession,
    validateSession: validateAndRestoreSession
  };
};
