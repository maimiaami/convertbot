import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SessionData } from '../types/session';
import { generateSessionId, isValidSessionId, getSessionExpiryTime } from '../utils/sessionUtils';

export const useSession = (sessionId?: string) => {
  const [session, setSession] = useState<SessionData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  // 새 세션 생성
  const createNewSession = async (): Promise<string> => {
    try {
      const newSessionId = generateSessionId();

      // TODO: 실제로는 API 호출
      // const response = await apiClient.post('/api/session', { sessionId: newSessionId });

      // 임시로 로컬 상태로 처리
      const newSession: SessionData = {
        id: newSessionId,
        createdAt: new Date(),
        expiresAt: getSessionExpiryTime(),
        isValid: true,
        fileCount: 0,
        maxFiles: 20
      };

      setSession(newSession);
      return newSessionId;
    } catch (err) {
      setError('Failed to create new session');
      throw err;
    }
  };

  // 기존 세션 검증
  const validateSession = async (sessionId: string): Promise<boolean> => {
    try {
      if (!isValidSessionId(sessionId)) {
        return false;
      }

      // TODO: 실제로는 API 호출
      // const response = await apiClient.get(`/api/session/${sessionId}`);

      // 임시로 로컬 스토리지에서 확인
      const savedSession = localStorage.getItem(`session_${sessionId}`);
      if (!savedSession) {
        return false;
      }

      const sessionData: SessionData = JSON.parse(savedSession);
      const now = new Date();

      if (now > new Date(sessionData.expiresAt)) {
        // 세션 만료
        localStorage.removeItem(`session_${sessionId}`);
        return false;
      }

      setSession(sessionData);
      return true;
    } catch (err) {
      console.error('Error:', err);
      setError('Failed to validate session');
      return false;
    }
  };

  // 세션 초기화
  useEffect(() => {
    const initializeSession = async () => {
      setIsLoading(true);
      setError(null);

      try {
        if (!sessionId) {
          // sessionId가 없으면 새 세션 생성 후 리디렉션
          const newSessionId = await createNewSession();
          navigate(`/CSV2Spring/${newSessionId}`, { replace: true });
          return;
        }

        // sessionId가 있으면 검증
        const isValid = await validateSession(sessionId);

        if (!isValid) {
          // 유효하지 않으면 새 세션 생성 후 리디렉션
          const newSessionId = await createNewSession();
          navigate(`/CSV2Spring/${newSessionId}`, { replace: true });
          return;
        }

        // 유효한 세션이면 로컬 스토리지에 저장 (임시)
        if (session) {
          localStorage.setItem(`session_${sessionId}`, JSON.stringify(session));
        }

      } catch (err) {
        console.error('Session initialization error:', err);
      } finally {
        setIsLoading(false);
      }
    };

    initializeSession();
  }, [sessionId, navigate]);

  // 세션 만료 체크 (5초마다)
  useEffect(() => {
    if (!session) return;

    const checkExpiry = () => {
      const now = new Date();
      if (now > new Date(session.expiresAt)) {
        setSession(null);
        setError('Session expired');
        const newSessionId = generateSessionId();
        navigate(`/CSV2Spring/${newSessionId}`, { replace: true });
      }
    };

    const interval = setInterval(checkExpiry, 5000);
    return () => clearInterval(interval);
  }, [session, navigate]);

  return {
    session,
    isLoading,
    error,
    createNewSession,
    validateSession
  };
};
