import React from 'react';
import {FunctionDesc, PropDesc, ClientConn} from '@ticlo/core/editor.ts';

// export type ChangeReason = 'minus' | 'plus' | 'enter' | 'blur';

export interface ValueEditorProps {
  conn?: ClientConn;
  keys?: string[];
  name?: string;
  value: any;
  funcDesc: FunctionDesc;
  desc: PropDesc;
  inline?: boolean;
  locked?: boolean;
  timezone?: string;
  onChange?: (value: any, field: string) => void;
  onEditValue?: (desc: PropDesc, mime?: string) => void;
  addBindingBlock?: (id: string, desc?: FunctionDesc, data?: any) => void;
  childBlock?: boolean;
  childBlockFuncId?: string;
  addChildBlock?: (id: string, desc?: FunctionDesc, data?: any) => void;
  onChangeChildBlockFunc?: (funcId: string) => void;
  onConvertToBindingBlock?: () => void;
  onConvertToObject?: () => void;
  funcModule?: string;
  // Draft editors can open a worker without an addressable Block property.
  onEditWorker?: () => void;
}
