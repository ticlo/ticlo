import React, {useCallback, useEffect, useMemo, useRef} from 'react';
import {Button, Upload, type UploadFile, type UploadProps} from 'antd';
import type {UploadRef} from 'antd/es/upload/Upload.js';
import type {RcFile} from 'antd/es/upload/interface.js';
import {InboxOutlined, PlusOutlined, UploadOutlined} from '@ant-design/icons';
import {Block, BlockProperty, ErrorEvent, Root, globalFunctions, type FunctionOutput, type PropDesc} from '@ticlo/core';
import {Library} from '@ticlo/core/block/Library.ts';
import {WorkerFlow} from '@ticlo/core/worker/WorkerFlow.ts';
import {metaKey, renderChildren, useBlockProps} from '@ticlo/react';
import {applyUiCallbackRefs} from '../util/callbacks.ts';
import {useUiFormControl} from '../util/formField.tsx';
import {projectScalarObject} from '../util/luxonPicker.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {emitUiEvent, snapshotEvent} from '../util/UiEvent.ts';
import {UiValues} from '../util/UiValues.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';
import {isPlainObject, isWorkerSourceSet} from '../util/workerPool.tsx';

const uploadListTypes = ['text', 'picture', 'picture-card', 'picture-circle'] as const;

type UploadRequestOption = Parameters<NonNullable<UploadProps['customRequest']>>[0];

export interface UiUploadFileMetadata {
  uid: string;
  name: string;
  size?: number;
  type?: string;
  status?: UploadFile['status'];
  percent?: number;
  url?: string;
  response?: unknown;
  error?: string;
}

const EMPTY_FILES: UploadFile[] = [];

function toErrorMessage(error: unknown): string | undefined {
  if (error == null) return undefined;
  if (typeof error === 'string') return error || undefined;
  if (error instanceof ErrorEvent) {
    if (error.detail instanceof Error) return error.detail.message || error.type;
    if (typeof error.detail === 'string' && error.detail) return error.detail;
    return error.type;
  }
  if (error instanceof Error) return error.message || error.name;
  if (typeof error === 'object') {
    const msg = Reflect.get(error, 'message');
    if (typeof msg === 'string' && msg) return msg;
    const statusText = Reflect.get(error, 'statusText');
    if (typeof statusText === 'string' && statusText) return statusText;
  }
  return String(error);
}

function toUploadError(error: unknown): Error {
  if (error instanceof Error) return error;
  const msg = toErrorMessage(error);
  return new Error(msg || 'Upload failed');
}

export function sanitizeUploadFile(file: UploadFile, fallbackIndex = 0): UiUploadFileMetadata {
  const uid = typeof file.uid === 'string' && file.uid ? file.uid : `upload-${fallbackIndex}`;
  const out: UiUploadFileMetadata = {
    uid,
    name: typeof file.name === 'string' ? file.name : '',
  };
  if (typeof file.size === 'number' && Number.isFinite(file.size)) out.size = file.size;
  if (typeof file.type === 'string' && file.type) out.type = file.type;
  if (file.status !== undefined) out.status = file.status;
  if (typeof file.percent === 'number' && Number.isFinite(file.percent)) out.percent = file.percent;
  if (typeof file.url === 'string' && file.url) out.url = file.url;
  if (file.response !== undefined) {
    const projected = projectScalarObject(file.response);
    if (projected !== undefined) out.response = projected;
  }
  const errMsg = toErrorMessage(file.error);
  if (errMsg !== undefined) out.error = errMsg;
  return out;
}

function isLiveFile(value: unknown): value is RcFile | File | Blob {
  if (!value || typeof value !== 'object') return false;
  if (typeof File !== 'undefined' && value instanceof File) return true;
  if (typeof Blob !== 'undefined' && value instanceof Blob) return true;
  return false;
}

