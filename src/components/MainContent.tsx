import React, { useState } from 'react';
import PopupManager from './PopupManager';
import './MainContent.css';

interface PopupData {
  id: string;
  message: string;
  type: 'error' | 'warning' | 'info';
  timestamp: number;
}

const MainContent: React.FC = () => {
  const [name, setName] = useState('demo');
  const [springBootVersion, setSpringBootVersion] = useState('4.0.0 (SNAPSHOT)');
  const [description, setDescription] = useState('Demo project for Spring Boot');
  const [packageName, setPackageName] = useState('com.example.demo');
  const [group, setGroup] = useState('com.example');
  const [artifact, setArtifact] = useState('demo');
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [isGenerated, setIsGenerated] = useState(false);
  const [projectStructure, setProjectStructure] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [popups, setPopups] = useState<PopupData[]>([]);

  const showPopup = (message: string, type: 'error' | 'warning' | 'info' = 'error') => {
    const newPopup: PopupData = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      message,
      type,
      timestamp: Date.now()
    };

    // 새로운 팝업을 배열의 맨 앞에 추가 (위에 표시됨)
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

    // 성공 메시지
    showPopup(
        `${csvFiles.length}개의 CSV 파일이 성공적으로 업로드되었습니다.`,
        'info'
    );

    // Reset the input to allow selecting the same file again if needed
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

    setIsGenerating(true);
    showPopup('프로젝트를 생성하고 있습니다...', 'info');

    try {
      // Simulate generation process
      await new Promise(resolve => setTimeout(resolve, 2000));

      const structure = generateProjectStructure();
      setProjectStructure(structure);
      setIsGenerated(true);

      showPopup('Spring Boot 프로젝트가 성공적으로 생성되었습니다!', 'info');
    } catch (error) {
      showPopup('프로젝트 생성 중 오류가 발생했습니다. 다시 시도해주세요.', 'error');
    } finally {
      setIsGenerating(false);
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
      showPopup('다운로드 중 오류가 발생했습니다. 다시 시도해주세요.', 'error');
    }
  };

  return (
      <>
        <main className="main-content">
          <div className="content-container">
            {/* Upload and Generate Section */}
            <div className="top-section">
              <div className="upload-section">
                <div className={`upload-area ${uploadedFiles.length > 0 ? 'has-file' : ''}`}>
                  <input
                      type="file"
                      accept=".csv"
                      multiple
                      onChange={handleFileUpload}
                      className="file-input"
                      id="csv-upload"
                  />
                  <label htmlFor="csv-upload" className="upload-label">
                    <div className="upload-icon">📁</div>
                    <span>
                    {uploadedFiles.length > 0
                        ? `${uploadedFiles.length}개 CSV 파일 선택됨`
                        : 'CSV 파일 업로드 (최대 20개)'
                    }
                  </span>
                  </label>
                </div>
              </div>

              <button
                  className="generate-btn"
                  onClick={handleGenerate}
                  disabled={isGenerating || uploadedFiles.length === 0}
              >
                {isGenerating ? '생성 중...' : 'Generate Project'}
              </button>
            </div>

            {/* Uploaded Files Display */}
            {uploadedFiles.length > 0 && (
                <div className="uploaded-files-section">
                  <h3>업로드된 CSV 파일들 ({uploadedFiles.length}/20)</h3>
                  <div className="files-list">
                    {uploadedFiles.map((file, index) => (
                        <div key={index} className="file-item">
                          <div className="file-info">
                            <span className="file-icon">📄</span>
                            <span className="file-name">{file.name}</span>
                            <span className="file-size">({(file.size / 1024).toFixed(1)} KB)</span>
                          </div>
                          <button
                              className="remove-file-btn"
                              onClick={() => handleRemoveFile(index)}
                              title="파일 제거"
                          >
                            ✕
                          </button>
                        </div>
                    ))}
                  </div>
                </div>
            )}

            {/* Project Configuration */}
            <div className="project-config-section">
              <div className="metadata-section">
                <h3>Project Metadata</h3>
                <div className="metadata-grid">
                  {/* First Row: Name / Spring Boot */}
                  <div className="metadata-row-pair">
                    <div className="metadata-row">
                      <label>Name:</label>
                      <input type="text" value={name} onChange={(e) => setName(e.target.value)}/>
                    </div>
                    <div className="metadata-row">
                      <label>Spring Boot:</label>
                      <select value={springBootVersion} onChange={(e) => setSpringBootVersion(e.target.value)}>
                        <option value="4.0.0 (SNAPSHOT)">4.0.0 (SNAPSHOT)</option>
                        <option value="3.5.5 (SNAPSHOT)">3.5.5 (SNAPSHOT)</option>
                        <option value="3.4.9 (SNAPSHOT)">3.4.9 (SNAPSHOT)</option>
                      </select>
                    </div>
                  </div>

                  {/* Second Row: Description / Package name */}
                  <div className="metadata-row-pair">
                    <div className="metadata-row">
                      <label>Description:</label>
                      <input type="text" value={description} onChange={(e) => setDescription(e.target.value)}/>
                    </div>
                    <div className="metadata-row">
                      <label>Package name:</label>
                      <input type="text" value={packageName} onChange={(e) => setPackageName(e.target.value)}/>
                    </div>
                  </div>

                  {/* Third Row: Group / Artifact */}
                  <div className="metadata-row-pair">
                    <div className="metadata-row">
                      <label>Group:</label>
                      <input type="text" value={group} onChange={(e) => setGroup(e.target.value)}/>
                    </div>
                    <div className="metadata-row">
                      <label>Artifact:</label>
                      <input type="text" value={artifact} onChange={(e) => setArtifact(e.target.value)}/>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Generated Project Structure */}
            {isGenerated && projectStructure && (
                <div className="project-result-section">
                  <div className="result-header">
                    <h3>Generated Spring Boot Project</h3>
                    <button className="download-btn" onClick={handleDownload}>
                      📥 Download Project
                    </button>
                  </div>
                  <div className="project-structure">
                    <pre className="ascii-tree">{projectStructure}</pre>
                  </div>
                </div>
            )}
          </div>
        </main>

        {/* Popup Manager */}
        <PopupManager popups={popups} onRemovePopup={removePopup} />
      </>
  );
};

export default MainContent;
