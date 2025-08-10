import React, { useState, useEffect } from 'react';
import { useSession } from '../hooks/useSession';
import { useFileUpload } from '../hooks/useFileUpload';
import { apiClient } from '../services/api';
import { getErrorMessage } from '../types/error';
import { usePopup } from './PopupContext'; // 추가
import ProjectSetup from './ProjectSetup';
import GeneratingState from './GeneratingState';
import ProjectResult from './ProjectResult';
import ProjectError from './ProjectError';
import type { ProjectState } from '../types/session';
import './MainContent.css';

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
  const [errorMessage, setErrorMessage] = useState<string>(''); // 🆕 에러 메시지 상태 추가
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

  // 🆕 새 프로젝트 시작 함수 추가
  const handleNewProject = () => {
    // 상태 초기화
    setProjectState('setup');
    setProjectStructure('');
    setDownloadUrl('');
    setErrorMessage('');
    
    // 파일 초기화
    resetFiles();
    
    // 폼 데이터 초기화
    setName('demo');
    setSpringBootVersion('4.0.0 (SNAPSHOT)');
    setDescription('Demo project for Spring Boot');
    setGroup('com.example');
    setArtifact('demo');
    
    showPopup('새 프로젝트를 시작합니다.', 'info');
  };

  // 🔄 세션 복원 로직도 수정 - failed 상태 처리 추가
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

        // 🔄 복원 시 각 상태별 처리
        if (session.projectState === 'completed') {
          // completed 상태면 downloadUrl 확인 필요
          // 필요시 별도 API로 다운로드 URL 조회 가능
        } else if (session.projectState === 'failed') {
          // 🆕 failed 상태 복원 시 기본 에러 메시지 설정
          setErrorMessage('이전에 프로젝트 생성이 실패했습니다.');
        } else if (session.projectState === 'generating') {
          // generating 상태면 폴링이 자동으로 시작됨
          console.log('[MainContent] Restored generating state, polling will start');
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

  // handleGenerate 함수 수정 - 서버 상태 업데이트를 먼저 하고 UI 변경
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
      
      // 에러 메시지 초기화
      setErrorMessage('');
      
      // 🔄 1. 먼저 서버 상태를 generating으로 업데이트
      await updateSessionState('generating', {
        name,
        springBootVersion,
        description,
        group,
        artifact
      });
      
      // 🔄 2. 서버 업데이트 후 UI 상태 변경
      setProjectState('generating');
      
      // 🔄 3. 잠시 대기 후 실제 Bedrock 호출 (서버 상태 업데이트 완료 보장)
      await new Promise(resolve => setTimeout(resolve, 1000)); // 1초 대기
      
      // 4. 실제 Bedrock 호출
      const response = await apiClient.generateProject(session.id);
      console.log('[MainContent] Project generation request sent:', response);

      if (response.status === 'generating') {
        showPopup('프로젝트 생성이 시작되었습니다. 잠시만 기다려주세요.', 'info');
        // 폴링이 자동으로 시작됨
      } else if (response.status === 'completed' && response.downloadUrl) {
        // 즉시 완료된 경우
        setProjectState('completed');
        setDownloadUrl(response.downloadUrl);
        setProjectStructure(generateProjectStructure());
        showPopup('프로젝트 생성이 완료되었습니다!', 'info');
      } else if (response.status === 'failed') {
        // 즉시 실패 응답이 온 경우
        const errorMsg = response.message || "프로젝트 생성 요청이 즉시 실패했습니다.";
        setErrorMessage(errorMsg);
        setProjectState('failed');
        showPopup('프로젝트 생성에 실패했습니다.', 'error');
      } else {
        // 알 수 없는 상태
        const errorMsg = "프로젝트 생성 요청이 예상치 못한 상태로 응답했습니다.";
        setErrorMessage(errorMsg);
        setProjectState('failed');
        showPopup('프로젝트 생성에 실패했습니다.', 'error');
      }

    } catch (error: unknown) {
      console.error('[MainContent] Project generation failed:', error);
      // 네트워크 오류나 기타 예외 발생 시
      const errorMsg = `프로젝트 생성 요청 중 오류가 발생했습니다: ${getErrorMessage(error)}`;
      setErrorMessage(errorMsg);
      setProjectState('failed');
      showPopup(`프로젝트 생성에 실패했습니다: ${getErrorMessage(error)}`, 'error');
    }
  };

  // 🔄 폴링 로직 수정 - 첫 번째 폴링에 지연 추가
  useEffect(() => {
    if (!session?.id || projectState !== 'generating') return;

    const pollProjectStatus = async () => {
      try {
        console.log('[MainContent] Polling project generation status...');
        const sessionData = await apiClient.validateSession(session.id);
        
        if (sessionData.projectState !== 'generating') {
          console.log('[MainContent] Project generation completed:', sessionData.projectState);
          
          if (sessionData.projectState === 'completed' && sessionData.downloadUrl) {
            setProjectState('completed');
            setDownloadUrl(sessionData.downloadUrl);
            setProjectStructure(generateProjectStructure());
            showPopup('프로젝트 생성이 완료되었습니다!', 'info');
        } else if (sessionData.projectState === 'failed') {
          // 서버에서 failed 상태를 받은 경우
          const errorMsg = "서버에서 프로젝트 생성 실패를 보고했습니다. CSV 파일 형식이나 프로젝트 설정을 확인해주세요.";
          setErrorMessage(errorMsg);
          setProjectState('failed');
          showPopup('프로젝트 생성에 실패했습니다.', 'error');
        } else if (sessionData.projectState === 'setup') {
          // setup으로 되돌아간 경우 (실패 처리)
          const errorMsg = "프로젝트 생성이 취소되었습니다. 다시 시도해주세요.";
          setErrorMessage(errorMsg);
          setProjectState('failed');
          showPopup('프로젝트 생성이 취소되었습니다.', 'error');
        } else {
          // 예상치 못한 상태
          const errorMsg = `예상치 못한 프로젝트 상태입니다: ${sessionData.projectState}`;
          setErrorMessage(errorMsg);
          setProjectState('failed');
          showPopup('프로젝트 상태 오류가 발생했습니다.', 'error');
        }
      }
    } catch (error) {
      console.error('[MainContent] Failed to poll project status:', getErrorMessage(error));
      // 폴링 에러 시에도 실패 상태로 처리
      setErrorMessage(`프로젝트 상태 확인 중 오류가 발생했습니다: ${getErrorMessage(error)}`);
      setProjectState('failed');
      showPopup('프로젝트 상태 확인 중 오류가 발생했습니다.', 'error');
    }
  };

  // 🔄 첫 번째 폴링을 3초 후에 시작 (서버 상태 안정화 대기)
  const firstPollTimeout = setTimeout(() => {
    pollProjectStatus();
    // 이후 5초마다 폴링
    const pollInterval = setInterval(pollProjectStatus, 5000);
    
    // cleanup에서 interval도 정리하도록 설정
    return () => {
      clearInterval(pollInterval);
    };
  }, 3000);

  return () => {
    clearTimeout(firstPollTimeout);
  };
}, [session?.id, projectState]);

  // 기존 함수들 유지...
  const { addPopup } = usePopup(); // usePopup 훅 사용

  // showPopup 함수를 addPopup으로 변경
  const showPopup = (message: string, type: 'error' | 'warning' | 'info' = 'error') => {
    addPopup(message, type);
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

  const handleDownload = () => {
    if (downloadUrl) {
      console.log('[MainContent] Downloading project from:', downloadUrl);
      
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      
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
        {/* <PopupManager popups={popups} onRemovePopup={removePopup}/> */}

        {projectState === 'setup' && (
            <ProjectSetup
                uploadedFiles={uploadedFiles}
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

        {/* 🆕 실패 상태 추가 */}
        {projectState === 'failed' && (
            <ProjectError
                errorMessage={errorMessage}
                onNewProject={handleNewProject}
            />
        )}
      </div>
  );
};

export default MainContent;
