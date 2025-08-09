import React, { useState, useEffect } from 'react';
import { useSession } from '../hooks/useSession';
import { useFileUpload } from '../hooks/useFileUpload';
import PopupManager from './PopupManager';
import ProjectSetup from './ProjectSetup';
import GeneratingState from './GeneratingState';
import ProjectResult from './ProjectResult';
import './MainContent.css';

interface PopupData {
  id: string;
  message: string;
  type: 'error' | 'warning' | 'info';
  timestamp: number;
}

type ProjectState = 'setup' | 'generating' | 'completed';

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
  const [popups, setPopups] = useState<PopupData[]>([]);

  // 세션과 파일 업로드 훅 사용
  const { session, isLoading: isSessionLoading } = useSession(sessionId);
  const { uploadedFiles, isUploading, isLoadingFiles, uploadFile, deleteFile, loadFiles, resetFiles } = useFileUpload();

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

  // 세션이 변경되거나 준비되면 파일 목록 로드
  useEffect(() => {
    if (session?.id) {
      console.log('[MainContent] Session ready, loading files for session:', session.id);
      loadFiles(session.id).catch(err => {
        console.error('[MainContent] Failed to load files:', err);
        // 파일 로드 실패는 사용자에게 표시하지 않음 (세션 복원 시 파일이 없을 수도 있음)
      });
    } else {
      // 세션이 없으면 파일 목록 초기화
      console.log('[MainContent] No session, resetting files');
      resetFiles();
    }
  }, [session?.id, loadFiles, resetFiles]);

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
      } catch (error) {
        console.error('Upload error:', error);
        showPopup(`${file.name} 파일 업로드에 실패했습니다: ${error}`, 'error');
      }
    }

    event.target.value = '';
  };

  const handleRemoveFile = async (indexToRemove: number) => {
    if (!session?.id) {
      showPopup('세션이 준비되지 않았습니다.', 'error');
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
    } catch (error) {
      console.error('Delete error:', error);
      showPopup(`파일 삭제에 실패했습니다: ${error}`, 'error');
    }
  };

  // 프로젝트 생성 전 유효성 검사
  const validateProjectSettings = (): string[] => {
    const errors: string[] = [];

    // 1. CSV 파일 검사
    if (uploadedFiles.length === 0) {
      errors.push('CSV 파일을 최소 1개 이상 업로드해주세요.');
    }

    // 2. Name 검사
    if (!name.trim()) {
      errors.push('프로젝트 이름(Name)을 입력해주세요.');
    }

    // 3. Spring Boot Version 검사
    if (!springBootVersion.trim()) {
      errors.push('Spring Boot 버전을 선택해주세요.');
    }

    // 4. Description 검사
    if (!description.trim()) {
      errors.push('프로젝트 설명(Description)을 입력해주세요.');
    }

    // 5. Group 검사
    if (!group.trim()) {
      errors.push('Group ID를 입력해주세요.');
    } else if (!/^[a-z0-9]+(\.+[a-z0-9]+)*$/.test(group.trim())) {
      errors.push('Group ID는 소문자, 숫자, 점(.)만 사용 가능합니다. (예: com.example)');
    }

    // 6. Artifact 검사
    if (!artifact.trim()) {
      errors.push('Artifact ID를 입력해주세요.');
    } else if (!/^[a-z0-9-]+$/.test(artifact.trim())) {
      errors.push('Artifact ID는 소문자, 숫자, 하이픈(-)만 사용 가능합니다. (예: demo-project)');
    }

    // 7. Package Name 검사 (자동 생성되지만 유효성 확인)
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
      // 첫 번째 에러만 표시
      showPopup(validationErrors[0], 'warning');
      return;
    }

    console.log('[MainContent] Validation passed, starting project generation...');
    console.log('[MainContent] Project settings:', {
      name,
      springBootVersion,
      description,
      group,
      artifact,
      packageName,
      fileCount: uploadedFiles.length
    });

    setProjectState('generating');

    try {
      // Simulate generation process
      await new Promise(resolve => setTimeout(resolve, 3000));

      const structure = generateProjectStructure();
      setProjectStructure(structure);
      setProjectState('completed');

      showPopup('Spring Boot 프로젝트가 성공적으로 생성되었습니다!', 'info');
    } catch (error) {
      console.error('Error generating project:', error);
      showPopup('프로젝트 생성 중 오류가 발생했습니다. 다시 시도해주세요.', 'error');
      setProjectState('setup');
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
    } catch (error) {
      console.error('Error downloading project:', error);
      showPopup('다운로드 중 오류가 발생했습니다. 다시 시도해주세요.', 'error');
    }
  };

  const handleReset = () => {
    setProjectState('setup');
    resetFiles();
    setProjectStructure('');
    showPopup('새로운 프로젝트 설정을 시작합니다.', 'info');
  };

  const renderContent = () => {
    // 세션 로딩 중
    if (isSessionLoading) {
      return <div className="loading">세션을 준비중입니다...</div>;
    }

    // 세션은 준비되었지만 파일 로딩 중 (단, 이미 파일이 있으면 표시하지 않음)
    if (isLoadingFiles && uploadedFiles.length === 0) {
      return <div className="loading">파일을 불러오는 중입니다...</div>;
    }

    switch (projectState) {
      case 'setup':
        return (
            <ProjectSetup
                uploadedFiles={uploadedFiles.map(f => ({ name: f.filename, size: f.size } as File))} // 호환성을 위한 변환
                onFileUpload={handleFileUpload}
                onRemoveFile={handleRemoveFile}
                name={name}
                setName={setName}
                springBootVersion={springBootVersion}
                setSpringBootVersion={setSpringBootVersion}
                description={description}
                setDescription={setDescription}
                packageName={packageName}
                // packageName은 더 이상 setter가 필요없음 (자동 생성)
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
                onReset={handleReset}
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
