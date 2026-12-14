import React, {useEffect, useRef} from 'react';
import {Carousel, type CarouselProps} from 'antd';
import type {CarouselEffect, CarouselRef, DotPlacement} from 'antd/es/carousel/index.js';
import {Block, globalFunctions, type PropDesc} from '@ticlo/core';
import {
  getActiveOrderKey,
  getChildren,
  metaKey,
  renderChildren,
  resolveSelectedIndex,
  revealChildMetaKey,
  selectedIndexProperty,
  useBlockProps,
  useControlValue,
} from '@ticlo/react';
import {UiValues} from '../util/UiValues.ts';
import {emitUiEvent} from '../util/UiEvent.ts';
import {
  mergeUiProps,
  uiClassProperty,
  uiCommonAttributes,
  uiCommonConfigs,
  uiNativePropsProperty,
  uiStyleProperty,
} from '../util/props.ts';
import {useUiComp} from '../util/useUiComp.tsx';
import {UiOptional, useUiOptional} from '../util/useUiOptional.ts';

const carouselDotPlacements = ['top', 'bottom', 'start', 'end'] as const;
const carouselEffects = ['scrollx', 'fade'] as const;

const carouselPropMap = {
  selectedIndex: {value: UiValues.optionalStrOrNum},
  autoplay: {value: UiValues.any},
  dots: {value: UiValues.any},
  dotPlacement: {value: UiValues.optionalSelect, options: carouselDotPlacements},
  effect: {value: UiValues.optionalSelect, options: carouselEffects},
  arrows: {value: UiValues.optionalBoolean},
};

const carouselOptionalMap = {
  activeKey: UiOptional.output,
  autoplaySpeed: {value: UiValues.optionalNumber},
  infinite: {value: UiValues.optionalBoolean},
  speed: {value: UiValues.optionalNumber},
  draggable: {value: UiValues.optionalBoolean},
  waitForAnimate: {value: UiValues.optionalBoolean},
  beforeChange: UiOptional.event,
  afterChange: UiOptional.event,
};

const carouselOmitKeys = new Set(['children', 'ref']);

export function UiCarousel({block}: {block: Block}) {
  const carouselRef = useRef<CarouselRef>(null);
  const {style, className, children, ref, wrap} = useUiComp<CarouselRef>(block, {ref: carouselRef});
  const {selectedIndex, autoplay, dots, dotPlacement, effect, arrows} = useBlockProps(block, carouselPropMap);
  const {optional: opt, nativeProps} = useUiOptional(block, carouselOptionalMap);
  const [controlSelectedIndex, setSelectedIndex] = useControlValue(block, 'selectedIndex', selectedIndex);
  const resolvedSelectedIndex = resolveSelectedIndex(block, controlSelectedIndex, -1);
  const lastSlideRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (resolvedSelectedIndex >= 0 && resolvedSelectedIndex !== lastSlideRef.current) {
      lastSlideRef.current = resolvedSelectedIndex;
      carouselRef.current?.goTo(resolvedSelectedIndex, false);
    }
  }, [resolvedSelectedIndex]);

  const currentSlideIndex =
    children.length > 0 ? (resolvedSelectedIndex >= 0 ? Math.min(resolvedSelectedIndex, children.length - 1) : 0) : -1;
  const activeKey =
    opt.activeKey && currentSlideIndex >= 0 ? getActiveOrderKey(block, children[currentSlideIndex]) : undefined;

  useEffect(() => {
    if (opt.activeKey) {
      block.updateValue('activeKey', activeKey);
    }
  }, [block, opt.activeKey, activeKey]);

  const handleBeforeChange = (curr: number, next: number) => {
    if (curr !== next) lastSlideRef.current = next;
    if (typeof nativeProps?.beforeChange === 'function') {
      nativeProps.beforeChange(curr, next);
    }
    if (opt.beforeChange) {
      emitUiEvent(block, 'beforeChange', 'beforeChange', {selectedIndex: curr, next});
    }
  };

  const handleAfterChange = (curr: number) => {
    const isBound = block.getProperty('selectedIndex').isBound();
    // Slick can finish an interrupted animation after announcing its replacement.
    if (curr === lastSlideRef.current) {
      setSelectedIndex(curr);
      if (opt.activeKey && !isBound) {
        block.updateValue('activeKey', getActiveOrderKey(block, children[curr]));
      }
    }
    if (typeof nativeProps?.afterChange === 'function') {
      nativeProps.afterChange(curr);
    }
    if (opt.afterChange) {
      emitUiEvent(block, 'afterChange', 'afterChange', {selectedIndex: curr});
    }
    if (curr === lastSlideRef.current && isBound) {
      const boundSlide = resolveSelectedIndex(block, block.getValue('selectedIndex'), 0);
      if (boundSlide >= 0 && boundSlide < children.length && curr !== boundSlide) {
        carouselRef.current?.goTo(boundSlide, true);
      }
    }
  };

  const shortcuts: Record<string, unknown> = {
    autoplay: autoplay as CarouselProps['autoplay'],
    dots: dots as CarouselProps['dots'],
    dotPlacement: dotPlacement as DotPlacement | undefined,
    effect: effect as CarouselEffect | undefined,
    autoplaySpeed: opt.autoplaySpeed,
    arrows,
    infinite: opt.infinite,
    speed: opt.speed,
    draggable: opt.draggable,
    waitForAnimate: opt.waitForAnimate,
    beforeChange: handleBeforeChange,
    afterChange: handleAfterChange,
  };

  const mergedProps = mergeUiProps(nativeProps, shortcuts, {style, className, omitKeys: carouselOmitKeys});

  return wrap(
    <Carousel ref={ref} {...(mergedProps as CarouselProps)}>
      {children.length ? renderChildren(children) : undefined}
    </Carousel>
  );
}

