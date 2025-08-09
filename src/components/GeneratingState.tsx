import React from 'react';

const GeneratingState: React.FC = () => {
  return (
      <div className="generating-state">
        <div className="generating-content">
          <div className="generating-spinner">
            <div className="spinner-circle"></div>
          </div>
          <h2 className="generating-title">프로젝트 생성중...</h2>
          <p className="generating-description">
            CSV 파일을 분석하고 Spring Boot 프로젝트를 생성하고 있습니다.
          </p>
          <div className="generating-dots">
            <span></span>
            <span></span>
            <span></span>
          </div>
        </div>
      </div>
  );
};

export default GeneratingState;
