// STARTER PLACEHOLDER: replace with your real app.
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

const box = { fontFamily: 'system-ui, sans-serif', maxWidth: 520, margin: '60px auto', padding: 24,
  border: '1px solid #ddd', borderRadius: 12 };

function Row({ label, value }) {
  const good = value === 'ok';
  return (
    <p style={{ fontSize: 18 }}>
      {good ? '✅' : '❌'} <b>{label}</b>: {good ? 'working' : String(value)}
    </p>
  );
}

function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch('/api/v1/health')
      .then((r) => r.json())
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div style={box}>
      <h1>ACG Platform is running 🎉</h1>
      <p>This is a placeholder page. It checks that every part of the stack can talk to each other.</p>
      <Row label="Website" value="ok" />
      {error && <Row label="API" value={error} />}
      {!data && !error && <p>Checking the API…</p>}
      {data && (
        <>
          <Row label="API" value={data.api} />
          <Row label="Database (MySQL)" value={data.database} />
          <Row label="Cache (Redis)" value={data.redis} />
        </>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
