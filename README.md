# CSV2Spring 🚀

> **Turn any CSV file into a Spring Boot project instantly.**  
> A powerful web application for rapid prototyping and development that automatically generates complete Spring Boot projects from your CSV data.

![CSV2Spring Demo](https://img.shields.io/badge/Status-Active-brightgreen)
![React](https://img.shields.io/badge/React-19.1.0-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8.3-blue)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot-4.0.0-green)
![Vite](https://img.shields.io/badge/Vite-7.0.4-purple)

## 🎯 Overview

CSV2Spring is a modern, intuitive web application that transforms CSV files into fully functional Spring Boot projects. Perfect for developers who need to quickly prototype applications based on existing data structures. Upload your CSV files, configure your project preferences, and download a complete Spring Boot application with proper MVC architecture, RESTful APIs, and database integration.

## ✨ Features

### 📊 Data Processing
- 📁 **Multi-File CSV Upload** - Support for up to 20 CSV files simultaneously
- 🔍 **Intelligent Data Analysis** - Automatically detects column types and relationships
- 📋 **Real-time Validation** - Instant feedback on file format and structure
- 🗂️ **File Management** - Easy add/remove files before generation

### 🏗️ Project Generation
- 🔧 **Customizable Project Settings** - Full control over Spring Boot configuration
- 📦 **Complete MVC Structure** - Generated controllers, services, repositories, and models
- 🌐 **RESTful API Generation** - Auto-created endpoints for CRUD operations
- 📋 **Project Structure Preview** - Visual representation of generated files
- ⚡ **Fast Generation** - Cloud-powered project creation

### 🎨 User Experience
- 📱 **Responsive Design** - Seamless experience across all devices
- 🎯 **Intuitive Interface** - Clean, modern UI with helpful tooltips
- 📊 **Real-time Progress** - Visual feedback during generation process
- 💾 **Session Persistence** - Your work is automatically saved
- 🔔 **Smart Notifications** - Informative popup messages

## 🛠️ Tech Stack

### Frontend Architecture
- **React 19.1.0** - Latest React with concurrent features
- **TypeScript 5.8.3** - Full type safety and IntelliSense
- **Vite 7.0.4** - Lightning-fast build tool and HMR
- **React Router 7.8.0** - Client-side routing with nested routes
- **CSS3 + Custom Variables** - Modern styling with design system
- **UUID v11** - Unique identifier generation

### Generated Backend Stack
- **Spring Boot** (4.0.0 / 3.5.5 / 3.4.9) - Enterprise-grade framework
- **Maven** - Dependency management and build automation
- **Spring Web** - RESTful web services
- **Spring Data JPA** - Database abstraction layer
- **H2 Database** - Embedded database for development
- **Apache Commons CSV** - CSV processing utilities

### Development Tools
- **ESLint** - Code quality and style enforcement
- **TypeScript ESLint** - TypeScript-specific linting rules
- **Vite Plugin React** - React Fast Refresh support

## 🚀 Getting Started

### Prerequisites

- **Node.js** 18.0+ (LTS recommended)
- **npm** 9.0+ or **yarn** 1.22+
- Modern web browser (Chrome 90+, Firefox 88+, Safari 14+)

### Quick Start

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/csv2spring.git
   cd csv2spring
   ```

2. **Install dependencies**
   ```bash
   npm install
   # or
   yarn install
   ```

3. **Start development server**
   ```bash
   npm run dev
   # or
   yarn dev
   ```

4. **Open your browser**
   ```
   http://localhost:5173
   ```

### Build for Production

```bash
# Build optimized production bundle
npm run build

# Preview production build locally
npm run preview
```

## 📖 Usage Guide
### Step 1: Upload CSV Files 📁
- **Drag & Drop**: Simply drag your CSV files onto the upload area
- **File Browser**: Click the upload area to select files from your computer
- **Multiple Files**: Upload up to 20 CSV files in a single project
- **File Validation**: Automatic format checking and error reporting

### Step 2: Configure Project Settings ⚙️
#### Basic Information
- **Name**: Your project's display name (e.g., "E-commerce API")
- **Description**: Brief project description for documentation
- **Spring Boot Version**: Choose from available stable and snapshot versions

#### Maven Configuration
- **Group ID**: Your organization's reverse domain (e.g., `com.yourcompany`)
- **Artifact ID**: Project identifier (e.g., ) `ecommerce-api`
- **Package Name**: Automatically generated from Group + Artifact

### Step 3: Generate Project 🔄
- Click **"Generate Project"** to start the creation process
- Monitor progress with real-time status updates
- Review the generated project structure in the preview

### Step 4: Download & Use 📥
- Click **"Download Project"** to get your ZIP file
- Extract and import into your favorite IDE
- Run with `mvn spring-boot:run` or your IDE's run configuration

## 🏗️ Generated Project Structure
```
your-project/
├── src/
│   ├── main/
│   │   ├── java/
│   │   │   └── com/yourcompany/yourproject/
│   │   │       ├── YourProjectApplication.java
│   │   │       ├── controller/          # REST Controllers
│   │   │       ├── service/            # Business Logic
│   │   │       ├── repository/         # Data Access Layer
│   │   │       └── model/             # JPA Entities
│   │   └── resources/
│   │       ├── application.properties
│   │       ├── static/                # Static Web Assets
│   │       └── templates/             # Thymeleaf Templates
│   └── test/
│       └── java/                      # Unit Tests
├── pom.xml                           # Maven Configuration
├── .gitignore                        # Git Ignore Rules
└── README.md                         # Project Documentation
```

## 🔧 Development
### Available Scripts
``` bash
  # Development
  npm run dev          # Start development server with HMR
  npm run build        # Build for production
  npm run preview      # Preview production build
  npm run lint         # Run ESLint code analysis
  npm run lint:fix     # Auto-fix ESLint issues

# Type Checking
npx tsc --noEmit     # TypeScript type checking
```

### Environment Setup
The application uses environment-based configuration. Create a `.env` file for local development:
``` env
VITE_API_BASE_URL=http://localhost:8080
VITE_SESSION_TIMEOUT=3600000
VITE_MAX_FILE_SIZE=10485760
```

## 🤝 Contributing
We welcome contributions! Please see our [Contributing Guide](CONTRIBUTING.md) for details.
1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License
This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
## 🙏 Acknowledgments
- React team for the amazing framework
- Spring Boot community for the excellent documentation
- All contributors who have helped improve this project

**Made with ❤️ by the CSV2Spring Team**
Turn your data into applications in seconds!