function collectWorkerBlocks(block: Block, visited: Set<Block>, out: Block[]): void {
  if (visited.has(block)) return;
  visited.add(block);
  for (const [key, prop] of block._props) {
    if (key === '#inputs' || key === '#outputs' || key.startsWith('#')) continue;
    const val = prop._value;
    if (val instanceof Block && val._prop === prop) {
      out.push(val);
      collectWorkerBlocks(val, visited, out);
    }
  }
}

interface ActiveUploadJob {
  abort: () => void;
}

interface UploadBaseOptions {
  dragger?: boolean;
  height?: number;
}

function resolveWorkerMissing(block: Block, workerSource: unknown): Error | null {
  if (typeof workerSource !== 'string' || !workerSource) return null;
  const mod = Library.getFunctions(workerSource, block._flow);
  const dispatcher = mod?.listen(workerSource, null);
  const factory = dispatcher?.getValue();
  if (!factory) {
    return new Error(`Upload worker "${workerSource}" not found`);
  }
  return null;
}

function runWorkerUpload(
  hostBlock: Block,
  parentBlock: Block,
  workerSource: unknown,
  option: UploadRequestOption,
  activeJobs: Map<string, ActiveUploadJob>,
  jobIdCounter: {current: number}
): {abort: () => void} {
  const missingErr = resolveWorkerMissing(parentBlock, workerSource);
  if (missingErr) {
    let aborted = false;
    setTimeout(() => {
      if (!aborted) option.onError?.(missingErr);
    }, 0);
    return {
      abort: () => {
        aborted = true;
      },
    };
  }

  const slotField = `u${jobIdCounter.current++}`;
  let settled = false;
  let explicitError: unknown;
  let capturedReturn: unknown;
  let capturedOutput: unknown;
  const outputMap: Record<string, unknown> = {};
  let hasOutputFields = false;
  let pendingTimer: ReturnType<typeof setTimeout> | undefined;

  const listeners: Array<{prop: BlockProperty; listener: {onChange: () => void}}> = [];
  const watchedBlocks = new Set<Block>();
  let workerFlow: WorkerFlow | null = null;

  const cleanup = () => {
    if (pendingTimer !== undefined) {
      clearTimeout(pendingTimer);
      pendingTimer = undefined;
    }
    activeJobs.delete(slotField);
    if (workerFlow) {
      workerFlow.onReady = undefined as unknown as () => void;
    }
    for (const {prop, listener} of listeners) {
      prop.unlisten(listener);
    }
    listeners.length = 0;
    watchedBlocks.clear();
    if (!hostBlock._destroyed) {
      hostBlock.deleteValue(slotField);
    }
  };

  const watchBlocks = () => {
    if (!workerFlow || workerFlow._destroyed) return;
    const childBlocks: Block[] = [];
    collectWorkerBlocks(workerFlow, new Set(), childBlocks);
    for (const child of childBlocks) {
      if (watchedBlocks.has(child)) continue;
      watchedBlocks.add(child);
      const waitProp = child.getProperty('#wait', true);
      const emitProp = child.getProperty('#emit', true);
      const listener = {
        onChange() {
          scheduleCheck();
        },
      };
      waitProp.listen(listener);
      emitProp.listen(listener);
      listeners.push({prop: waitProp, listener}, {prop: emitProp, listener});
    }
  };

  const findFlowError = (): unknown => {
    if (explicitError !== undefined) return explicitError;
    if (capturedReturn instanceof ErrorEvent) return capturedReturn;
    if (capturedOutput instanceof ErrorEvent) return capturedOutput;
    if (!workerFlow || workerFlow._destroyed) return undefined;
    const childBlocks: Block[] = [];
    collectWorkerBlocks(workerFlow, new Set(), childBlocks);
    for (const child of childBlocks) {
      const emitVal = child.getValue('#emit');
      if (emitVal instanceof ErrorEvent) return emitVal;
    }
    return undefined;
  };

  const isStillWaiting = (): boolean => {
    if (!workerFlow || workerFlow._destroyed) return false;
    if (workerFlow._waiting) return true;
    watchBlocks();
    const childBlocks: Block[] = [];
    collectWorkerBlocks(workerFlow, new Set(), childBlocks);
    for (const child of childBlocks) {
      if (child._waiting || child._queued || Boolean(child.getValue('#wait'))) return true;
    }
    return false;
  };

  const settleIfReady = () => {
    pendingTimer = undefined;
    if (settled) return;
    if (isStillWaiting()) return;

    settled = true;
    const err = findFlowError();
    const result =
      capturedReturn !== undefined
        ? capturedReturn
        : capturedOutput !== undefined
          ? capturedOutput
          : hasOutputFields
            ? outputMap
            : undefined;
    cleanup();
    if (err !== undefined) {
      option.onError?.(toUploadError(err));
    } else {
      option.onSuccess?.(result);
    }
  };

  const scheduleCheck = () => {
    if (settled || pendingTimer !== undefined) return;
    pendingTimer = setTimeout(settleIfReady, 0);
  };

  const output: FunctionOutput = {
    output(value: unknown, field?: string) {
      if (settled) return;
      if (field === 'progress') {
        if (typeof value === 'number' && Number.isFinite(value)) {
          const percent = Math.max(0, Math.min(100, value));
          option.onProgress?.({percent});
        }
        return;
      }
      if (field === 'error') {
        if (value instanceof ErrorEvent || value instanceof Error || (typeof value === 'string' && value !== '')) {
          explicitError = value;
        }
        return;
      }
      if (field === '#return') {
        capturedReturn = value;
        return;
      }
      if (field === '#output' || field === undefined) {
        capturedOutput = value;
        return;
      }
      hasOutputFields = true;
      outputMap[field] = value;
    },
  };

  const abort = () => {
    if (settled) return;
    settled = true;
    cleanup();
  };
  activeJobs.set(slotField, {abort});

  workerFlow = hostBlock.createOutputFlow(
    WorkerFlow,
    slotField,
    workerSource as string | Record<string, unknown>,
    output
  );
  if (!workerFlow) {
    settled = true;
    cleanup();
    setTimeout(() => option.onError?.(new Error('Failed to create upload worker flow')), 0);
    return {abort: () => undefined};
  }

  workerFlow.onReady = () => {
    scheduleCheck();
  };
  watchBlocks();

  const fileObj = option.file as RcFile;
  workerFlow.updateInput({
    file: fileObj,
    uid: fileObj.uid,
    name: fileObj.name,
    size: fileObj.size,
    type: fileObj.type,
  });
  Root.run();
  scheduleCheck();

  return {abort};
}

