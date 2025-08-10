# 🏗️ CSV2Spring Architecture

## System Overview
```mermaid
graph TB
    %% 사용자 및 외부 인터페이스
    User[👤 사용자]
    Browser[🌐 브라우저<br/>React Frontend<br/>TypeScript + Vite]
    
        %% AWS API Gateway
        APIGateway[🔗 AWS API Gateway<br/>REST API Endpoints]
    
        %% Lambda 함수들
        SessionHandler[⚡ Session Handler<br/>Lambda Function<br/>세션 생성/조회/삭제]
        FileHandler[⚡ File Handler<br/>Lambda Function<br/>CSV 파일 업로드/관리]
        ProjectGenerator[⚡ Project Generator<br/>Lambda Function<br/>Spring Boot 프로젝트 생성]
    
        %% AWS 서비스들
        DynamoDB[🗄️ DynamoDB<br/>csv2spring-sessions<br/>세션/파일 메타데이터]
        S3Files[📦 S3 Bucket<br/>csv2spring-files<br/>업로드된 CSV 파일들]
        S3Projects[📦 S3 Bucket<br/>csv2spring-projects<br/>생성된 프로젝트 ZIP]
        BedrockAgent[🤖 Amazon Bedrock<br/>AI Agent<br/>코드 생성 엔진]
    
        %% 프론트엔드 컴포넌트들
        subgraph "React Frontend Components"
            MainContent[📱 MainContent<br/>메인 화면]
            ProjectSetup[⚙️ ProjectSetup<br/>프로젝트 설정]
            FileUpload[📁 FileUpload<br/>CSV 파일 업로드]
            GeneratingState[⏳ GeneratingState<br/>생성 진행 상태]
            ProjectResult[✅ ProjectResult<br/>완성된 프로젝트]
            ProjectError[❌ ProjectError<br/>오류 화면]
        end
    
        %% 사용자 플로우
        User --> Browser
        Browser --> APIGateway
    
        %% API Gateway 라우팅
        APIGateway --> SessionHandler
        APIGateway --> FileHandler
        APIGateway --> ProjectGenerator
    
        %% 세션 관리 플로우
        SessionHandler --> DynamoDB
        SessionHandler -.-> |세션 생성/조회/삭제| DynamoDB
    
        %% 파일 업로드 플로우
        FileHandler --> DynamoDB
        FileHandler --> S3Files
        FileHandler -.-> |파일 메타데이터 저장| DynamoDB
        FileHandler -.-> |CSV 파일 저장| S3Files
    
        %% 프로젝트 생성 플로우
        ProjectGenerator --> DynamoDB
        ProjectGenerator --> S3Files
        ProjectGenerator --> BedrockAgent
        ProjectGenerator --> S3Projects
        ProjectGenerator -.-> |세션 상태 업데이트| DynamoDB
        ProjectGenerator -.-> |CSV 파일 읽기| S3Files
        ProjectGenerator -.-> |AI 코드 생성 요청| BedrockAgent
        ProjectGenerator -.-> |생성된 프로젝트 저장| S3Projects
    
        %% 비동기 처리
        ProjectGenerator -.-> |Self Invoke<br/>Worker Mode| ProjectGenerator
    
        %% 프론트엔드 컴포넌트 흐름
        Browser --> MainContent
        MainContent --> ProjectSetup
        ProjectSetup --> FileUpload
        FileUpload --> GeneratingState
        GeneratingState --> ProjectResult
        GeneratingState --> ProjectError
    
        %% 데이터 플로우 상세 설명
        subgraph "상세 처리 플로우"
            direction TB
            Step1[1️⃣ 세션 생성<br/>60분 유효기간]
            Step2[2️⃣ CSV 파일 업로드<br/>최대 20개, 10MB 제한]
            Step3[3️⃣ 프로젝트 설정<br/>Spring Boot 메타데이터]
            Step4[4️⃣ 비동기 생성 시작<br/>즉시 202 응답]
            Step5[5️⃣ CSV 데이터 분석<br/>컬럼 타입 추론]
            Step6[6️⃣ Bedrock AI 호출<br/>Spring Boot 코드 생성]
            Step7[7️⃣ ZIP 파일 생성<br/>완성된 프로젝트]
            Step8[8️⃣ 다운로드 URL 제공<br/>Pre-signed URL, 1시간 유효]
    
            Step1 --> Step2 --> Step3 --> Step4 --> Step5 --> Step6 --> Step7 --> Step8
        end
    
        %% API 엔드포인트 상세
        subgraph "API Endpoints"
            direction TB
            SessionAPI["/api/session<br/>POST: 세션 생성<br/>GET: 세션 조회<br/>DELETE: 세션 삭제<br/>PATCH: 상태 업데이트"]
            FileAPI["/api/session/{id}/files<br/>POST: 파일 업로드<br/>GET: 파일 목록<br/>DELETE: 파일 삭제"]
            ProjectAPI["/api/session/{id}/generate<br/>POST: 프로젝트 생성"]
        end
    
        %% 생성되는 Spring Boot 프로젝트 구조
        subgraph "Generated Spring Boot Project"
            direction TB
            SpringApp[🌱 Application.java<br/>메인 애플리케이션]
            Entities[📋 Entity Classes<br/>JPA 엔티티]
            Repositories[🗄️ Repository Interfaces<br/>데이터 액세스]
            Services[⚙️ Service Classes<br/>비즈니스 로직]
            Controllers[🌐 REST Controllers<br/>API 엔드포인트]
            PomXml[📦 pom.xml<br/>Maven 설정]
            Properties[⚙️ application.properties<br/>설정 파일]
    
            SpringApp --> Entities --> Repositories --> Services --> Controllers
            PomXml --> SpringApp
            Properties --> SpringApp
        end
    
        %% 스타일링
        classDef userClass fill:#e1f5fe,stroke:#01579b,stroke-width:2px
        classDef frontendClass fill:#f3e5f5,stroke:#4a148c,stroke-width:2px
        classDef lambdaClass fill:#fff3e0,stroke:#e65100,stroke-width:2px
        classDef awsServiceClass fill:#e8f5e8,stroke:#1b5e20,stroke-width:2px
        classDef aiClass fill:#fce4ec,stroke:#880e4f,stroke-width:2px
        classDef processClass fill:#f1f8e9,stroke:#33691e,stroke-width:2px
    
        class User,Browser userClass
        class MainContent,ProjectSetup,FileUpload,GeneratingState,ProjectResult,ProjectError frontendClass
        class SessionHandler,FileHandler,ProjectGenerator lambdaClass
        class DynamoDB,S3Files,S3Projects,APIGateway awsServiceClass
        class BedrockAgent aiClass
        class Step1,Step2,Step3,Step4,Step5,Step6,Step7,Step8 processClass
```

