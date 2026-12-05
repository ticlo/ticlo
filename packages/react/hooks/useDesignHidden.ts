import {useContext, useMemo, type CSSProperties} from 'react';
import type {Block} from '@ticlo/core';
import {ComponentContext, ComponentRenderContext} from '../ComponentContext.ts';
import {useBlockValue} from './useBlockValue.ts';

/** Returns true when @d-hide is active on the block (or delegated from a worker host) in designMode. */
export function useDesignHidden(block: Block): boolean {
  const {designMode} = useContext(ComponentContext);
  const renderContext = useContext(ComponentRenderContext);
  const selfHidden = Boolean(useBlockValue(designMode ? block : undefined, '@d-hide'));
  const delegatedHidden = Boolean(
    renderContext?.context.designMode && block === renderContext.main && renderContext.hidden
  );
  return (designMode && selfHidden) || delegatedHidden;
}

/** Forces visibility: 'hidden' when @d-hide applies in designMode without allocating when visible. */
export function useDesignHiddenStyle(block: Block, style: CSSProperties | undefined): CSSProperties | undefined {
  const hidden = useDesignHidden(block);
  return useMemo(
    () =>
      !hidden
        ? style
        : style && typeof style === 'object'
          ? {...style, visibility: 'hidden' as const}
          : {visibility: 'hidden' as const},
    [style, hidden]
  );
}
