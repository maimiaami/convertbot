import React from 'react';
import './Footer.css';

const Footer: React.FC = () => {
  return (
      <footer className="footer">
        <div className="footer-container">
          <div className="footer-decoration">
            <div className="plane-icon">✈️</div>
          </div>
          <p className="footer-text">
            Transform your CSV data into Spring Boot projects instantly
          </p>
        </div>
      </footer>
  );
};

export default Footer;
