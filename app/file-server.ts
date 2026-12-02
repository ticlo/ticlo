import './styles.ts';
import {Root} from '@ticlo/core';
import {FrameServerConnection} from '@ticlo/html';
import {RemoteStorage} from '@ticlo/remote-storage';
import '@ticlo/react';
import '@ticlo/ui';
import '@ticlo/chart';
import '@ticlo/test';
import './sample-blocks.ts';
import {initialUrlParams} from './url-state.ts';
import {mountSecretPreferences} from './SecretPreferences.tsx';

const params = initialUrlParams();
const storage = new RemoteStorage({baseURL: params.get('host') || 'http://127.0.0.1:8010/file'});
const requestedLib = params.get('defaultLib') || undefined;
const project = requestedLib ?? '#root';

const button = document.querySelector('button');
const status = document.getElementById('status');
const editors: Window[] = [];
mountSecretPreferences();

window.addEventListener('beforeunload', () => {
  for (const editor of editors) {
    if (!editor.closed) editor.close();
  }
});

Root.instance
  .setStorage(storage)
  .then(() =>
    Root.instance.start(requestedLib || params.has('flow') ? {[project]: {flows: params.getAll('flow')}} : undefined)
  )
  .then(() => {
    status.textContent = `Loaded project: ${project}`;
    button.disabled = false;
    button.addEventListener('click', () => {
      const editor = window.open('./editor.html', '_blank');
      if (editor) {
        editors.push(editor);
        new FrameServerConnection(editor, Root.instance);
      }
    });
  })
  .catch((error) => {
    status.textContent = `Failed to load flows: ${error.message}`;
  });