const uploadBasePropMap = {
  fileList: {value: UiValues.optionalArray},
  uploadWorker: {value: UiValues.any},
  accept: {value: UiValues.optionalString},
  multiple: {value: UiValues.optionalBoolean},
  maxCount: {value: UiValues.optionalNumber},
  listType: {value: UiValues.optionalSelect, options: uploadListTypes},
  disabled: {value: UiValues.optionalBoolean},
  showUploadList: {value: UiValues.any},
};

const uploadDraggerPropMap = {
  ...uploadBasePropMap,
  height: {value: UiValues.optionalNumber},
};

const uploadOptionalMap = {
  directory: {value: UiValues.optionalBoolean},
  pastable: {value: UiValues.optionalBoolean},
  openFileDialogOnClick: {value: UiValues.optionalBoolean},
  maxSize: {value: UiValues.optionalNumber},
  progress: {value: UiValues.optionalObject},
  files: UiOptional.output,
  onChange: UiOptional.event,
  onRemove: UiOptional.event,
  onPreview: UiOptional.event,
  onDownload: UiOptional.event,
  onDrop: UiOptional.event,
  onReject: UiOptional.event,
  callbackRefs: {value: UiValues.optionalObject},
};

const uploadOmitKeys = new Set(['children', 'ref', 'style', 'className']);

