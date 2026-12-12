import React, {act} from 'react';
import {vi} from 'vitest';
import {Block, encode, Event, Flow, getDefaultFuncData, getOutputDesc, globalFunctions} from '@ticlo/core';
import {WorkerFunctionGen} from '@ticlo/core/worker/WorkerFunctionGen.ts';
import type {HttpClient} from '@ticlo/core/functions/http/HttpClient.ts';
import {ComponentContext, ElementMap, metaKey, TicloComp} from '@ticlo/react';
import '../../react/style/index.css';
import {creatReactRoot, type ReactRoot} from '../../react/functions/__spec__/render.ts';
import {registerUiCallback, UiEvent, unregisterUiCallback} from '../index.ts';

function getRegistered(id: string) {
  const dispatcher = globalFunctions.listen(id, null);
  const factory = dispatcher?.getValue();
  return {desc: factory?.desc, factory};
}

function getFirstEl(elementMap: ElementMap, block: Block): HTMLElement {
  const el = elementMap.getElements(block)?.[0];
  expect(el).toBeInstanceOf(HTMLElement);
  return el as HTMLElement;
}

function selectFiles(input: HTMLInputElement, files: File[]) {
  const dt = new DataTransfer();
  for (const file of files) {
    dt.items.add(file);
  }
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: dt.files,
  });
  input.dispatchEvent(new window.Event('change', {bubbles: true}));
}

async function flushUi(ms = 30) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function waitUntil(fn: () => boolean, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fn()) return;
    await flushUi(15);
  }
  expect(fn()).toBe(true);
}

