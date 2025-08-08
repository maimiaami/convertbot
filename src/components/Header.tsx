import React from 'react';
import './Header.css';

const Header: React.FC = () => {
  return (
      <header className="header">
        <div className="header-container">
          <div className="header-icon">
            <div className="diamond-icon pink"></div>
          </div>
          <div className="header-content">
            <h1 className="main-title">CSV2Spring</h1>
            <div className="subtitle-container">
              <p className="subtitle">Turn any CSV file into a Spring Boot project instantly.</p>
              <p className="subtitle">This is useful for rapid prototyping and development.</p>
            </div>
          </div>
          <div className="header-decoration">
            <div className="diamond-icon green"></div>
          </div>
        </div>
      </header>
  );
};

export default Header;
