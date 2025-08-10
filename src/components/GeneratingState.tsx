import React from 'react';

const GeneratingState: React.FC = () => {
  return (
      <div className="generating-state">
        <div className="generating-content">
          <div className="generating-spinner">
            <div className="spinner-circle"></div>
          </div>
          <h2 className="generating-title">Generating Project...</h2>
          <p className="generating-description">
            Analyzing CSV files and generating Spring Boot project.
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
