import React from 'react';
import { useParams } from 'react-router-dom';
import { useSession } from '../hooks/useSession';
// import Header from '../components/Header';
// import MainContent from '../components/MainContent';
// import Footer from '../components/Footer';
import ChatBot from '../pages/ChatBot';
import PopupManager from '../components/PopupManager';
import { AppPrefix } from '../config/AppConsts';

const ChatBotSessionPage: React.FC = () => {
  const params = useParams();
  const sessionId = params.sessionId;

  const { session, isLoading, error } = useSession(sessionId, AppPrefix.ChatBot);

  if (isLoading) {
    return (
      <div className="session-loading">
        <div className="session-loading-text">
          Loading session...
        </div>
        <div className="session-loading-spinner" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="session-error">
        <h2>Session Error</h2>
        <p>{error}</p>
        <p className="session-error-subtext">
          Redirecting to new session...
        </p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="session-not-found">
        Session not found. Redirecting...
      </div>
    );
  }

  return (
    <div className="ChatBotApp">
      <ChatBot/>

      {/* 팝업 매니저를 App 레벨에서 렌더링 */}
      <PopupManager />

      {/* 개발용 세션 정보 표시 (나중에 제거) */}
      {/* <div className="session-info">
        Session: {session.id}<br />
        Expires: {new Date(session.expiresAt).toLocaleTimeString()}<br />
        Files: {session.fileCount}/{session.maxFiles}<br />
      </div> */}
    </div>
  );
};

export default ChatBotSessionPage;
