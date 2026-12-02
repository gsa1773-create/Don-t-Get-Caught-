import React from 'react';
import { MasterPage } from './pages/MasterPage';
import { CameraPage } from './pages/CameraPage';

export const App: React.FC = () => {
  const path = window.location.pathname.toLowerCase();

  if (path.startsWith('/camera')) {
    return <CameraPage />;
  }

  return <MasterPage />;
};

export default App;
