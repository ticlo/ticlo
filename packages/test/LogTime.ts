import {globalFunctions, PureFunction} from '@ticlo/core';

export class LogTimeFunction extends PureFunction {
  run() {
    if (this._data.getValue('always') || this._data.getValue('#output') === undefined) {
      this._data.output(new Date().getTime());
    }
  }
}

globalFunctions.addFactory(
  LogTimeFunction,
  {
    name: 'log-time',
    icon: 'svg:stopwatch',
    priority: 0,
    mode: 'onCall',
    properties: [
      {name: 'always', type: 'toggle'},
      {name: '#output', type: 'number', readonly: true, pinned: true},
    ],
  },
  'test'
);
