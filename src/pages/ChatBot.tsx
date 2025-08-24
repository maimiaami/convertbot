/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useState, useCallback, useRef, type FormEvent } from 'react';
import type { ProjectState } from '../types/session';
import { useSession } from '../hooks/useSession';
import { useFileUpload } from '../hooks/useFileUpload';
import { usePopup } from './../components/PopupContext';
import { getErrorMessage } from '../types/error';
import { AppPrefix } from '../config/AppConsts';
import { apiClient } from '../services/api';
import './ChatBot.css'
import { useNavigate } from 'react-router-dom';

interface ChatMessage {
  role: 'user' | 'model';
  parts: { text: string, code?: string, download?:string, type: 'code' | 'text' | 'download' }[];
}

interface ProjectData {
  name: string;
  springBootVersion: string;
  description: string;
  group: string;
  artifact: string;
  projectStructure?: string;
}

const DEFAULT_PROJECT_DATA: ProjectData = {
  name: 'demo',
  springBootVersion: '4.0.0 (SNAPSHOT)',
  description: 'Demo project for Spring Boot',
  group: 'com.example',
  artifact: 'demo'
};

function ChatBot() {
  const navigate = useNavigate();
  const params = new URLSearchParams(window.location.search);
  const sessionId = params.get('sessionId') || '';

  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([
    { role: 'model', parts: [{ text: "Hello! I'm ConvertBot. How can I help you today?", type: "text" }] }
  ]);

  const [userInput, setUserInput] = useState('');

  const [isLoading, setIsLoading] = useState(false);

  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);

  const [packageName, setPackageName] = useState('com.example.demo');

  const [projectState, setProjectState] = useState<ProjectState>('setup');
  const [projectData, setProjectData] = useState<ProjectData>(DEFAULT_PROJECT_DATA);
  const [projectStructure, setProjectStructure] = useState('');
  //const [downloadUrl, setDownloadUrl] = useState('');
  //const [errorMessage, setErrorMessage] = useState('');
  const [isStateLoaded, setIsStateLoaded] = useState(false);
  
  const { session, isLoading: isSessionLoading } = useSession(sessionId, AppPrefix.ChatBot);
  const { 
      uploadedFiles, 
      //isUploading, 
      //isLoadingFiles, 
      uploadFile, 
      deleteFile, 
      loadFiles, 
      resetFiles 
    } = useFileUpload();
  const { addPopup } = usePopup();

  const showPopup = useCallback((message: string, type: 'error' | 'warning' | 'info' = 'error') => {
      addPopup(message, type);
    }, [addPopup]);
  
  const chatHistoryRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  {/* To track if user has interacted */}
  const userHasInteracted = chatHistory.some(msg => msg.role === 'user');

  // Scroll to the bottom of the chat history when new messages are added
  useEffect(() => {
    if (chatHistoryRef.current) {
      chatHistoryRef.current.scrollTop = chatHistoryRef.current.scrollHeight;
    }
  }, [chatHistory]);

  const clearPolling = useCallback(() => {
    if (session?.id) {
      apiClient.stopPolling(session.id);
    }
  }, [session?.id]);

  const addModelMessage = useCallback((message: string) => {
    setChatHistory(prev => [
      ...prev,
      { role: 'model', parts: [{ text: message, type: 'text' }] }
    ]);
  }, []);

  const addModelDownloadURL = useCallback((msg:string, url: string) => {
    setChatHistory(prev => [
      ...prev,
      { role: 'model', parts: [
          { text: msg, type: 'text' },
          { text: '', download: url, type: 'download' }
        ]
      }
    ]);
  }, []);

  const addModelCode = useCallback((msg:string, code: string) => {
    setChatHistory(prev => [
      ...prev,
      { role: 'model', parts: [
          { text: msg, type: 'text' },
          { text: '', code: code, type: 'code' }
        ]
      }
    ]);
  }, []);

  const handleFileUpload = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!session?.id) {
      showPopup('Session is not ready. Please try again in a moment.', 'error');
      return;
    }

    if (projectState !== 'setup') {
      //showPopup('Cannot add files after project generation has started.', 'warning');
      addModelMessage('✖ Cannot add files after project generation has started.');
      return;
    }

    const files = Array.from(event.target.files || []);
    const csvFiles = files.filter(file => file.name.toLowerCase().endsWith('.csv'));

    if (csvFiles.length === 0) {
      //showPopup('Only CSV files can be uploaded.', 'warning');
      addModelMessage('✖ Only CSV files can be uploaded.');
      return;
    }

    const totalFiles = uploadedFiles.length + csvFiles.length;
    if (totalFiles > (session.maxFiles || 20)) {
      showPopup(
        `Maximum ${session.maxFiles || 20} files can be uploaded.\nCurrent: ${uploadedFiles.length} files, Adding: ${csvFiles.length} files`,
        'error'
      );
      return;
    }

    for (const file of csvFiles) {
      try {
        await uploadFile(session.id, file);
        //showPopup(`${file.name} file uploaded successfully.`, 'info');
        addModelMessage(`✔ ${file.name} file uploaded successfully.`);
      } catch (error: unknown) {
        console.error('Upload error:', error);
        //showPopup(`Failed to upload ${file.name}: ${getErrorMessage(error)}`, 'error');
        addModelMessage(`✖ Failed to upload ${file.name}: ${getErrorMessage(error)}`);
      }
    }

    event.target.value = '';
  }, [session, projectState, uploadedFiles.length, uploadFile, showPopup]);

  const handleRemoveFile = useCallback(async (indexToRemove: number) => {
    if (!session?.id) {
      showPopup('Session is not ready.', 'error');
      return;
    }

    if (projectState !== 'setup') {
      // showPopup('Cannot delete files after project generation has started.', 'warning');
      addModelMessage('✖ Cannot delete files after project generation has started.');
      return;
    }

    const fileToRemove = uploadedFiles[indexToRemove];
    if (!fileToRemove) {
      //showPopup('File to delete not found.', 'error');
      addModelMessage('✖ File to delete not found.');
      return;
    }

    try {
      await deleteFile(session.id, fileToRemove.fileId);
      //showPopup(`${fileToRemove.filename} file removed.`, 'info');
      addModelMessage(`✔ ${fileToRemove.filename} file removed.`);
    } catch (error: unknown) {
      console.error('Delete error:', error);
      //showPopup(`Failed to delete file: ${getErrorMessage(error)}`, 'error');
      addModelMessage(`✖ Failed to delete file: ${getErrorMessage(error)}`);
    }
  }, [session?.id, projectState, uploadedFiles, deleteFile, showPopup]);
  
  // Handle project download
  const handleDownload = useCallback((dlUrl: string) => {
    if (!dlUrl) {
      showPopup('Download URL is not ready.', 'error');
      return;
    }

    const link = document.createElement('a');
    link.href = dlUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';

    try {
      const urlObj = new URL(dlUrl);
      const pathParts = urlObj.pathname.split('/');
      const filename = pathParts[pathParts.length - 1] || `${projectData.artifact}-project.zip`;
      link.download = filename;
    } catch {
      link.download = `${projectData.artifact}-project.zip`;
    }

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    //showPopup('Starting project download.', 'info');
    addModelMessage('✔ Starting project download...');
  }, [projectData.artifact, showPopup]);

  
  const validateProjectSettings = useCallback((): string[] => {
    const errors: string[] = [];
    return errors;
  }, [uploadedFiles.length, projectData, packageName]);

  const updateSessionState = useCallback(async (newState: ProjectState, data?: ProjectData) => {
    if (!session?.id) return;

    const updateData = data || projectData;
    
    try {
      await apiClient.updateSessionState(session.id, {
        projectState: newState,
        projectData: updateData
      });
    } catch (error: unknown) {
      console.error('[MainContent] Failed to update session state:', error);
      showPopup('Failed to update session state.', 'warning');
    }
  }, [session?.id, projectData, showPopup]);

  const generateProjectStructure = useCallback((): string => {
      const { name, artifact } = projectData;
      const packagePath = packageName.replace(/\./g, '/');
      const appClassName = name.charAt(0).toUpperCase() + name.slice(1);
  
      return `${artifact}/
  ├── src/
  │   ├── main/
  │   │   ├── java/
  │   │   │   └── ${packagePath}/
  │   │   │       ├── ${appClassName}Application.java
  │   │   │       ├── controller/
  │   │   │       ├── service/
  │   │   │       ├── repository/
  │   │   │       └── model/
  │   │   └── resources/
  │   │       ├── application.properties
  │   │       ├── static/
  │   │       └── templates/
  │   └── test/
  │       └── java/
  │           └── ${packagePath}/
  │               └── ${appClassName}ApplicationTests.java
  ├── pom.xml
  ├── .gitignore
  └── README.md`;
    }, [projectData, packageName]);

  const handleGenerate = async (event: FormEvent) => {
    event.preventDefault();
    const userMessage = userInput;
    if (!userMessage.trim() && !uploadedFiles) return;

    setIsLoading(true);

    //console.log('User message:', userMessage);
    
    // Add user message to history
    const userHistoryMessage = { role: 'user', parts: [{ text: userMessage, type: "text" }] } as ChatMessage;

    // Update chat history immediately for responsiveness
    const currentChatHistory = [...chatHistory, userHistoryMessage];

    // Update state
    setChatHistory(currentChatHistory);

    // Clear inputs
    setUserInput('');

    const validationErrors = validateProjectSettings();

    if (validationErrors.length > 0) {
      showPopup(validationErrors[0], 'warning');
      return;
    }

    if (!session?.id) {
      showPopup('Session is not ready. Please try again in a moment.', 'error');
      return;
    }

    try {
      clearPolling();
      //setErrorMessage('');
      
      await updateSessionState('generating', projectData);

      setProjectState('generating');

      const result = await apiClient.generateProjectAndWait(session.id);

      if (result.status === 'completed' && result.downloadUrl) {
        setProjectState('completed');
        //setDownloadUrl(result.downloadUrl);
        setProjectStructure(generateProjectStructure());
        addModelCode('✔ Project structure:', generateProjectStructure());
        setIsLoading(false);
        //showPopup('Project generation completed!', 'info');
        addModelMessage('✔ Project generation completed! You can now download your project.');
        addModelDownloadURL('✔ Your download is ready', result.downloadUrl);
      } else if (result.status === 'failed') {
        //const errorMsg = result.error || 'Project generation failed.';
        //setErrorMessage(errorMsg);
        setProjectState('failed');
        setIsLoading(false);
        //showPopup('Project generation failed.', 'error');
        addModelMessage('✖ Project generation failed.');
      }
    } catch (error: unknown) {
      console.error('[MainContent] Project generation failed:', error);
      //const errorMsg = `Error occurred during project generation: ${getErrorMessage(error)}`;
      //setErrorMessage(errorMsg);
      addModelCode('✖ Project generation failed:', getErrorMessage(error));
      setProjectState('failed');
      setIsLoading(false);
      //showPopup(`Project generation failed: ${getErrorMessage(error)}`, 'error');
      //addModelMessage(`✖ Project generation failed due to an error. <code>${getErrorMessage(error)}</code>`);
      //addModelCode('✖ Project generation failed:', getErrorMessage(error));
    }
  }

  const handleSaveConversation = () => {
    if (!userHasInteracted) return;

    const formattedConversation = chatHistory.map(msg => {
        const prefix = msg.role === 'user' ? 'You' : 'Model';
        const text = msg.parts.map(part => part.text).join('');
        return `${prefix}:\n${text}\n`;
    }).join('\n---\n\n');

    const blob = new Blob([formattedConversation], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    link.download = `convertbot-conversation-${timestamp}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleNewSessionClick = () => {
    if (chatHistory.length <= 1) return;
    setIsConfirmModalOpen(true);
  };

  const confirmNewSession = () => {
    console.log('User confirmed starting a new session.');
    // Redirect to a new session
    navigate(`/${AppPrefix.ChatBot}/`, {replace: true});
  };
  
  const cancelNewSession = () => {
    setIsConfirmModalOpen(false);
  };

  useEffect(() => {
    return () => {
      apiClient.stopAllPolling();
    };
  }, []);

  const loadSessionState = () => {
    console.log('[MainContent] Loading session state...');
    if (session?.projectState) {
      setProjectState(session.projectState);

      if (session.projectData) {
        setProjectData(session.projectData);
        if (session.projectData.projectStructure) {
          //setProjectStructure(session.projectData.projectStructure);
          addModelCode('✔ Project structure restored:', session.projectData.projectStructure);
        }
      }
      
      if (session.projectState === 'failed') {
        //setErrorMessage('Previous project generation failed.');
        addModelMessage('✖ Previous project generation failed.');
      }
    }
    
    setIsStateLoaded(true);

    // Summarize session state
    //console.log('states: ', session?.id, session?.projectState, session?.projectData, isStateLoaded);
    //if (!isStateLoaded) {
    //  addModelMessage(`✔ Session restored. \nProject Name: ${session?.projectData?.name} \nProject State: ${session?.projectState}`);
    //  addModelCode('✔ Project structure:', projectStructure || generateProjectStructure());
    //} 

    if (session?.id) {
      loadFiles(session.id).catch(err => {
        console.error('[MainContent] Failed to load files:', getErrorMessage(err));
      });
    }
  };

  useEffect(() => {
    console.log('session: ', session, ' isStateLoaded: ', isStateLoaded);
    if (!session?.id || isStateLoaded) return;

    loadSessionState();

  }, [session?.id, session?.projectState, session?.projectData]);

  useEffect(() => {
    if (!session?.id) {
      resetFiles();
      setIsStateLoaded(false);
      setProjectState('setup');
    }
  }, [session?.id, resetFiles]);

  useEffect(() => {
    if (session?.id && projectState !== 'generating') {
      clearPolling();
    }
  }, [session?.id, projectState, clearPolling]);

  useEffect(() => {
    // Recover session state
    if (isStateLoaded && session?.id && session?.projectState != 'setup') {
      // Restore project information
      addModelMessage(`✔ Project settings found. \nProject Name: ${session?.projectData?.name} \nProject State: ${session?.projectState}`);

      // Restore project structure
      if (session?.projectState === 'failed') {
        addModelMessage('✖ Last project generation failed');
      } else {
        addModelCode('✔ Project structure:', projectStructure || generateProjectStructure());
      }

      // Restore download link
      console.log("!!!!!!!!");
      console.log(session);
      if (session?.projectState === 'completed' && session?.downloadUrl) {
        addModelDownloadURL('✔ Your download is ready', session.downloadUrl);
      }
    }
  }, [isStateLoaded])

  return (
    <>
      {
        (isSessionLoading || !isStateLoaded)
        ? <div className="main-content">
            <div className="loading-container">
              <div className="loading-spinner"></div>
              <p>Preparing session...</p>
            </div>
        </div>
        : <>
          <div className="app-container">
            <header>
              <div className="header-title">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M15 9H9V7h6v2zm-3 8c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm6-11.95V17c0 1.1-.9 2-2 2H8c-1.1 0-2-.9-2-2V5.05C6 4.47 6.47 4 7 4h10c.53 0 1 .47 1 1.05zM19 3h-4.05C14.4 1.84 13.3 1 12 1s-2.4.84-2.95 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"/>
                </svg>
                <h1>ConvertBot</h1>
              </div>
              <div className="header-actions">
                <button
                  onClick={handleSaveConversation}
                  className="header-button"
                  aria-label="Save conversation"
                  title="Save conversation"
                  disabled={!userHasInteracted}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                  </svg>
                </button>
                <button
                  onClick={handleNewSessionClick}
                  className="header-button"
                  aria-label="New session"
                  title="New session"
                  disabled={chatHistory.length < 1}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v6m3-3H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </button>
              </div>
            </header>
            <div className="chat-history" ref={chatHistoryRef}>
              {chatHistory.map((msg, index) => (
                <div key={index} className={`message ${msg.role}`} style={{display: 'flex', flexDirection: 'column'}}>
                  {
                    msg.parts.map((part, partIndex) => {
                      if (part.type === 'text') {
                        return <p key={partIndex}>{part.text}</p>;
                      }
                      if (part.type === 'code') {
                        return (
                          <pre key={partIndex} 
                            style={{
                              marginTop: '8px',
                              overflowX: 'auto',
                              maxWidth: '100%',
                              background: '#f6f8fa',
                              borderRadius: '4px',
                              lineHeight: '1.1',
                              padding: '8px',
                              fontSize: '0.95em',
                            }}>
                            <code>{part.code || part.text}</code>
                          </pre>
                        );
                      }
                      if (part.type === 'download') {
                        return (
                          <button
                            key={partIndex}
                            className="download-btn"
                            onClick={() => handleDownload(part.download || '')}
                            style={{ marginTop: '8px' }}
                          >
                            Download Project
                          </button>
                        );
                      }
                      return null;
                    })
                  }
                </div>
              ))}
              {isLoading && (
                <div className="message model">
                      <div className="loading-indicator">
                          <div className="dot"></div>
                          <div className="dot"></div>
                          <div className="dot"></div>
                      </div>
                </div>
              )}
            </div>
            <div className="chat-input-area">
              {
                /* Image preview section */
                uploadedFiles.length > 0 && (
                  <div className='files-preview'>
                    <h5>Uploaded CSV Files ({uploadedFiles.length}/20)</h5>
                    <div className="files-list" style={{display: 'flex', gap: '8px', flexDirection: 'row', overflowX: 'auto', paddingBottom: '8px'}}>
                      {uploadedFiles.map((fileInfo, index) => (
                        <div key={index} className="file-item" style={{display:'flex', flex: '0 0 auto', flexDirection: 'row', alignItems:'center'}}>
                          <div className="file-info">
                            <span className="file-icon">📄</span>
                            <span className="file-name">{fileInfo.filename}</span>
                            <span className="file-size">({(fileInfo.size / 1024).toFixed(1)} KB)</span>
                          </div>
                          <button
                            className="remove-file-btn-2"
                            onClick={() => handleRemoveFile(index)}
                            title="Remove file"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              }
              <form className="input-form" onSubmit={handleGenerate}>
                <button 
                  type="button" 
                  className="icon-button" 
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Upload file"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M18.375 12.739l-7.693 7.693a4.5 4.5 0 01-6.364-6.364l10.94-10.94A3 3 0 1119.5 7.372L8.552 18.32m.009-.01l-.01.01m5.699-9.941l-7.81 7.81a1.5 1.5 0 002.122 2.122l7.81-7.81-2.12-2.12z" />
                  </svg>
                </button>
                <input
                  type="file"
                  accept=".csv"
                  multiple
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  style={{ display: 'none' }}
                  id="file-upload"
                />
                <div className="input-wrapper">
                    <input
                      className="chat-input"
                      value={userInput}
                      onChange={(e) => {const v=e.target.value; console.log(v); setUserInput(v);}}
                      placeholder="Ask me anything..."
                      aria-label="Chat input"
                    />
                    {userInput && (
                      <button 
                          type="button" 
                          className="clear-button" 
                          onClick={() => setUserInput('')}
                          aria-label="Clear text"
                          title="Clear text"
                      >
                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                          </svg>
                      </button>
                    )}
                </div>
                <button type="submit" className="icon-button" disabled={isLoading || (!userInput.trim())} aria-label="Send message">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
                  </svg>
                </button>
              </form>
            </div>
          
          {
            isConfirmModalOpen && (
              <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
                <div className="modal-content">
                  <h2 id="confirm-dialog-title">Start New Session?</h2>
                  <p className="modal-message">
                    Are you sure? Your current chat history will be cleared.
                  </p>
                  <div className="modal-actions">
                    <button onClick={cancelNewSession} className="modal-button cancel">
                    Cancel 
                    </button>
                      
                    <button onClick={confirmNewSession} className="modal-button confirm">
                      Confirm
                    </button>
                  </div>
                </div>
              </div>
            )
          }
          </div>
        </> 
      }
    </>
  );
}

export default ChatBot;