import {expect} from 'vitest';
import type {AxiosRequestConfig, AxiosResponse} from 'axios';
import {Flow, Root} from '../../../block/Flow.ts';
import {encode} from '../../../util/Serialize.ts';
import {shouldHappen} from '../../../util/test-util.ts';
import {httpRequest, type HttpClient} from '../HttpClient.ts';
import '../../../index.ts';

function readHeader(config: AxiosRequestConfig, name: string): unknown {
  const headers = config.headers as {get?: (key: string) => unknown} & Record<string, unknown>;
  if (!headers) return undefined;
  if (typeof headers.get === 'function') {
    const val = headers.get(name);
    if (val !== undefined) return val;
  }
  return headers[name] ?? headers[name.toLowerCase()];
}

describe('http upload helpers', () => {
  it('encodes Blob, File, and FormData via encodeToUnknown without throwing', () => {
    const blob = new Blob(['hello'], {type: 'text/plain'});
    const file = new File(['hello world'], 'hello.txt', {type: 'text/plain'});
    const formData = new FormData();
    formData.append('file', file, file.name);

    expect(() => encode(blob)).not.toThrow();
    expect(() => encode(file)).not.toThrow();
    expect(() => encode(formData)).not.toThrow();
  });

  it('builds multipart FormData in http:create-form-data', () => {
    const flow = new Flow();
    const file = new File(['abc'], 'doc.txt', {type: 'text/plain'});
    const blob = new Blob(['xyz'], {type: 'application/octet-stream'});

    flow.load({
      fd: {
        '#is': 'http:create-form-data',
        '#extend': {baseKey: 'baseVal', ignored: null},
        '#custom': [
          {name: 'file', type: 'object'},
          {name: 'blob', type: 'object'},
          {name: 'tags', type: 'array'},
          {name: 'meta', type: 'object'},
          {name: 'empty', type: 'string'},
        ],
        'file': file,
        'blob': blob,
        'tags': ['a', 'b'],
        'meta': {count: 2},
      },
    });
    Root.run();

    const out = flow.queryValue('fd.#output') as FormData;
    expect(out).toBeInstanceOf(FormData);
    expect(out.get('baseKey')).toBe('baseVal');
    expect(out.has('ignored')).toBe(false);
    expect(out.has('empty')).toBe(false);
    const gotFile = out.get('file') as File;
    expect(gotFile).toBeInstanceOf(File);
    expect(gotFile.name).toBe('doc.txt');
    expect(out.get('blob')).toBeInstanceOf(Blob);
    expect(out.getAll('tags')).toEqual(['a', 'b']);
    expect(out.get('meta')).toBe('{"count":2}');

    flow.destroy();
  });

  it('adjusts headers appropriately for FormData and Blob/File without forcing application/json', async () => {
    const seenConfigs: AxiosRequestConfig[] = [];
    const adapter = async (config: AxiosRequestConfig): Promise<AxiosResponse> => {
      seenConfigs.push(config);
      return {
        data: {ok: true},
        status: 200,
        statusText: 'OK',
        headers: {},
        config: config as AxiosResponse['config'],
      };
    };

    const formData = new FormData();
    formData.append('f', new File(['123'], 'a.txt', {type: 'text/plain'}));
    await httpRequest({url: 'https://example.test/upload', method: 'POST', data: formData, adapter});

    const typedFile = new File(['123'], 'a.png', {type: 'image/png'});
    await httpRequest({url: 'https://example.test/put', method: 'PUT', data: typedFile, adapter});

    const rawBlob = new Blob(['123']);
    await httpRequest({url: 'https://example.test/put-bin', method: 'PUT', data: rawBlob, adapter});

    await httpRequest({
      url: 'https://example.test/put-explicit',
      method: 'PUT',
      data: rawBlob,
      headers: {'Content-Type': 'application/custom'},
      adapter,
    });

    expect(readHeader(seenConfigs[0], 'content-type')).not.toBe('application/json');
    expect(readHeader(seenConfigs[1], 'content-type')).toBe('image/png');
    expect(readHeader(seenConfigs[2], 'content-type')).toBe('application/octet-stream');
    expect(readHeader(seenConfigs[3], 'content-type')).toBe('application/custom');
  });

  it('emits upload progress and supports AbortSignal cancellation in http:fetch', async () => {
    let lastSignal: AbortSignal | undefined;
    let rejectPending: ((err: Error) => void) | undefined;

    const mockClient: HttpClient = {
      request(config) {
        lastSignal = config.signal as AbortSignal;
        if (config.url === 'https://example.test/progress') {
          config.onUploadProgress?.({loaded: 50, total: 100, bytes: 50, lengthComputable: true});
          return Promise.resolve({data: {done: true}, status: 200, statusText: 'OK', headers: {}});
        }
        return new Promise((_resolve, reject) => {
          rejectPending = reject;
          lastSignal?.addEventListener('abort', () => rejectPending?.(new Error('aborted')));
        });
      },
    };

    const progressValues: unknown[] = [];
    const flow = new Flow();
    flow.load({
      fetcher: {
        '#is': 'http:fetch',
        'client': mockClient,
        'method': 'POST',
        'url': 'https://example.test/progress',
        'requestBody': new Blob(['hello']),
      },
    });
    const fetcher = flow.getValue('fetcher') as {
      getValue: (k: string) => unknown;
      getProperty: (k: string) => any;
      onCancel: (v: unknown) => void;
    };
    fetcher.getProperty('progress').listen({
      onChange() {
        const v = fetcher.getValue('progress');
        if (v !== undefined) progressValues.push(v);
      },
    });
    Root.run();

    await shouldHappen(() => fetcher.getValue('status') === 200);
    expect(progressValues).toEqual([50, 100]);
    expect(fetcher.getValue('#output')).toEqual({done: true});
    flow.destroy();

    // Cancellation aborts signal
    const flow2 = new Flow();
    flow2.load({
      fetcher: {
        '#is': 'http:fetch',
        'client': mockClient,
        'method': 'POST',
        'url': 'https://example.test/hang',
        'requestBody': new Blob(['hello']),
      },
    });
    const fetcher2 = flow2.getValue('fetcher') as {onCancel: (v: unknown) => void};
    Root.run();
    expect(lastSignal?.aborted).toBe(false);
    fetcher2.onCancel({});
    expect(lastSignal?.aborted).toBe(true);
    flow2.destroy();
  });
});
