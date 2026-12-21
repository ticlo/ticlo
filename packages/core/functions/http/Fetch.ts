import {AxiosRequestConfig, AxiosRequestHeaders, CanceledError, ResponseType} from 'axios';
import {BaseFunction} from '../../block/BlockFunction.ts';
import {ErrorEvent, EventType, WAIT} from '../../block/Event.ts';
import {globalFunctions} from '../../block/FunctionModule.ts';
import {defaultConfigs, BlockMode} from '../../block/Descriptor.ts';
import {httpRequest, type HttpClient} from './HttpClient.ts';

export type FetchMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type RouteMethod = FetchMethod;
const methodList: FetchMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

const responseTypeList = ['arraybuffer', 'blob', 'document', 'json', 'text'];

const httpClient: HttpClient = {
  async request(config: AxiosRequestConfig) {
    const url = config.url;
    if (typeof url !== 'string' || !(url.startsWith('https://') || url.startsWith('http://'))) {
      throw new Error(`Invalid Url: ${url}`);
    }
    return httpRequest(config);
  },
};

export class FetchFunction extends BaseFunction {
  // REFACTOR(design.md): MUST own each request's payload and cancellation for its active delivery only.
  _abortController: AbortController;

  // REFACTOR(design.md): MUST capture request inputs for this operation and release them after completion.
  run(): any {
    let client: HttpClient = this._data.getValue('client') as HttpClient;
    const url = this._data.getValue('url');
    if (typeof url === 'string' && url) {
      // cancel the previous request
      this._abortController?.abort();
      this._abortController = new AbortController();
      if (typeof client?.request !== 'function') {
        if (client != null || this._data.getProperty('client', false)?._bindingSource) {
          this.cleanup();
          return new ErrorEvent('HTTP client unavailable');
        }
        client = httpClient;
      }
      const authContext = this._data.getValue('authContext');
      const signal = this._abortController.signal;
      let sawUploadProgress = false;
      this._data.output(undefined, 'progress');
      return client
        .request({
          url,
          method: this._data.getValue('method')?.toString(),
          params: this._data.getValue('params'),
          headers: this._data.getValue('requestHeaders') as AxiosRequestHeaders,
          data: this._data.getValue('requestBody'),
          responseType: this._data.getValue('responseType') as ResponseType,
          withCredentials: Boolean(this._data.getValue('withCredentials')),
          ...(authContext !== undefined && {authContext}),
          signal,
          onUploadProgress: (progressEvent) => {
            if (signal.aborted) return;
            const ratio =
              progressEvent.total && progressEvent.total > 0
                ? progressEvent.loaded / progressEvent.total
                : typeof progressEvent.progress === 'number' && Number.isFinite(progressEvent.progress)
                  ? progressEvent.progress
                  : undefined;
            if (ratio === undefined) return;
            const percent = Math.max(0, Math.min(100, Math.round(ratio * 100)));
            sawUploadProgress = true;
            this._data.output(percent, 'progress');
          },
        })
        .then((response) => {
          if (sawUploadProgress) {
            this._data.output(100, 'progress');
          }
          this._data.output(response.status, 'status');
          this._data.output({...response.headers}, 'responseHeaders');
          this._data.output(response.data);
        })
        .catch((error) => {
          if (error.response) {
            this._data.output(error.response.status, 'status');
            this._data.output({...error.response.headers}, 'responseHeaders');
            this._data.output(error.response.data);
            throw error.response;
          }
          if (error instanceof CanceledError) {
            // don't throw
            return;
          }
          this.cleanup();
          throw error;
        });
    }
    return new ErrorEvent('invalid url');
  }

  // REFACTOR(design.md): MUST abort the request and prevent late output after block removal.
  cancel(reason: EventType = EventType.TRIGGER, mode: BlockMode = 'auto') {
    if (this._abortController?.signal.aborted === false) {
      this._abortController?.abort();
    }
    return true;
  }

  cleanup(): void {
    this._data.output(undefined, 'progress');
    this._data.output(undefined, 'status');
    this._data.output(undefined, 'responseHeaders');
    this._data.output(undefined);
  }

  destroy() {
    this.cancel();
    super.destroy();
  }
}

globalFunctions.addFactory(
  FetchFunction,
  {
    name: 'fetch',
    icon: 'svg:cloud-arrow-down',
    mode: 'onLoad',
    priority: 2,
    configs: defaultConfigs.concat('#cancel'),
    properties: [
      {name: 'client', type: 'service', options: ['http-client']},
      {name: 'authContext', type: 'object', disableObjectTools: true},
      {name: 'url', type: 'string', pinned: true},
      {name: 'method', type: 'select', options: methodList, default: 'GET', pinned: true},
      {name: 'params', type: 'object', create: 'create-object'},
      {name: 'requestHeaders', type: 'object', create: 'http:create-headers'},
      {name: 'requestBody', type: 'any'},
      {name: 'withCredentials', type: 'toggle'},
      {name: 'responseType', type: 'select', options: responseTypeList},
      {name: 'progress', type: 'number', readonly: true},
      {name: 'responseHeaders', type: 'object', readonly: true},
      {name: 'status', type: 'number', readonly: true},
      {name: '#output', type: 'any', readonly: true, pinned: true},
    ],
  },
  'http'
);