function useUploadComponent(block: Block, options: UploadBaseOptions) {
  const uploadRef = useRef<UploadRef | null>(null);
  const {style, className, children, ref, wrap} = useUiComp<HTMLDivElement>(block);
  const props = useBlockProps(block, options.dragger ? uploadDraggerPropMap : uploadBasePropMap) as {
    fileList?: unknown[];
    uploadWorker?: unknown;
    accept?: string;
    multiple?: boolean;
    maxCount?: number;
    listType?: UploadProps['listType'];
    disabled?: boolean;
    showUploadList?: UploadProps['showUploadList'];
    height?: number;
  };
  const {optional: opt, nativeProps, enabled} = useUiOptional(block, uploadOptionalMap);

  const [controlFileList, setControlFileList] = useUiFormControl<unknown[] | undefined>(
    block,
    'fileList',
    props.fileList
  );

  // Keep live File/RcFile handles and Antd thumbnails in memory by uid so serialized fileList stays DTO-safe.
  const fileObjMapRef = useRef(new Map<string, RcFile>());
  const thumbUrlMapRef = useRef(new Map<string, string>());

  const hostRef = useRef<Block | undefined>(undefined);
  const activeJobsRef = useRef(new Map<string, ActiveUploadJob>());
  const jobIdCounterRef = useRef(0);

  const ensureHostBlock = useCallback((): Block => {
    if (!hostRef.current || hostRef.current._destroyed) {
      hostRef.current = block.createOutputBlock(`#uploadWorkers_${Block.nextUid()}`);
    }
    return hostRef.current;
  }, [block]);

  useEffect(() => {
    const activeJobs = activeJobsRef.current;
    return () => {
      for (const job of [...activeJobs.values()]) {
        job.abort();
      }
      activeJobs.clear();
      const host = hostRef.current;
      if (host && !host._destroyed && !block._destroyed) {
        block.deleteValue(host._prop._name);
      }
      hostRef.current = undefined;
    };
  }, [block]);

  const sanitizedList = useMemo<UiUploadFileMetadata[]>(() => {
    if (!Array.isArray(controlFileList)) return EMPTY_FILES as unknown as UiUploadFileMetadata[];
    return controlFileList.map((entry, idx) =>
      sanitizeUploadFile((isPlainObject(entry) ? entry : {}) as unknown as UploadFile, idx)
    );
  }, [controlFileList]);

  // Prune stale local File handles when fileList shrinks or resets (e.g. via Form reset).
  useEffect(() => {
    const activeUids = new Set(sanitizedList.map((f) => f.uid));
    for (const uid of fileObjMapRef.current.keys()) {
      if (!activeUids.has(uid)) fileObjMapRef.current.delete(uid);
    }
    for (const uid of thumbUrlMapRef.current.keys()) {
      if (!activeUids.has(uid)) thumbUrlMapRef.current.delete(uid);
    }
    if (enabled.has('files')) {
      const liveFiles: RcFile[] = [];
      for (const item of sanitizedList) {
        const obj = fileObjMapRef.current.get(item.uid);
        if (obj) liveFiles.push(obj);
      }
      block.updateValue('files', liveFiles);
    }
  }, [sanitizedList, enabled, block]);

  const hydratedFileList = useMemo<UploadFile[]>(() => {
    if (!sanitizedList.length) return EMPTY_FILES;
    return sanitizedList.map((item) => {
      const hydrated: UploadFile = {...item};
      const fileObj = fileObjMapRef.current.get(item.uid);
      if (fileObj) hydrated.originFileObj = fileObj;
      const thumbUrl = thumbUrlMapRef.current.get(item.uid);
      if (thumbUrl) hydrated.thumbUrl = thumbUrl;
      return hydrated;
    });
  }, [sanitizedList]);

  const callbackTarget: Record<string, unknown> = {};
  if (nativeProps) {
    Object.assign(callbackTarget, nativeProps);
  }
  applyUiCallbackRefs(callbackTarget, opt.callbackRefs);

  const userBeforeUpload =
    typeof callbackTarget.beforeUpload === 'function'
      ? (callbackTarget.beforeUpload as NonNullable<UploadProps['beforeUpload']>)
      : undefined;
  const userCustomRequest =
    typeof callbackTarget.customRequest === 'function'
      ? (callbackTarget.customRequest as NonNullable<UploadProps['customRequest']>)
      : undefined;
  const userOnChange =
    typeof callbackTarget.onChange === 'function'
      ? (callbackTarget.onChange as NonNullable<UploadProps['onChange']>)
      : undefined;
  const userOnRemove =
    typeof callbackTarget.onRemove === 'function'
      ? (callbackTarget.onRemove as NonNullable<UploadProps['onRemove']>)
      : undefined;
  const userOnPreview =
    typeof callbackTarget.onPreview === 'function'
      ? (callbackTarget.onPreview as NonNullable<UploadProps['onPreview']>)
      : undefined;
  const userOnDownload =
    typeof callbackTarget.onDownload === 'function'
      ? (callbackTarget.onDownload as NonNullable<UploadProps['onDownload']>)
      : undefined;
  const userOnDrop =
    typeof callbackTarget.onDrop === 'function'
      ? (callbackTarget.onDrop as NonNullable<UploadProps['onDrop']>)
      : undefined;

  const hasAction =
    typeof callbackTarget.action === 'string'
      ? callbackTarget.action !== ''
      : typeof callbackTarget.action === 'function';
  const hasUploadWorker = isWorkerSourceSet(props.uploadWorker);

  const handleBeforeUpload: NonNullable<UploadProps['beforeUpload']> = async (file, fileList) => {
    if (typeof opt.maxSize === 'number' && opt.maxSize > 0 && file.size > opt.maxSize) {
      if (opt.onReject) {
        emitUiEvent(block, 'onReject', 'reject', {
          file: sanitizeUploadFile(file),
          reason: 'maxSize',
          maxSize: opt.maxSize,
        });
      }
      return Upload.LIST_IGNORE;
    }

    if (userBeforeUpload) {
      const result = await userBeforeUpload(file, fileList);
      if (result === false || result === Upload.LIST_IGNORE) {
        return result;
      }
      if (!userCustomRequest && !hasUploadWorker && !hasAction) {
        return false;
      }
      return result;
    }

    if (!userCustomRequest && !hasUploadWorker && !hasAction) {
      return false;
    }
    return true;
  };

  const handleWorkerCustomRequest: NonNullable<UploadProps['customRequest']> = (option) => {
    const host = ensureHostBlock();
    return runWorkerUpload(
      host,
      block,
      props.uploadWorker,
      option as UploadRequestOption,
      activeJobsRef.current,
      jobIdCounterRef
    );
  };

  const handleChange: NonNullable<UploadProps['onChange']> = (info) => {
    const nextSanitized: UiUploadFileMetadata[] = [];
    const nextLiveFiles: RcFile[] = [];
    const nextUids = new Set<string>();

    for (let i = 0; i < info.fileList.length; i++) {
      const entry = info.fileList[i];
      const meta = sanitizeUploadFile(entry, i);
      nextSanitized.push(meta);
      nextUids.add(meta.uid);
      if (isLiveFile(entry.originFileObj)) {
        fileObjMapRef.current.set(meta.uid, entry.originFileObj as RcFile);
      } else if (isLiveFile(entry)) {
        fileObjMapRef.current.set(meta.uid, entry as unknown as RcFile);
      }
      if (typeof entry.thumbUrl === 'string' && entry.thumbUrl) {
        thumbUrlMapRef.current.set(meta.uid, entry.thumbUrl);
      }
      const live = fileObjMapRef.current.get(meta.uid);
      if (live) nextLiveFiles.push(live);
    }

    for (const uid of fileObjMapRef.current.keys()) {
      if (!nextUids.has(uid)) fileObjMapRef.current.delete(uid);
    }
    for (const uid of thumbUrlMapRef.current.keys()) {
      if (!nextUids.has(uid)) thumbUrlMapRef.current.delete(uid);
    }

    setControlFileList(nextSanitized);
    if (enabled.has('files')) {
      block.updateValue('files', nextLiveFiles);
    }
    userOnChange?.(info);
    if (opt.onChange) {
      const payload: Record<string, unknown> = {
        file: sanitizeUploadFile(info.file),
        fileList: nextSanitized,
      };
      if (info.event && typeof info.event.percent === 'number') {
        payload.percent = info.event.percent;
      }
      emitUiEvent(block, 'onChange', 'change', payload);
    }
  };

  const handleRemove: NonNullable<UploadProps['onRemove']> = (file) => {
    const res = userOnRemove?.(file);
    if (opt.onRemove) {
      emitUiEvent(block, 'onRemove', 'remove', {file: sanitizeUploadFile(file)});
    }
    return res;
  };

  const handlePreview: NonNullable<UploadProps['onPreview']> = (file) => {
    userOnPreview?.(file);
    if (opt.onPreview) {
      emitUiEvent(block, 'onPreview', 'preview', {file: sanitizeUploadFile(file)});
    }
  };

  const handleDownload: NonNullable<UploadProps['onDownload']> = (file) => {
    userOnDownload?.(file);
    if (opt.onDownload) {
      emitUiEvent(block, 'onDownload', 'download', {file: sanitizeUploadFile(file)});
    }
  };

  const handleDrop: NonNullable<UploadProps['onDrop']> = (event) => {
    userOnDrop?.(event);
    if (opt.onDrop) {
      const dropped = event.dataTransfer?.files
        ? Array.from(event.dataTransfer.files).map((f, idx) => ({
            uid: `drop-${idx}`,
            name: f.name,
            size: f.size,
            type: f.type,
          }))
        : [];
      emitUiEvent(block, 'onDrop', 'drop', {
        files: dropped,
        event: snapshotEvent(event),
      });
    }
  };

  const shortcuts: Record<string, unknown> = {
    fileList: hydratedFileList,
    accept: props.accept,
    multiple: props.multiple,
    maxCount: props.maxCount,
    listType: props.listType,
    disabled: props.disabled,
    showUploadList: props.showUploadList,
    directory: opt.directory,
    pastable: opt.pastable,
    openFileDialogOnClick: opt.openFileDialogOnClick,
    progress: opt.progress as UploadProps['progress'],
    beforeUpload: handleBeforeUpload,
    onChange: handleChange,
    onRemove: handleRemove,
    onPreview: userOnPreview || opt.onPreview ? handlePreview : undefined,
    onDownload: userOnDownload || opt.onDownload ? handleDownload : undefined,
    onDrop: userOnDrop || opt.onDrop ? handleDrop : undefined,
  };
  if (options.dragger && props.height !== undefined) {
    shortcuts.height = props.height;
  }
  if (userCustomRequest) {
    shortcuts.customRequest = userCustomRequest;
  } else if (hasUploadWorker) {
    shortcuts.customRequest = handleWorkerCustomRequest;
  }

  const mergedProps = mergeUiProps(callbackTarget, shortcuts, {omitKeys: uploadOmitKeys});
  const wrapperClass = [nativeProps?.className, className].filter(Boolean).join(' ') || undefined;
  const wrapperStyle =
    nativeProps?.style || style
      ? ({...(nativeProps?.style as React.CSSProperties), ...(style as React.CSSProperties)} as React.CSSProperties)
      : undefined;

  let content: React.ReactNode;
  if (children.length > 0) {
    content = renderChildren(children);
  } else if (options.dragger) {
    content = (
      <>
        <p className="ant-upload-drag-icon">
          <InboxOutlined />
        </p>
        <p className="ant-upload-text">Click or drag file to this area to upload</p>
      </>
    );
  } else if (props.listType === 'picture-card' || props.listType === 'picture-circle') {
    content = (
      <div>
        <PlusOutlined />
        <div style={{marginTop: 8}}>Upload</div>
      </div>
    );
  } else {
    content = (
      <Button icon={<UploadOutlined />} disabled={Boolean(props.disabled)}>
        Upload
      </Button>
    );
  }

  return {
    ref,
    wrap,
    uploadRef,
    wrapperClass,
    wrapperStyle,
    mergedProps,
    content,
  };
}

