import {FunctionDesc, PropDesc} from '../block/Descriptor.ts';

export function propAcceptsBlock(desc: PropDesc) {
  return desc.type === 'block' || (desc.type === 'any' && desc.types?.includes('block'));
}

export function propMatchesBlockTags(desc: PropDesc, funcDesc?: FunctionDesc): boolean {
  return Boolean(
    propAcceptsBlock(desc) && desc.blockTags?.length && funcDesc?.tags?.some((tag) => desc.blockTags.includes(tag))
  );
}