describe('ui:upload and ui:upload-dragger', () => {
  let root: ReactRoot;
  let previousActEnv: boolean | undefined;

  beforeEach(() => {
    const env = globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean};
    previousActEnv = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = true;
    root = creatReactRoot();
    document.body.append(root.div);
  });

  afterEach(() => {
    act(() => root.remove());
    (globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = previousActEnv;
  });

  it('registers ui:upload and ui:upload-dragger metadata, ElementMap ownership, #addon, and custom triggers', async () => {
    const uploadReg = getRegistered('ui:upload');
    const draggerReg = getRegistered('ui:upload-dragger');

    expect(uploadReg.desc?.tags).toContain('react-comp');
    expect(uploadReg.desc?.configs).toContain('#order');
    expect(uploadReg.factory?.getMeta(metaKey)).toBeTruthy();
    expect(getOutputDesc(uploadReg.desc)).toBeNull();

    expect(draggerReg.desc?.tags).toContain('react-comp');
    expect(draggerReg.desc?.configs).toContain('#order');
    expect(draggerReg.factory?.getMeta(metaKey)).toBeTruthy();

    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      upload: {
        ...getDefaultFuncData(uploadReg.desc),
        '#addon': ['#-tip'],
        '#-tip': {'#is': 'ui:tooltip', 'title': 'Upload Tip'},
        '#order': ['customBtn'],
        'customBtn': {'#is': 'ui:button', 'content': 'Pick Document'},
      },
      dragger: {
        ...getDefaultFuncData(draggerReg.desc),
        height: 140,
      },
    });
    const uploadBlock = flow.getValue('upload') as Block;
    const customBtnBlock = flow.queryValue('upload.customBtn') as Block;
    const draggerBlock = flow.getValue('dragger') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <div>
          <TicloComp block={uploadBlock} />
          <TicloComp block={draggerBlock} />
        </div>
      </ComponentContext.Provider>
    );

    const uploadOuter = getFirstEl(elementMap, uploadBlock);
    const customBtnEl = getFirstEl(elementMap, customBtnBlock);
    const draggerOuter = getFirstEl(elementMap, draggerBlock);

    expect(uploadOuter.textContent).toContain('Pick Document');
    expect(elementMap.findElementFromParent(customBtnEl, root.div)).toBe(customBtnEl);
    expect(elementMap.getBlock(uploadOuter)).toBe(uploadBlock);

    expect(draggerOuter.querySelector('.ant-upload-drag')).toBeInstanceOf(HTMLElement);
    expect(draggerOuter.textContent).toContain('Click or drag file to this area to upload');
    expect(elementMap.getBlock(draggerOuter)).toBe(draggerBlock);

    flow.destroy();
  });

  it('keeps local mode network-free, outputs sanitized metadata + live files, prunes on remove, and serializes safely', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const flow = new Flow();
    const elementMap = new ElementMap();
    try {
      flow.load({
        up: {
          '#is': 'ui:upload',
          '#optional': ['files', 'onChange', 'onRemove'],
          'multiple': true,
        },
      });
      const upBlock = flow.getValue('up') as Block;

      await root.waitRender(
        <ComponentContext.Provider
          value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
        >
          <TicloComp block={upBlock} />
        </ComponentContext.Provider>
      );

      const upOuter = getFirstEl(elementMap, upBlock);
      const fileInput = upOuter.querySelector('input[type="file"]') as HTMLInputElement;
      const file1 = new File(['hello world'], 'notes.txt', {type: 'text/plain'});

      await act(async () => {
        selectFiles(fileInput, [file1]);
      });
      await flushUi();

      expect(fetchSpy).not.toHaveBeenCalled();

      const fileList = upBlock.getValue('fileList') as Array<Record<string, unknown>>;
      expect(fileList).toHaveLength(1);
      expect(fileList[0]).toMatchObject({name: 'notes.txt', size: 11, type: 'text/plain'});
      expect(fileList[0]).not.toHaveProperty('originFileObj');
      expect(fileList[0]).not.toHaveProperty('xhr');
      expect(fileList[0]).not.toHaveProperty('thumbUrl');

      const liveFiles = upBlock.getValue('files') as File[];
      expect(liveFiles).toHaveLength(1);
      expect(liveFiles[0]).toBe(file1);

      const changeEv = upBlock.getValue('onChange') as UiEvent;
      expect(changeEv).toBeInstanceOf(UiEvent);
      expect(() => JSON.parse(encode(changeEv))).not.toThrow();

      // flow.save() stays pure JSON metadata without File blobs
      const saved = flow.save();
      expect(() => JSON.stringify(saved)).not.toThrow();

      // Remove item via UI remove button -> prunes fileList and live files
      const removeBtn = upOuter.querySelector(
        'button[title="Remove file"], .ant-upload-list-item-action'
      ) as HTMLButtonElement;
      await act(async () => {
        removeBtn.click();
      });
      await flushUi();

      expect(upBlock.getValue('fileList')).toEqual([]);
      expect(upBlock.getValue('files')).toEqual([]);
      expect(upBlock.getValue('onRemove')).toBeInstanceOf(UiEvent);

      flow.destroy();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('rejects oversized files via maxSize and gates onReject strictly on #optional', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      opted: {
        '#is': 'ui:upload',
        '#optional': ['maxSize', 'onReject'],
        'maxSize': 5,
      },
      unopted: {
        '#is': 'ui:upload',
        '#optional': ['maxSize'],
        'maxSize': 5,
      },
    });
    const optedBlock = flow.getValue('opted') as Block;
    const unoptedBlock = flow.getValue('unopted') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <div>
          <TicloComp block={optedBlock} />
          <TicloComp block={unoptedBlock} />
        </div>
      </ComponentContext.Provider>
    );

    const optedInput = getFirstEl(elementMap, optedBlock).querySelector('input[type="file"]') as HTMLInputElement;
    const unoptedInput = getFirstEl(elementMap, unoptedBlock).querySelector('input[type="file"]') as HTMLInputElement;

    const tooBig = new File(['0123456789'], 'big.bin', {type: 'application/octet-stream'});
    await act(async () => {
      selectFiles(optedInput, [tooBig]);
      selectFiles(unoptedInput, [tooBig]);
    });
    await flushUi();

    expect(optedBlock.getValue('fileList') ?? []).toEqual([]);
    const rejectEv = optedBlock.getValue('onReject') as UiEvent;
    expect(rejectEv).toBeInstanceOf(UiEvent);
    expect(rejectEv.data).toMatchObject({
      reason: 'maxSize',
      maxSize: 5,
      file: expect.objectContaining({name: 'big.bin', size: 10}),
    });
    expect(() => encode(rejectEv)).not.toThrow();

    expect(unoptedBlock.getValue('onReject')).toBeUndefined();

    flow.destroy();
  });

  it('bridges into ui:form / ui:form-item and resets cleanly on form reset', async () => {
    const flow = new Flow();
    const elementMap = new ElementMap();
    flow.load({
      form: {
        '#is': 'ui:form',
        '#optional': ['submittedValues', 'onFinish', 'reset'],
        '#order': ['uploadItem', 'submitBtn'],
        'uploadItem': {
          '#is': 'ui:form-item',
          '#order': ['up'],
          'name': 'attachments',
          'rules': [{required: true, message: 'Please attach a file'}],
          'up': {'#is': 'ui:upload', '#optional': ['files']},
        },
        'submitBtn': {
          '#is': 'ui:button',
          '#optional': ['htmlType'],
          'htmlType': 'submit',
          'content': 'Submit',
        },
      },
    });
    const formBlock = flow.getValue('form') as Block;
    const upBlock = flow.queryValue('form.uploadItem.up') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={formBlock} />
      </ComponentContext.Provider>
    );

    const fileInput = getFirstEl(elementMap, upBlock).querySelector('input[type="file"]') as HTMLInputElement;
    const submitBtn = getFirstEl(elementMap, flow.queryValue('form.submitBtn') as Block) as HTMLButtonElement;

    const file = new File(['abc'], 'contract.pdf', {type: 'application/pdf'});
    await act(async () => {
      selectFiles(fileInput, [file]);
    });
    await flushUi();

    await act(async () => {
      submitBtn.click();
    });
    await waitUntil(() => Boolean(formBlock.getValue('onFinish') instanceof UiEvent));

    const submitted = formBlock.getValue('submittedValues') as {attachments: Array<Record<string, unknown>>};
    expect(submitted.attachments).toHaveLength(1);
    expect(submitted.attachments[0]).toMatchObject({name: 'contract.pdf', size: 3});
    expect(submitted.attachments[0]).not.toHaveProperty('originFileObj');

    // Reset clears form value and Upload fileList + live files
    await act(async () => {
      formBlock.setValue('reset', new Event('click'));
    });
    await flushUi();

    expect(upBlock.getValue('fileList') ?? []).toEqual([]);
    expect(upBlock.getValue('files')).toEqual([]);

    flow.destroy();
  });

  it('runs concurrent per-file uploadWorker with http:fetch + http:create-form-data, progress, errors, cancel abort, and cleanup', async () => {
    const requests: Array<{
      url?: string;
      data: unknown;
      signal?: AbortSignal;
      resolve: (res: {data: unknown; status: number; statusText: string; headers: Record<string, string>}) => void;
      reject: (err: Error) => void;
      onProgress?: (e: {loaded: number; total: number}) => void;
    }> = [];

    const mockClient: HttpClient = {
      request(config) {
        return new Promise((resolve, reject) => {
          const rec = {
            url: config.url,
            data: config.data,
            signal: config.signal as AbortSignal | undefined,
            resolve: resolve as any,
            reject,
            onProgress: config.onUploadProgress as ((e: {loaded: number; total: number}) => void) | undefined,
          };
          rec.signal?.addEventListener('abort', () => reject(new Error('Request aborted')));
          requests.push(rec);
        });
      },
    };

    const flow = new Flow();
    const elementMap = new ElementMap();

    WorkerFunctionGen.registerType(
      {
        '#is': '',
        '#inputs': {
          '#is': '',
          '#custom': [
            {name: 'file', type: 'object'},
            {name: 'uid', type: 'string'},
            {name: 'name', type: 'string'},
            {name: 'size', type: 'number'},
            {name: 'type', type: 'string'},
          ],
        },
        'fd': {
          '#is': 'http:create-form-data',
          '#custom': [
            {name: 'file', type: 'object'},
            {name: 'filename', type: 'string'},
          ],
          '~file': '##.#inputs.file',
          '~filename': '##.#inputs.name',
        },
        'fetch': {
          '#is': 'http:fetch',
          'method': 'POST',
          'url': 'https://upload.example.test/files',
          'client': mockClient,
          '~requestBody': '##.fd.#output',
        },
        '#outputs': {
          '#is': '',
          '~#return': '##.fetch.#output',
          '~progress': '##.fetch.progress',
        },
      },
      {id: ':http-upload-worker', name: 'http-upload-worker'},
      undefined,
      flow.getFuncModule()
    );

    flow.load({
      dragger: {
        '#is': 'ui:upload-dragger',
        '#optional': ['onChange', 'onRemove'],
        'multiple': true,
        'uploadWorker': ':http-upload-worker',
      },
    });
    const draggerBlock = flow.getValue('dragger') as Block;

    await root.waitRender(
      <ComponentContext.Provider
        value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
      >
        <TicloComp block={draggerBlock} />
      </ComponentContext.Provider>
    );

    const draggerOuter = getFirstEl(elementMap, draggerBlock);
    const fileInput = draggerOuter.querySelector('input[type="file"]') as HTMLInputElement;

    const f1 = new File(['one'], 'first.txt', {type: 'text/plain'});
    const f2 = new File(['two'], 'second.txt', {type: 'text/plain'});
    const f3 = new File(['three'], 'third.txt', {type: 'text/plain'});

    await act(async () => {
      selectFiles(fileInput, [f1, f2, f3]);
    });

    // All 3 concurrent http:fetch uploads started with FormData bodies
    await waitUntil(() => requests.length === 3);
    expect(requests.every((r) => r.data instanceof FormData)).toBe(true);
    expect((requests[0].data as FormData).get('filename')).toBe('first.txt');

    // Progress updates first file
    await act(async () => {
      requests[0].onProgress?.({loaded: 45, total: 100});
    });
    await waitUntil(() => {
      const list = draggerBlock.getValue('fileList') as Array<{name: string; status?: string; percent?: number}>;
      return list?.[0]?.percent === 45;
    });

    // File 1 succeeds with JSON response
    await act(async () => {
      requests[0].resolve({data: {id: 'file-1'}, status: 200, statusText: 'OK', headers: {}});
    });
    await waitUntil(() => {
      const list = draggerBlock.getValue('fileList') as Array<{name: string; status?: string; response?: unknown}>;
      return list?.find((f) => f.name === 'first.txt')?.status === 'done';
    });
    expect(
      (draggerBlock.getValue('fileList') as Array<{name: string; response?: unknown}>).find(
        (f) => f.name === 'first.txt'
      )?.response
    ).toEqual({id: 'file-1'});

    // File 2 fails with error
    await act(async () => {
      requests[1].reject(new Error('Server 500'));
    });
    await waitUntil(() => {
      const list = draggerBlock.getValue('fileList') as Array<{name: string; status?: string}>;
      return list?.find((f) => f.name === 'second.txt')?.status === 'error';
    });

    // Cancelling/removing in-flight File 3 aborts its http:fetch AbortSignal
    expect(requests[2].signal?.aborted).toBe(false);
    const rows = [...draggerOuter.querySelectorAll('.ant-upload-list-item')];
    const thirdRow = rows.find((r) => r.textContent?.includes('third.txt'))!;
    const thirdRemoveBtn = thirdRow.querySelector('button') as HTMLButtonElement;
    await act(async () => {
      thirdRemoveBtn.click();
    });
    await waitUntil(() => requests[2].signal?.aborted === true);

    // Completed/cancelled worker slots were cleaned up and flow.save() omits #uploadWorkers_*
    const poolKeys = [...draggerBlock._props.keys()].filter(
      (k) => k.startsWith('#uploadWorkers_') && draggerBlock.getValue(k) !== undefined
    );
    expect(poolKeys).toHaveLength(1);
    const hostBlock = draggerBlock.getValue(poolKeys[0]) as Block;
    await waitUntil(
      () =>
        [...hostBlock._props.keys()].filter((k) => !k.startsWith('#') && hostBlock.getValue(k) !== undefined).length ===
        0
    );
    expect(JSON.stringify(flow.save())).not.toContain('#uploadWorkers_');

    // Missing worker ID reports error cleanly without throwing
    await act(async () => {
      draggerBlock.setValue('uploadWorker', ':does-not-exist');
    });
    await act(async () => {
      const nextFileInput = draggerOuter.querySelector('input[type="file"]') as HTMLInputElement;
      selectFiles(nextFileInput, [new File(['x'], 'missing.txt', {type: 'text/plain'})]);
    });
    await waitUntil(() => {
      const list = draggerBlock.getValue('fileList') as Array<{name: string; status?: string}>;
      return list?.some((f) => f.name === 'missing.txt' && f.status === 'error');
    });

    // Unmount cleans up runtime #uploadWorkers_* block
    await root.waitRender(<div />);
    await flushUi();
    const leftoverPools = [...draggerBlock._props.keys()].filter(
      (k) => k.startsWith('#uploadWorkers_') && draggerBlock.getValue(k) !== undefined
    );
    expect(leftoverPools).toHaveLength(0);

    flow.destroy();
  });

  it('supports synchronous callbackRefs (/beforeUpload and /customRequest) with unregister cleanup', async () => {
    const beforeId = 'test:upload-before';
    const customId = 'test:upload-custom';
    const seenNames: string[] = [];

    registerUiCallback(beforeId, (file: File) => {
      seenNames.push(file.name);
      return true;
    });
    registerUiCallback(customId, (opt: {file: File; onSuccess?: (body: unknown) => void}) => {
      opt.onSuccess?.({custom: true, file: opt.file.name});
      return {abort: (): void => undefined};
    });

    const flow = new Flow();
    const elementMap = new ElementMap();
    try {
      flow.load({
        up: {
          '#is': 'ui:upload',
          '#optional': ['callbackRefs'],
          'callbackRefs': {
            '/beforeUpload': beforeId,
            '/customRequest': customId,
          },
        },
      });
      const upBlock = flow.getValue('up') as Block;

      await root.waitRender(
        <ComponentContext.Provider
          value={{designMode: false, elementMap, select: () => false, addSelection: () => false}}
        >
          <TicloComp block={upBlock} />
        </ComponentContext.Provider>
      );

      const fileInput = getFirstEl(elementMap, upBlock).querySelector('input[type="file"]') as HTMLInputElement;
      await act(async () => {
        selectFiles(fileInput, [new File(['custom'], 'custom.txt', {type: 'text/plain'})]);
      });

      await waitUntil(() => {
        const list = upBlock.getValue('fileList') as Array<{name: string; status?: string; response?: unknown}>;
        return list?.[0]?.status === 'done';
      });
      expect(seenNames).toEqual(['custom.txt']);
      expect((upBlock.getValue('fileList') as Array<{response?: unknown}>)[0].response).toEqual({
        custom: true,
        file: 'custom.txt',
      });

      flow.destroy();
    } finally {
      unregisterUiCallback(beforeId);
      unregisterUiCallback(customId);
    }
  });
});