export function UiUpload({block}: {block: Block}) {
  const {ref, wrap, uploadRef, wrapperClass, wrapperStyle, mergedProps, content} = useUploadComponent(block, {});
  return wrap(
    <div ref={ref} style={wrapperStyle} className={wrapperClass}>
      <Upload ref={uploadRef} {...(mergedProps as UploadProps)}>
        {content}
      </Upload>
    </div>
  );
}

export function UiUploadDragger({block}: {block: Block}) {
  const {ref, wrap, uploadRef, wrapperClass, wrapperStyle, mergedProps, content} = useUploadComponent(block, {
    dragger: true,
  });
  return wrap(
    <div ref={ref} style={wrapperStyle} className={wrapperClass}>
      <Upload.Dragger ref={uploadRef} {...(mergedProps as UploadProps & {height?: number})}>
        {content}
      </Upload.Dragger>
    </div>
  );
}

const commonUploadProperties: PropDesc[] = [
  {name: 'fileList', type: 'array', pinned: true},
  {name: 'uploadWorker', type: 'worker', pinned: true},
  {name: 'accept', type: 'string'},
  {name: 'multiple', type: 'toggle', default: false},
  {name: 'maxCount', type: 'number', min: 1, step: 1},
  {name: 'listType', type: 'select', options: uploadListTypes, default: 'text'},
  {name: 'disabled', type: 'toggle', default: false},
  {name: 'showUploadList', type: 'any', types: ['toggle', 'object'], default: true},
];

