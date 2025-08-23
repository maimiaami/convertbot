import React, { useState, type ChangeEvent, type FormEvent } from 'react';

type Message = {
  from: 'bot' | 'user';
  text: string;
};

const ChatBot: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([
    { from: 'bot', text: 'Welcome! Upload your CSV files to get started.' }
  ]);
  const [input, setInput] = useState<string>('');
  const [waitingFor, setWaitingFor] = useState<'csv' | 'projectName' | string>('csv');

  const sendMessage = async (msg: string) => {
    setMessages(prev => [...prev, { from: 'user', text: msg }]);
    // TODO: Call backend API here based on waitingFor state
    // Example: if waitingFor === 'csv', upload file; else, send project info
    // Then update messages and waitingFor accordingly
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // TODO: Upload file to backend
    setMessages(prev => [...prev, { from: 'user', text: `Uploaded: ${file.name}` }]);
    setWaitingFor('projectName');
    setMessages(msgs => [...msgs, { from: 'bot', text: 'What should we name your project?' }]);
  };

  return (
    <div>
      <div style={{ height: 300, overflowY: 'auto', border: '1px solid #ccc', padding: 10 }}>
        {messages.map((m, i) => (
          <div key={i} style={{ textAlign: m.from === 'bot' ? 'left' : 'right' }}>
            <b>{m.from === 'bot' ? 'Bot' : 'You'}:</b> {m.text}
          </div>
        ))}
      </div>
      {waitingFor === 'csv' ? (
        <input type="file" accept=".csv" onChange={handleFileUpload} />
      ) : (
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); sendMessage(input); setInput(''); }}>
          <input value={input} onChange={e => setInput(e.target.value)} />
          <button type="submit">Send</button>
        </form>
      )}
    </div>
  );
};

export default ChatBot;