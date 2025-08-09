import React, { useState, useEffect } from 'react';
import { useSession } from '../hooks/useSession';
import { useFileUpload } from '../hooks/useFileUpload';
import { apiClient } from '../services/api';
import { useAppState } from '../hooks/useAppHooks';
import { getErrorMessage } from '../types/error'; // 추가된 import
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

interface ProjectData {
  name: string;
  springBootVersion: string;
  description: string;
  group: string;
  artifact: string;
  projectStructure?: string;
}

const MainContent: React.FC<MainContentProps> = ({ sessionId }) => {
  const [projectState, setProjectState] = useState<ProjectState>('setup');
  const [name, setName] = useState('demo');
  const [springBootVersion, setSpringBootVersion] = useState('4.0.0 (SNAPSHOT)');
  const [description, setDescription] = useState('Demo project for Spring Boot');
  const [group, setGroup] = useState('com.example');
  const [artifact, setArtifact] = useState('demo');
  const [projectStructure, setProjectStructure] = useState<string>('');
  const [popups, setPopups] = useState<PopupData[]>([]);
  const [isStateLoaded, setIsStateLoaded] = useState(false);

  // 세션과 파일 업로드 훅 사용
  const { session, isLoading: isSessionLoading } = useSession(sessionId);
  const { uploadedFiles, isUploading, isLoadingFiles, uploadFile, deleteFile, loadFiles, resetFiles } = useFileUpload();
  const { updateProjectState } = useAppState();

  // Package Name 자동 생성 (Group + Artifact 조합)
  const packageName = React.useMemo(() => {
    if (!group.trim() || !artifact.trim()) {
      return '';
    }

    // Group과 Artifact를 조합하여 Package Name 생성
    const cleanGroup = group.trim().toLowerCase();
    const cleanArtifact = artifact.trim().toLowerCase().replace(/[^a-zA-Z0-9]/g, '');

    return `${cleanGroup}.${cleanArtifact}`;
  }, [group, artifact]);

  // 세션 상태 업데이트 함수
  const updateSessionState = async (newState: ProjectState, projectData?: ProjectData) => {
    if (!session?.id) return;

    try {
      const updateData: ProjectData = projectData ? {
        name: projectData.name || name,
        springBootVersion: projectData.springBootVersion || springBootVersion,
        description: projectData.description || description,
        group: projectData.group || group,
        artifact: projectData.artifact || artifact,
        projectStructure: projectData.projectStructure || projectStructure
      } : {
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

      // 로컬 상태도 업데이트
      updateProjectState(newState, updateData);

      console.log('[MainContent] Session state updated:', newState);
    } catch (error: unknown) {
      console.error('[MainContent] Failed to update session state:', error);
      showPopup('세션 상태 업데이트에 실패했습니다.', 'warning');
    }
  };

  // 세션이 변경되거나 준비되면 파일 목록과 상태 로드
  useEffect(() => {
    if (session?.id && !isStateLoaded) {
      console.log('[MainContent] Session ready, loading session state and files:', session.id);

      // 세션에서 프로젝트 상태 복원
      if (session.projectState) {
        console.log('[MainContent] Restoring project state:', session.projectState);
        setProjectState(session.projectState);

        // 프로젝트 데이터도 복원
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
      }

      setIsStateLoaded(true);

      // 파일 목록 로드
      loadFiles(session.id).catch(err => {
        console.error('[MainContent] Failed to load files:', getErrorMessage(err));
      });
    } else if (!session?.id) {
      // 세션이 없으면 파일 목록과 상태 초기화
      console.log('[MainContent] No session, resetting files and state');
      resetFiles();
      setIsStateLoaded(false);
      setProjectState('setup');
    }
  }, [session?.id, session?.projectState, session?.projectData, isStateLoaded, loadFiles, resetFiles]);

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

    // 프로젝트 상태가 setup이 아니면 파일 업로드 불가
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

    // 각 파일을 순차적으로 업로드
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

    // 프로젝트 상태가 setup이 아니면 파일 삭제 불가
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

  // 프로젝트 생성 전 유효성 검사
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
│   │   │       │   └── CsvController.java
│   │   │       ├── service/
│   │   │       │   └── CsvService.java
│   │   │       └── model/
│   │   │           └── CsvData.java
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

    // 유효성 검사 실행
    const validationErrors = validateProjectSettings();

    if (validationErrors.length > 0) {
      console.log('[MainContent] Validation failed:', validationErrors);
      showPopup(validationErrors[0], 'warning');
      return;
    }

    console.log('[MainContent] Validation passed, starting project generation...');

    // 상태를 generating으로 변경 (세션에도 저장)
    setProjectState('generating');
    await updateSessionState('generating');

    try {
      // 프로젝트 생성 시뮬레이션
      await new Promise(resolve => setTimeout(resolve, 3000));

      const structure = generateProjectStructure();
      setProjectStructure(structure);

      // 상태를 completed로 변경 (세션에도 저장)
      setProjectState('completed');
      await updateSessionState('completed', {
        name,
        springBootVersion,
        description,
        group,
        artifact,
        projectStructure: structure
      });

      showPopup('Spring Boot 프로젝트가 성공적으로 생성되었습니다!', 'info');
    } catch (error: unknown) {
      console.error('Error generating project:', error);
      showPopup('프로젝트 생성 중 오류가 발생했습니다. 다시 시도해주세요.', 'error');
      // 에러 시 setup 상태로 돌아가지 않고 현재 상태 유지
    }
  };

  const handleDownload = () => {
    try {
      const packagePath = packageName.replace(/\./g, '/');

      const projectFiles = `=== ${artifact}/src/main/java/${packagePath}/${name.charAt(0).toUpperCase() + name.slice(1)}Application.java ===
package ${packageName};

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class ${name.charAt(0).toUpperCase() + name.slice(1)}Application {
    public static void main(String[] args) {
        SpringApplication.run(${name.charAt(0).toUpperCase() + name.slice(1)}Application.class, args);
    }
}
`;

      const blob = new Blob([projectFiles], {type: 'text/plain'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${artifact}-spring-project.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      showPopup('프로젝트가 성공적으로 다운로드되었습니다!', 'info');
    } catch (error: unknown) {
      console.error('Error downloading project:', error);
      showPopup('다운로드 중 오류가 발생했습니다. 다시 시도해주세요.', 'error');
    }
  };

  const renderContent = () => {
    // 세션 로딩 중
    if (isSessionLoading || !isStateLoaded) {
      return <div className="loading">세션을 준비중입니다...</div>;
    }

    // 세션은 준비되었지만 파일 로딩 중 (단, 이미 파일이 있으면 표시하지 않음)
    if (isLoadingFiles && uploadedFiles.length === 0 && projectState === 'setup') {
      return <div className="loading">파일을 불러오는 중입니다...</div>;
    }

    switch (projectState) {
      case 'setup':
        return (
            <ProjectSetup
                uploadedFiles={uploadedFiles.map(f => ({ name: f.filename, size: f.size } as File))}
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
                isUploading={isUploading}
            />
        );
      case 'generating':
        return <GeneratingState />;
      case 'completed':
        return (
            <ProjectResult
                projectStructure={projectStructure}
                onDownload={handleDownload}
            />
        );
      default:
        return null;
    }
  };

  return (
      <>
        <main className="main-content">
          <div className="content-container">
            {renderContent()}
          </div>
        </main>
        <PopupManager popups={popups} onRemovePopup={removePopup} />
      </>
  );
};

export default MainContent;
