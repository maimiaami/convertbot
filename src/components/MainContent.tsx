
import React, { useState } from 'react';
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

const MainContent: React.FC = () => {
  const [projectState, setProjectState] = useState<ProjectState>('setup');
  const [name, setName] = useState('demo');
  const [springBootVersion, setSpringBootVersion] = useState('4.0.0 (SNAPSHOT)');
  const [description, setDescription] = useState('Demo project for Spring Boot');
  const [packageName, setPackageName] = useState('com.example.demo');
  const [group, setGroup] = useState('com.example');
  const [artifact, setArtifact] = useState('demo');
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [projectStructure, setProjectStructure] = useState<string>('');
  const [popups, setPopups] = useState<PopupData[]>([]);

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

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    const csvFiles = files.filter(file => file.name.toLowerCase().endsWith('.csv'));

    if (csvFiles.length === 0) {
      showPopup('CSV 파일만 업로드 가능합니다.', 'warning');
      return;
    }

    const totalFiles = uploadedFiles.length + csvFiles.length;
    if (totalFiles > 20) {
      showPopup(
          `최대 20개 파일까지만 업로드 가능합니다.\n현재: ${uploadedFiles.length}개, 추가하려는 파일: ${csvFiles.length}개`,
          'error'
      );
      return;
    }

    setUploadedFiles(prev => [...prev, ...csvFiles]);
    console.log('Uploaded files:', csvFiles.map(f => f.name));

    showPopup(
        `${csvFiles.length}개의 CSV 파일이 성공적으로 업로드되었습니다.`,
        'info'
    );

    event.target.value = '';
  };

  const handleRemoveFile = (indexToRemove: number) => {
    const removedFile = uploadedFiles[indexToRemove];
    setUploadedFiles(prev => prev.filter((_, index) => index !== indexToRemove));
    showPopup(`${removedFile.name} 파일이 제거되었습니다.`, 'info');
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
    if (uploadedFiles.length === 0) {
      showPopup('CSV 파일을 먼저 업로드해주세요!', 'warning');
      return;
    }

    if (!name.trim()) {
      showPopup('프로젝트 이름을 입력해주세요.', 'warning');
      return;
    }

    if (!packageName.trim()) {
      showPopup('패키지 이름을 입력해주세요.', 'warning');
      return;
    }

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
    setUploadedFiles([]);
    setProjectStructure('');
    showPopup('새로운 프로젝트 설정을 시작합니다.', 'info');
  };

  const renderContent = () => {
    switch (projectState) {
      case 'setup':
        return (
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
                setPackageName={setPackageName}
                group={group}
                setGroup={setGroup}
                artifact={artifact}
                setArtifact={setArtifact}
                onGenerate={handleGenerate}
                isGenerating={false}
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