const commonUploadOptional: Record<string, PropDesc> = {
  directory: {name: 'directory', type: 'toggle', default: false},
  pastable: {name: 'pastable', type: 'toggle', default: false},
  openFileDialogOnClick: {name: 'openFileDialogOnClick', type: 'toggle', default: true},
  maxSize: {name: 'maxSize', type: 'number', min: 1},
  progress: {name: 'progress', type: 'object'},
  files: {name: 'files', type: 'array', readonly: true},
  onChange: {name: 'onChange', type: 'event', readonly: true},
  onRemove: {name: 'onRemove', type: 'event', readonly: true},
  onPreview: {name: 'onPreview', type: 'event', readonly: true},
  onDownload: {name: 'onDownload', type: 'event', readonly: true},
  onDrop: {name: 'onDrop', type: 'event', readonly: true},
  onReject: {name: 'onReject', type: 'event', readonly: true},
  callbackRefs: {name: 'callbackRefs', type: 'object'},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'upload',
    icon: 'svg:upload',
    tags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [...commonUploadProperties, uiStyleProperty, uiClassProperty],
    optional: commonUploadOptional,
    optionalSuggestions: ['maxSize', 'files', 'onChange', 'onRemove', 'onReject'],
    init: {listType: 'text', multiple: false, showUploadList: true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiUpload}}
);

globalFunctions.addFactory(
  null,
  {
    name: 'upload-dragger',
    icon: 'svg:upload',
    tags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      ...commonUploadProperties,
      {name: 'height', type: 'number', min: 40, step: 10},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: commonUploadOptional,
    optionalSuggestions: ['maxSize', 'files', 'onChange', 'onDrop', 'onReject'],
    init: {listType: 'text', multiple: true, showUploadList: true},
  },
  'ui',
  undefined,
  {meta: {[metaKey]: UiUploadDragger}}
);
