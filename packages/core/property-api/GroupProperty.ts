import {Block} from '../block/Block.ts';
import {BindingBlockSlot} from '../block/BlockProperty.ts';
import {PropDesc, PropGroupDesc} from '../block/Descriptor.ts';
import {globalFunctions} from '../block/FunctionModule.ts';
import {hideProperties, showProperties} from './PropertyShowHide.ts';
import {PropertyMover} from './PropertyMover.ts';
import {getInputsLength, MAX_GROUP_LENGTH} from '../block/FunctonData.ts';
import {DefinedBlock, isDefinedProperty} from '../block/DefinedBlock.ts';

function findGroupDesc(block: Block, group: string): PropGroupDesc {
  let groupDesc: PropGroupDesc;

  function findGroup(props: (PropDesc | PropGroupDesc)[]): PropGroupDesc {
    for (const propDesc of props) {
      if (propDesc.name === group && propDesc.type === 'group') {
        return propDesc as PropGroupDesc;
      }
    }
    return null;
  }

  const desc = globalFunctions.getDesc(block.getValue('#is')?.toString());
  if (desc) {
    groupDesc = findGroup(desc.properties);
  }
  if (!groupDesc) {
    const customProps = block.getValue('#custom');
    if (Array.isArray(customProps)) {
      groupDesc = findGroup(customProps);
    }
  }
  if (groupDesc && block instanceof DefinedBlock) {
    if (isDefinedProperty(block.getProperty(`${group}[]`, false))) throw new Error('Code-defined group is read-only');
    const length = getInputsLength(block, group, groupDesc.defaultLen, groupDesc.maxLen);
    for (let i = 0; i <= length; ++i) {
      for (const prop of groupDesc.properties) {
        if (isDefinedProperty(block.getProperty(`${prop.name}${i}`, false))) {
          throw new Error('Code-defined group is read-only');
        }
      }
    }
  }
  return groupDesc;
}

function updateGroupPropertyLength(block: Block, group: string, groupDesc: PropGroupDesc, length: number) {
  const lengthField = `${group}[]`;
  const oldLength = getInputsLength(block, group, groupDesc.defaultLen, groupDesc.maxLen);
  let newLength = length;
  if (!(newLength >= 0)) {
    newLength = groupDesc.defaultLen;
  } else {
    const maxLen = groupDesc.maxLen ?? MAX_GROUP_LENGTH;
    if (newLength > maxLen) {
      newLength = maxLen;
    }
  }

  block.setValue(lengthField, length);

  if (newLength > oldLength) {
    // show properties in block
    const propsToShow: string[] = [];
    const isBindingBlock = block._prop instanceof BindingBlockSlot;
    for (let i = oldLength; i < newLength; ++i) {
      for (const prop of groupDesc.properties) {
        if (prop.pinned && !(isBindingBlock && prop.name === '#output')) {
          propsToShow.push(`${prop.name}${i}`);
        }
      }
    }
    showProperties(block, propsToShow);
  } else if (newLength < oldLength) {
    // clear and hide properties
    const propsToHide: string[] = [];
    for (let i = newLength; i < oldLength; ++i) {
      for (const prop of groupDesc.properties) {
        const propName = `${prop.name}${i}`;
        block.deleteValue(propName);
        propsToHide.push(propName);
      }
    }
    hideProperties(block, propsToHide);
  }
}

export function insertGroupProperty(block: Block, group: string, idx: number) {
  const groupDesc = findGroupDesc(block, group);
  if (!groupDesc) {
    return;
  }
  const oldLength = getInputsLength(block, group, groupDesc.defaultLen, groupDesc.maxLen);
  if (idx < 0 || idx > oldLength || Math.round(idx) !== idx) {
    // invalid idx
    return;
  }
  // move properties
  for (let i = oldLength - 1; i >= idx; --i) {
    for (const prop of groupDesc.properties) {
      new PropertyMover(block, `${prop.name}${i}`, true).moveTo(`${prop.name}${i + 1}`);
    }
  }
  updateGroupPropertyLength(block, group, groupDesc, oldLength + 1);
}

export function removeGroupProperty(block: Block, group: string, idx: number) {
  const groupDesc = findGroupDesc(block, group);
  if (!groupDesc) {
    return;
  }
  const oldLength = getInputsLength(block, group, groupDesc.defaultLen, groupDesc.maxLen);
  if (idx < 0 || idx >= oldLength || Math.round(idx) !== idx) {
    // invalid idx
    return;
  }
  // move properties
  for (let i = idx + 1; i < oldLength; ++i) {
    for (const prop of groupDesc.properties) {
      new PropertyMover(block, `${prop.name}${i}`, true).moveTo(`${prop.name}${i - 1}`);
    }
  }
  updateGroupPropertyLength(block, group, groupDesc, oldLength - 1);
}

export function moveGroupProperty(block: Block, group: string, oldIdx: number, newIdx: number) {
  const groupDesc = findGroupDesc(block, group);
  if (!groupDesc) {
    return;
  }
  const length = getInputsLength(block, group, groupDesc.defaultLen, groupDesc.maxLen);
  if (
    oldIdx < 0 ||
    oldIdx >= length ||
    Math.round(oldIdx) !== oldIdx ||
    newIdx < 0 ||
    newIdx >= length ||
    Math.round(newIdx) !== newIdx ||
    oldIdx === newIdx
  ) {
    // invalid idx
    return;
  }
  let step = 1;
  if (oldIdx > newIdx) {
    step = -1;
  }
  // move properties
  const oldMovers: Map<string, PropertyMover> = new Map();
  for (const prop of groupDesc.properties) {
    oldMovers.set(prop.name, new PropertyMover(block, `${prop.name}${oldIdx}`, true));
  }
  for (let i = oldIdx; i !== newIdx; i += step) {
    for (const prop of groupDesc.properties) {
      new PropertyMover(block, `${prop.name}${i + step}`, true).moveTo(`${prop.name}${i}`);
    }
  }
  for (const [name, mover] of oldMovers) {
    mover.moveTo(`${name}${newIdx}`);
  }
}

export function setGroupLength(block: Block, group: string, length: number) {
  const groupDesc = findGroupDesc(block, group);

  if (!groupDesc) {
    // still can't find the group, only set value
    block.setValue(`${group}[]`, length);
    return;
  }
  updateGroupPropertyLength(block, group, groupDesc, length);
}