## 🔍 **시스템 아키텍처 주요 특징**
### **1. 프론트엔드 (React + TypeScript)**
- **최신 기술 스택**: React 19.1.0, TypeScript 5.8.3, Vite 7.0.4
- **반응형 SPA**: 직관적인 사용자 인터페이스
- **실시간 상태 관리**: 세션 기반 진행 상황 추적

### **2. 서버리스 백엔드 (AWS Lambda)**
- **3개의 전용 Lambda 함수**: 각각 세션 관리, 파일 처리, 프로젝트 생성 담당
- **API Gateway**: RESTful API 엔드포인트 제공
- **비동기 처리**: 긴 작업은 백그라운드에서 처리

### **3. 데이터 저장소**
- **DynamoDB**: 세션 메타데이터와 파일 정보 저장
- **S3**: CSV 파일과 생성된 프로젝트 ZIP 파일 저장
- **세션 관리**: 60분 유효기간, TTL 자동 정리

### **4. AI 코드 생성**
- **Amazon Bedrock Agent**: CSV 데이터를 분석하여 완전한 Spring Boot 코드 생성
- **지능적 타입 추론**: 컬럼 데이터에서 Java 타입 자동 결정
- **완전한 MVC 구조**: Controller, Service, Repository, Entity 생성

### **5. 사용자 여정**
1. **세션 생성** → **CSV 업로드** → **프로젝트 설정** → **생성 요청**
2. **비동기 처리** → **AI 코드 생성** → **ZIP 패키징** → **다운로드 제공**

이 시스템은 **서버리스 아키텍처**와 **AI 기반 코드 생성**을 결합하여, 사용자가 CSV 데이터만으로 완전한 Spring Boot 애플리케이션을 몇 분 만에 생성할 수 있는 혁신적인 도구입니다! 🚀
