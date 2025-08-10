# CSV2Spring 🚀

> **CSV 파일을 Spring Boot 프로젝트로 즉시 변환**  
> AI 기반 자동 코드 생성으로 완전한 Spring Boot 애플리케이션을 몇 분 만에 생성하세요.

![CSV2Spring Demo](https://img.shields.io/badge/Status-Active-brightgreen)
![React](https://img.shields.io/badge/React-19.1.0-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8.3-blue)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot-4.0.0-green)
![AWS Lambda](https://img.shields.io/badge/AWS-Lambda-orange)
![Bedrock](https://img.shields.io/badge/Amazon-Bedrock-red)

## 🎯 개요

CSV 파일을 업로드하면 **Amazon Bedrock AI**가 완전한 **Spring Boot 프로젝트**를 자동 생성합니다. MVC 아키텍처, RESTful API, JPA 엔티티까지 모든 것이 포함됩니다.

## 🏗️ 시스템 아키텍처

```mermaid
graph TB
    User[👤 사용자] --> Browser[🌐 React Frontend]
    Browser --> APIGateway[🔗 AWS API Gateway]
    
    APIGateway --> SessionHandler[⚡ Session Handler]
    APIGateway --> FileHandler[⚡ File Handler]
    APIGateway --> ProjectGenerator[⚡ Project Generator]
    
    SessionHandler --> DynamoDB[🗄️ DynamoDB<br/>세션 관리]
    FileHandler --> S3Files[📦 S3<br/>CSV 파일]
    ProjectGenerator --> BedrockAI[🤖 Bedrock AI<br/>코드 생성]
    ProjectGenerator --> S3Projects[📦 S3<br/>프로젝트 ZIP]
    
    ProjectGenerator -.-> |비동기 처리| ProjectGenerator
    
    classDef aws fill:#ff9900,stroke:#232f3e,stroke-width:2px,color:#fff
    classDef frontend fill:#61dafb,stroke:#20232a,stroke-width:2px
    classDef ai fill:#ff6b6b,stroke:#c92a2a,stroke-width:2px,color:#fff
    
    class APIGateway,DynamoDB,S3Files,S3Projects,SessionHandler,FileHandler,ProjectGenerator aws
    class Browser frontend
    class BedrockAI ai
```

### 📊 작동 과정
``` mermaid
sequenceDiagram
    participant 사용자
    participant Frontend
    participant Lambda
    participant Bedrock_AI as Bedrock AI
    participant S3

    사용자->>Frontend: CSV 업로드
    Frontend->>Lambda: 세션 생성 & 파일 업로드
    Lambda->>S3: CSV 저장
    
    Frontend->>Lambda: 프로젝트 생성 요청
    Lambda->>Bedrock_AI: 코드 생성 요청
    Bedrock_AI-->>Lambda: Spring Boot 코드
    Lambda->>S3: ZIP 파일 생성
    Lambda-->>Frontend: 다운로드 URL 제공
```

## ✨ 주요 기능

- 📁 **최대 20개 CSV 파일** 동시 업로드
- 🤖 **AI 기반 코드 생성** - 컬럼 타입 자동 추론
- 🏗️ **완전한 MVC 구조** - Controller, Service, Repository, Entity
- ⚡ **빠른 생성** - 비동기 처리로 즉시 응답
- 📱 **반응형 UI** - 실시간 진행 상황 표시

## 🛠️ 기술 스택

**프론트엔드**: React 19.1.0, TypeScript 5.8.3, Vite 7.0.4
**백엔드**: AWS Lambda, API Gateway, DynamoDB, S3, Bedrock AI
**생성 결과**: Spring Boot, Maven, JPA, H2 Database

## 🚀 빠른 시작

``` bash
    # 1. 저장소 복제 및 설치
    git clone https://github.com/yourusername/csv2spring.git
    cd csv2spring
    npm install
    
    # 2. 개발 서버 시작
    npm run dev
    
    # 3. 브라우저에서 접속
    # http://localhost:5173
```

## 📖 사용법

1. **CSV 업로드** - 드래그&드롭으로 파일 업로드
2. **프로젝트 설정** - Group ID, Artifact ID, Spring Boot 버전 선택
3. **생성 시작** - AI가 자동으로 완전한 프로젝트 생성
4. **다운로드** - ZIP 파일을 받아 IDE에서 실행

🔍 생성되는 프로젝트 구조

``` 
    your-project/
    ├── src/main/java/com/yourcompany/yourproject/
    │   ├── YourProjectApplication.java    # 메인 애플리케이션
    │   ├── controller/                    # REST API
    │   ├── service/                       # 비즈니스 로직
    │   ├── repository/                    # 데이터 액세스
    │   └── model/                         # JPA 엔티티
    ├── src/main/resources/
    │   └── application.properties         # 설정 파일
    └── pom.xml                           # Maven 의존성
```

## 🔧 개발 환경

``` bash
    # 개발 명령어
    npm run dev          # 개발 서버
    npm run build        # 프로덕션 빌드
    npm run preview      # 빌드 미리보기
```

환경 변수 (`.env`):

``` env
    VITE_API_BASE_URL=https://your-api-gateway-url
```

## 🤝 기여하기

1. Fork → Branch 생성 → 변경사항 커밋 → Push → Pull Request
2. 자세한 내용: [CONTRIBUTING.md](CONTRIBUTING.md)

## 📄 라이센스

MIT License - [LICENSE](LICENSE) 참조
**CSV2Spring Team ❤️**
_데이터에서 애플리케이션까지, 단 몇 분이면 충분합니다!_ 🚀
