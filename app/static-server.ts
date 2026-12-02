import './browser-logging.ts';
import './styles.ts';
import {Root} from '@ticlo/core';
import {FrameServerConnection} from '@ticlo/html';
import {StaticStorage} from '@ticlo/remote-storage';
import '@ticlo/react';
import '@ticlo/ui';
import '@ticlo/chart';
import '@ticlo/test';
import './sample-blocks.ts';
import {initialUrlParams} from './url-state.ts';
import {mountSecretPreferences} from './SecretPreferences.tsx';

const editors: Window[] = [];
mountSecretPreferences();
window.addEventListener('beforeunload', () => {
  for (const editor of editors) {
    if (!editor.closed) {
      editor.close();
    }
  }
});

const button = document.querySelector('button');
const status = document.getElementById('status');
const params = initialUrlParams();
const host = params.get('host') || 'http://127.0.0.1:8011';
const requestedLib = params.get('defaultLib') || undefined;
const project = requestedLib ?? '#root';
const storage = new StaticStorage(host);

(async () => {
  await Root.instance.setStorage(storage);
  await Root.instance.start(
    requestedLib || params.has('flow') ? {[project]: {flows: params.getAll('flow')}} : undefined
  );
  status.textContent = `Loaded project: ${project}`;
  button.disabled = false;
  button.addEventListener('click', () => {
    const editor = window.open('./editor.html', '_blank');
    if (editor) {
      editors.push(editor);
      new FrameServerConnection(editor, Root.instance);
    }
  });
})().catch((error) => {
  status.textContent = `Failed to load flows: ${error.message}`;
  console.error(error);
});
