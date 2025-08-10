import React, { useState, useEffect } from 'react';
import { useSession } from '../hooks/useSession';
import { useFileUpload } from '../hooks/useFileUpload';
import { apiClient } from '../services/api';
import { getErrorMessage } from '../types/error';
import PopupManager from './PopupManager';
import ProjectSetup from './ProjectSetup';
import GeneratingState from './GeneratingState';
import ProjectResult from './ProjectResult';
import type { ProjectState } from '../types/session';
import './MainContent.css';

interface PopupData {
  id: string;
  message: string;
  type: 'error' | 'warning' | 'info';
  timestamp: number;
}

interface MainContentProps {
  sessionId?: string;
}

const MainContent: React.FC<MainContentProps> = ({ sessionId }) => {
  const [projectState, setProjectState] = useState<ProjectState>('setup');
  const [name, setName] = useState('demo');
  const [springBootVersion, setSpringBootVersion] = useState('4.0.0 (SNAPSHOT)');
  const [description, setDescription] = useState('Demo project for Spring Boot');
  const [group, setGroup] = useState('com.example');
  const [artifact, setArtifact] = useState('demo');
  const [projectStructure, setProjectStructure] = useState<string>('');
  const [downloadUrl, setDownloadUrl] = useState<string>('');
  const [popups, setPopups] = useState<PopupData[]>([]);
  const [isStateLoaded, setIsStateLoaded] = useState(false);

  // 기존 훅들
  const { session, isLoading: isSessionLoading } = useSession(sessionId);
  const { uploadedFiles, isUploading, isLoadingFiles, uploadFile, deleteFile, loadFiles, resetFiles } = useFileUpload();

  // Package Name 자동 생성
  const packageName = React.useMemo(() => {
    if (!group.trim() || !artifact.trim()) {
      return '';
    }
    const cleanGroup = group.trim().toLowerCase();
    const cleanArtifact = artifact.trim().toLowerCase().replace(/[^a-zA-Z0-9]/g, '');
    return `${cleanGroup}.${cleanArtifact}`;
  }, [group, artifact]);

  // 세션 상태 업데이트 함수
  const updateSessionState = async (newState: ProjectState, projectData?: {
    name: string;
    springBootVersion: string;
    description: string;
    group: string;
    artifact: string;
    projectStructure?: string;
  }) => {
    if (!session?.id) return;

    try {
      const updateData = projectData || {
        name,
        springBootVersion,
        description,
        group,
        artifact,
        projectStructure
      };

      await apiClient.updateSessionState(session.id, {
        projectState: newState,
        projectData: updateData
      });

      console.log('[MainContent] Session state updated:', newState);
    } catch (error: unknown) {
      console.error('[MainContent] Failed to update session state:', error);
      showPopup('세션 상태 업데이트에 실패했습니다.', 'warning');
    }
  };

  // 세션 상태 복원 로직 (downloadUrl은 세션 타입에서 제거하고 다른 방식으로 처리)
  useEffect(() => {
    if (session?.id && !isStateLoaded) {
      console.log('[MainContent] Session ready, loading session state and files:', session.id);

      if (session.projectState) {
        console.log('[MainContent] Restoring project state:', session.projectState);
        setProjectState(session.projectState);

        if (session.projectData) {
          setName(session.projectData.name);
          setSpringBootVersion(session.projectData.springBootVersion);
          setDescription(session.projectData.description);
          setGroup(session.projectData.group);
          setArtifact(session.projectData.artifact);
          if (session.projectData.projectStructure) {
            setProjectStructure(session.projectData.projectStructure);
          }
        }

        // completed 상태면 별도로 다운로드 URL 확인
        if (session.projectState === 'completed') {
          // 필요시 별도 API로 다운로드 URL 조회 가능
          // setDownloadUrl(someDownloadUrl);
        }
      }

      setIsStateLoaded(true);
      loadFiles(session.id).catch(err => {
        console.error('[MainContent] Failed to load files:', getErrorMessage(err));
      });
    } else if (!session?.id) {
      resetFiles();
      setIsStateLoaded(false);
      setProjectState('setup');
    }
  }, [session?.id, session?.projectState, session?.projectData, isStateLoaded, loadFiles, resetFiles]);

  // 프로젝트 생성 상태 폴링
  useEffect(() => {
    if (!session?.id || projectState !== 'generating') return;

    const pollProjectStatus = async () => {
      try {
        console.log('[MainContent] Polling project generation status...');
        const sessionData = await apiClient.validateSession(session.id);
        
        if (sessionData.projectState !== 'generating') {
          console.log('[MainContent] Project generation completed:', sessionData.projectState);
          
          setProjectState(sessionData.projectState);
          
          if (sessionData.projectState === 'completed' && sessionData.downloadUrl) {
            setDownloadUrl(sessionData.downloadUrl);
            setProjectStructure(generateProjectStructure());
            showPopup('프로젝트 생성이 완료되었습니다!', 'info');
          } else if (sessionData.projectState === 'setup') { // 'failed' 대신 'setup' 사용
            showPopup('프로젝트 생성에 실패했습니다. 다시 시도해주세요.', 'error');
          }
        }
      } catch (error) {
        console.error('[MainContent] Failed to poll project status:', getErrorMessage(error));
      }
    };

    // 즉시 실행 후 5초마다 폴링
    pollProjectStatus();
    const pollInterval = setInterval(pollProjectStatus, 5000);

    return () => {
      clearInterval(pollInterval);
    };
  }, [session?.id, projectState]);

  const showPopup = (message: string, type: 'error' | 'warning' | 'info' = 'error') => {
    const newPopup: PopupData = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      message,
      type,
      timestamp: Date.now()
    };
    setPopups(prev => [newPopup, ...prev]);
  };

  const removePopup = (id: string) => {
    setPopups(prev => prev.filter(popup => popup.id !== id));
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!session?.id) {
      showPopup('세션이 준비되지 않았습니다. 잠시 후 다시 시도해주세요.', 'error');
      return;
    }

    if (projectState !== 'setup') {
      showPopup('프로젝트 생성이 시작된 후에는 파일을 추가할 수 없습니다.', 'warning');
      return;
    }

    const files = Array.from(event.target.files || []);
    const csvFiles = files.filter(file => file.name.toLowerCase().endsWith('.csv'));

    if (csvFiles.length === 0) {
      showPopup('CSV 파일만 업로드 가능합니다.', 'warning');
      return;
    }

    const totalFiles = uploadedFiles.length + csvFiles.length;
    if (totalFiles > (session.maxFiles || 20)) {
      showPopup(
          `최대 ${session.maxFiles || 20}개 파일까지만 업로드 가능합니다.\n현재: ${uploadedFiles.length}개, 추가하려는 파일: ${csvFiles.length}개`,
          'error'
      );
      return;
    }

    for (const file of csvFiles) {
      try {
        await uploadFile(session.id, file);
        showPopup(`${file.name} 파일이 성공적으로 업로드되었습니다.`, 'info');
      } catch (error: unknown) {
        console.error('Upload error:', error);
        showPopup(`${file.name} 파일 업로드에 실패했습니다: ${getErrorMessage(error)}`, 'error');
      }
    }

    event.target.value = '';
  };

  const handleRemoveFile = async (indexToRemove: number) => {
    if (!session?.id) {
      showPopup('세션이 준비되지 않았습니다.', 'error');
      return;
    }

    if (projectState !== 'setup') {
      showPopup('프로젝트 생성이 시작된 후에는 파일을 삭제할 수 없습니다.', 'warning');
      return;
    }

    const fileToRemove = uploadedFiles[indexToRemove];
    if (!fileToRemove) {
      showPopup('삭제할 파일을 찾을 수 없습니다.', 'error');
      return;
    }

    try {
      await deleteFile(session.id, fileToRemove.fileId);
      showPopup(`${fileToRemove.filename} 파일이 제거되었습니다.`, 'info');
    } catch (error: unknown) {
      console.error('Delete error:', error);
      showPopup(`파일 삭제에 실패했습니다: ${getErrorMessage(error)}`, 'error');
    }
  };

  const validateProjectSettings = (): string[] => {
    const errors: string[] = [];

    if (uploadedFiles.length === 0) {
      errors.push('CSV 파일을 최소 1개 이상 업로드해주세요.');
    }

    if (!name.trim()) {
      errors.push('프로젝트 이름(Name)을 입력해주세요.');
    }

    if (!springBootVersion.trim()) {
      errors.push('Spring Boot 버전을 선택해주세요.');
    }

    if (!description.trim()) {
      errors.push('프로젝트 설명(Description)을 입력해주세요.');
    }

    if (!group.trim()) {
      errors.push('Group ID를 입력해주세요.');
    } else if (!/^[a-z0-9]+(\.+[a-z0-9]+)*$/.test(group.trim())) {
      errors.push('Group ID는 소문자, 숫자, 점(.)만 사용 가능합니다. (예: com.example)');
    }

    if (!artifact.trim()) {
      errors.push('Artifact ID를 입력해주세요.');
    } else if (!/^[a-z0-9-]+$/.test(artifact.trim())) {
      errors.push('Artifact ID는 소문자, 숫자, 하이픈(-)만 사용 가능합니다. (예: demo-project)');
    }

    if (!packageName.trim()) {
      errors.push('Package Name이 생성되지 않았습니다. Group과 Artifact를 확인해주세요.');
    }

    return errors;
  };

  const generateProjectStructure = (): string => {
    const packagePath = packageName.replace(/\./g, '/');

    return `${artifact}/
├── src/
│   ├── main/
│   │   ├── java/
│   │   │   └── ${packagePath}/
│   │   │       ├── ${name.charAt(0).toUpperCase() + name.slice(1)}Application.java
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
│               └── ${name.charAt(0).toUpperCase() + name.slice(1)}ApplicationTests.java
├── pom.xml
├── .gitignore
└── README.md`;
  };

  const handleGenerate = async () => {
    console.log('[MainContent] Generate button clicked, running validation...');

    const validationErrors = validateProjectSettings();
    if (validationErrors.length > 0) {
      console.log('[MainContent] Validation failed:', validationErrors);
      showPopup(validationErrors[0], 'warning');
      return;
    }

    if (!session?.id) {
      showPopup('세션이 준비되지 않았습니다. 잠시 후 다시 시도해주세요.', 'error');
      return;
    }

    try {
      console.log('[MainContent] Starting project generation...');
      
      // 상태를 generating으로 먼저 변경
      setProjectState('generating');
      await updateSessionState('generating', {
        name,
        springBootVersion,
        description,
        group,
        artifact
      });

      // 실제 Bedrock 호출
      const response = await apiClient.generateProject(session.id);
      console.log('[MainContent] Project generation request sent:', response);

      if (response.status === 'generating') {
        showPopup('프로젝트 생성이 시작되었습니다. 잠시만 기다려주세요.', 'info');
        // 폴링은 useEffect에서 자동으로 시작됨
      } else if (response.status === 'completed' && response.downloadUrl) {
        // 즉시 완료된 경우 (드물지만 가능)
        setProjectState('completed');
        setDownloadUrl(response.downloadUrl);
        setProjectStructure(generateProjectStructure());
        showPopup('프로젝트 생성이 완료되었습니다!', 'info');
      } else {
        setProjectState('setup');
        showPopup('프로젝트 생성에 실패했습니다. 다시 시도해주세요.', 'error');
      }

    } catch (error: unknown) {
      console.error('[MainContent] Project generation failed:', error);
      setProjectState('setup');
      showPopup(`프로젝트 생성에 실패했습니다: ${getErrorMessage(error)}`, 'error');
    }
  };

  const handleDownload = () => {
    if (downloadUrl) {
      console.log('[MainContent] Downloading project from:', downloadUrl);
      
      // 새 창에서 다운로드 URL 열기
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      
      // 파일명 추출 시도
      try {
        const urlObj = new URL(downloadUrl);
        const pathParts = urlObj.pathname.split('/');
        const filename = pathParts[pathParts.length - 1] || `${artifact}-project.zip`;
        link.download = filename;
      } catch {
        link.download = `${artifact}-project.zip`;
      }
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      showPopup('프로젝트 다운로드를 시작합니다.', 'info');
    } else {
      showPopup('다운로드 URL이 준비되지 않았습니다.', 'error');
    }
  };

  // 로딩 상태 처리
  if (isSessionLoading || !isStateLoaded) {
    return (
        <div className="main-content">
          <div className="loading-container">
            <div className="loading-spinner"></div>
            <p>세션을 준비하고 있습니다...</p>
          </div>
        </div>
    );
  }

  return (
      <div className="main-content">
        <PopupManager popups={popups} onRemovePopup={removePopup}/>

        {projectState === 'setup' && (
            <ProjectSetup
                uploadedFiles={uploadedFiles} // FileInfo[] 타입 그대로 전달
                onFileUpload={handleFileUpload}
                onRemoveFile={handleRemoveFile}
                name={name}
                setName={setName}
                springBootVersion={springBootVersion}
                setSpringBootVersion={setSpringBootVersion}
                description={description}
                setDescription={setDescription}
                packageName={packageName}
                group={group}
                setGroup={setGroup}
                artifact={artifact}
                setArtifact={setArtifact}
                onGenerate={handleGenerate}
                isGenerating={false}
                isUploading={isUploading || isLoadingFiles}
            />
        )}

        {projectState === 'generating' && (
            <GeneratingState />
        )}

        {projectState === 'completed' && (
            <ProjectResult
                projectStructure={projectStructure || generateProjectStructure()}
                onDownload={handleDownload}
            />
        )}
      </div>
  );
};

export default MainContent;