const carouselOptional: Record<string, PropDesc> = {
  activeKey: {name: 'activeKey', type: 'string', readonly: true},
  autoplaySpeed: {name: 'autoplaySpeed', type: 'number', default: 3000, min: 100, step: 100},
  infinite: {name: 'infinite', type: 'toggle', default: true},
  speed: {name: 'speed', type: 'number', default: 500, min: 0, step: 50},
  draggable: {name: 'draggable', type: 'toggle'},
  waitForAnimate: {name: 'waitForAnimate', type: 'toggle'},
  beforeChange: {name: 'beforeChange', type: 'event', readonly: true},
  afterChange: {name: 'afterChange', type: 'event', readonly: true},
  props: uiNativePropsProperty,
};

globalFunctions.addFactory(
  null,
  {
    name: 'carousel',
    icon: 'antd:picture',
    tags: ['react-comp'],
    childrenTags: ['react-comp'],
    configs: uiCommonConfigs,
    attributes: uiCommonAttributes,
    properties: [
      selectedIndexProperty,
      {name: 'autoplay', type: 'any', types: ['toggle', 'object']},
      {name: 'dots', type: 'any', types: ['toggle', 'object'], default: true},
      {name: 'dotPlacement', type: 'select', options: carouselDotPlacements, default: 'bottom'},
      {name: 'effect', type: 'select', options: carouselEffects, default: 'scrollx'},
      {name: 'arrows', type: 'toggle'},
      uiStyleProperty,
      uiClassProperty,
    ],
    optional: carouselOptional,
    optionalSuggestions: ['activeKey', 'autoplaySpeed', 'beforeChange', 'afterChange', 'props'],
    init: {
      'dots': true,
      '#order': ['slide1', 'slide2'],
      'slide1': {'#is': 'react:div', 'content': 'Slide 1', 'style': {height: 120}},
      'slide2': {'#is': 'react:div', 'content': 'Slide 2', 'style': {height: 120}},
    },
  },
  'ui',
  undefined,
  {
    meta: {
      [metaKey]: UiCarousel,
      [revealChildMetaKey](block: Block, child: Block) {
        const index = getChildren(block, block.getValue('#order'), block.getValue('content')).indexOf(child);
        if (index >= 0) {
          block.updateValue('selectedIndex', index);
          if (block.getOptionalProps().includes('activeKey')) {
            block.updateValue('activeKey', getActiveOrderKey(block, child));
          }
        }
      },
    },
  }
);
