import '/css/antd.css';
import '@ticlo/editor/style/index.css';
import '/css/icons.css';
import './icon-manager.scss';

import React from 'react';
import {createRoot} from 'react-dom/client';
import {IconManagerApp} from './IconManagerApp.tsx';

const container = document.getElementById('app');
if (container) {
  createRoot(container).render(<IconManagerApp />);
}
