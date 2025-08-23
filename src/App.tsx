import React, {useEffect} from 'react';
import {BrowserRouter as Router, Route, Routes, useNavigate} from 'react-router-dom';
import {AppProvider} from './contexts/AppContext';
import {PopupProvider} from './components/PopupContext';
import {generateSessionId} from './utils/sessionUtils';

// Session page imports
import SessionPage from './pages/SessionPage';
import ChatBotSessionPage from './pages/ChatBotSessionPage';

// CSS imports
import './App.css';

// Constants
import { AppPrefix } from './config/AppConsts';

// 새 세션 생성 및 리디렉션 컴포넌트
const RedirectToNewSession: React.FC = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const newSessionId = generateSessionId();
    navigate(`/${AppPrefix.CSV2Spring}/${newSessionId}`, {replace: true});
  }, [navigate]);

  return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        flexDirection: 'column',
        gap: '1rem',
        backgroundColor: '#FFFDF8'
      }}>
        <div style={{fontSize: '1.2rem', color: '#8b7355'}}>
          Creating new session...
        </div>
        <div style={{
          width: '50px',
          height: '50px',
          border: '3px solid #f3f3f3',
          borderTop: '3px solid #FCA847',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite'
        }}/>
      </div>
  );
};

// 새 세션 생성 및 리디렉션 컴포넌트
const RedirectToNewChatBotSession: React.FC = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const newSessionId = generateSessionId();
    console.log("Redirecting to new Chat bot session:", newSessionId);
    navigate(`/${AppPrefix.ChatBot}/${newSessionId}`, {replace: true});
  }, [navigate]);

  return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        flexDirection: 'column',
        gap: '1rem',
        backgroundColor: '#FFFDF8'
      }}>
        <div style={{fontSize: '1.2rem', color: '#8b7355'}}>
          Creating new session...
        </div>
        <div style={{
          width: '50px',
          height: '50px',
          border: '3px solid #f3f3f3',
          borderTop: '3px solid #FCA847',
          borderRadius: '50%',
          animation: 'spin 1s linear infinite'
        }}/>
      </div>
  );
};

function App() {
  return (
      <AppProvider>
        <PopupProvider>
          <Router>
            <Routes>
              {/* App 컴포넌트 내 라우팅 설정 */}

              {/* 루트 경로 - 새 세션으로 리디렉션 */}
              <Route path="/" element={<RedirectToNewSession/>}/>

              {/* New Chat bot - 새 세션으로 리디렉션 */}
              <Route path={`/${AppPrefix.ChatBot}`} element={<RedirectToNewChatBotSession/>}/>
              <Route path={`/${AppPrefix.ChatBot}/:sessionId`} element={<ChatBotSessionPage/>}/>

              {/* CSV2Spring 경로 - 새 세션으로 리디렉션 */}
              <Route path={`/${AppPrefix.CSV2Spring}`} element={<RedirectToNewSession/>}/>

              {/* 세션 페이지 - 유일한 실제 페이지 */}
              <Route path={`/${AppPrefix.CSV2Spring}/:sessionId`} element={<SessionPage/>}/>

              {/* 모든 잘못된 경로 - 새 세션으로 리디렉션 */}
              <Route path="*" element={<RedirectToNewSession/>}/>
            </Routes>
          </Router>
        </PopupProvider>
      </AppProvider>
  );
}

export default App;
